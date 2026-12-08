import { TypingInputController } from '../../../games/input/TypingInputController.ts';
import { MODE_INPUT_POLICIES, type InputIntent, type ModeTargetId } from '../../../games/input/intents.ts';
import {
  computeCanonicalMetrics,
  graphemes,
  normalizeMetricText,
  type ArcadeTargetMetricInput,
  type CanonicalMetricsResult,
  type KeystrokeEvent,
} from '../canonical.ts';

export type SimulatedRunMode = 'practice' | 'race' | ModeTargetId;

export interface SimulatedTypistConfig {
  seed: number;
  presentedText: string;
  targetWpm: number;
  /** Per-character error probability in [0, 1] (e.g. 0, 0.02, 0.05, 0.10). */
  errorRate: number;
  /** Probability in [0, 1] of fixing a committed buffer error via Backspace (e.g. 0, 0.5, 1.0). */
  correctionProbability: number;
  /** Uniform relative timing jitter in [0, 0.5] around base inter-key interval (default 0.12). */
  jitter?: number;
  /** Target run mode; defaults to 'practice'. */
  mode?: SimulatedRunMode;
}

export interface TypistGroundTruth {
  C: number;
  INF: number;
  IF: number;
  F: number;
  TER: number;
  CER: number;
  UER: number;
  KSPC: number | null;
  keystrokeAccuracy: number | null;
  netWpm: number | null;
  rawWpm: number | null;
  activeDurationMs: number;
  charKeystrokes: number;
  correctCharKeystrokes: number;
  creditedWordChars: number;
  wordsCompleted: number;
}

export interface SimulatedTypistRun {
  mode: SimulatedRunMode;
  config: SimulatedTypistConfig;
  groundTruth: TypistGroundTruth;
  canonical: CanonicalMetricsResult;
  emittedIntents: InputIntent[];
  recordedEvents: KeystrokeEvent[];
  transcribedText: string;
}

/** Deterministic Mulberry32 PRNG. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function keyCodeForChar(ch: string): string {
  if (ch === ' ') return 'Space';
  const lower = ch.toLowerCase();
  if (lower >= 'a' && lower <= 'z') {
    return `Key${lower.toUpperCase()}`;
  }
  if (lower >= '0' && lower <= '9') {
    return `Digit${lower}`;
  }
  return 'Period';
}

const ALPHA_POOL = 'abcdefghijklmnopqrstuvwxyz'.split('');
const DIGIT_FALLBACK = ['2', '3', '4', '5', '6', '7', '8', '9'];

function pickSafeWrongChar(
  nearbyChars: readonly string[],
  expected: string,
  consecutiveUncorrected: number,
  rng: () => number,
): string {
  if (consecutiveUncorrected >= 2) {
    const digits = DIGIT_FALLBACK.filter((d) => d !== expected && !nearbyChars.includes(d));
    if (digits.length > 0) {
      return digits[Math.floor(rng() * digits.length)];
    }
  }
  const forbidden = new Set(nearbyChars.map((c) => c.toLowerCase()));
  forbidden.add(expected.toLowerCase());
  const candidates = ALPHA_POOL.filter((c) => !forbidden.has(c));
  const pool = candidates.length > 0 ? candidates : DIGIT_FALLBACK.filter((d) => d !== expected);
  return pool[Math.floor(rng() * pool.length)];
}

function createSyntheticKeydown(key: string, code: string, timeStamp: number): Event {
  const evt = new Event('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(evt, 'timeStamp', { value: timeStamp, configurable: true });
  return Object.assign(evt, {
    key,
    code,
    repeat: false,
    isComposing: false,
    keyCode: key === 'Backspace' ? 8 : key === 'Enter' ? 13 : key.charCodeAt(0),
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: key.length === 1 && key !== key.toLowerCase() && key === key.toUpperCase(),
    getModifierState: () => false,
  });
}

function resolveControllerModeId(mode: SimulatedRunMode): ModeTargetId {
  if (mode === 'practice' || mode === 'race') {
    return 'ghost-gp';
  }
  return mode;
}

/**
 * Drive a seeded simulated typist through the real `TypingInputController`
 * (`src/games/input/TypingInputController.ts`), tracking exact ground-truth
 * Soukoreff & MacKenzie and WPM metrics and comparing against `canonical.ts`.
 */
export function runSimulatedTypist(config: SimulatedTypistConfig): SimulatedTypistRun {
  const mode: SimulatedRunMode = config.mode ?? 'practice';
  const controllerModeId = resolveControllerModeId(mode);
  const policy = MODE_INPUT_POLICIES[controllerModeId];
  const isShooterMode = policy.backspace === 'release-lock';
  const isSignalRun = mode === 'signal-run';
  const isBackspaceDisabled = policy.backspace === 'disabled';

  const rng = createSeededRng(config.seed);
  const baseIkiMs = 12000 / Math.max(1, config.targetWpm);
  const jitter = Math.min(0.5, Math.max(0, config.jitter ?? 0.12));
  const errorRate = Math.min(1, Math.max(0, config.errorRate));
  const correctionProb = isBackspaceDisabled
    ? 0
    : Math.min(1, Math.max(0, config.correctionProbability));

  let clockMs = 100;
  const nextStepMs = (): number => {
    if (jitter === 0) return baseIkiMs;
    const factor = 1 + (rng() * 2 - 1) * jitter;
    return Math.max(5, Math.round(baseIkiMs * factor * 100) / 100);
  };

  const host = new EventTarget();
  const controller = new TypingInputController({
    modeId: controllerModeId,
    now: () => clockMs,
  });
  controller.attach(host);

  const normalizedPresented = normalizeMetricText(config.presentedText, { strictQuotes: false });
  const rawWords = normalizedPresented.split(' ').filter((w) => w.length > 0);
  const wordUnitsList = rawWords.map((w) => graphemes(w));

  const emittedIntents: InputIntent[] = [];
  const recordedEvents: KeystrokeEvent[] = [];

  // Consumer state updated strictly from emitted controller InputIntents
  const liveBuffer: string[] = [];
  let activeWordIdx = 0;
  let activeCharIdx = 0;
  const arcadeTargets: ArcadeTargetMetricInput[] = [];

  const flatExpectedUnits: string[] = isSignalRun
    ? wordUnitsList.flat()
    : graphemes(normalizedPresented);

  controller.onIntent((intent) => {
    emittedIntents.push(intent);
    if (isShooterMode) {
      if (intent.kind === 'char') {
        const target = arcadeTargets[activeWordIdx];
        const wordUnits = wordUnitsList[activeWordIdx] ?? [];
        const expected = wordUnits[activeCharIdx] ?? null;
        const matched =
          expected !== null && intent.char.toLowerCase() === expected.toLowerCase();
        recordedEvents.push({
          t: intent.t,
          kind: 'char',
          char: intent.char,
          expected,
          code: intent.code,
          targetId: target?.id,
        });
        if (matched) {
          liveBuffer.push(expected);
          activeCharIdx++;
          if (activeCharIdx >= wordUnits.length) {
            if (target) target.completed = true;
            activeWordIdx++;
            activeCharIdx = 0;
          }
        }
      }
      return;
    }

    if (isSignalRun) {
      if (intent.kind === 'char') {
        const wordUnits = wordUnitsList[activeWordIdx] ?? [];
        const expected = wordUnits[activeCharIdx] ?? null;
        recordedEvents.push({
          t: intent.t,
          kind: 'char',
          char: intent.char,
          expected,
          code: intent.code,
        });
        liveBuffer.push(intent.char);
        activeCharIdx++;
      } else if (intent.kind === 'backspace') {
        recordedEvents.push({ t: intent.t, kind: 'backspace' });
        if (activeCharIdx > 0 && liveBuffer.length > 0) {
          liveBuffer.pop();
          activeCharIdx--;
        }
      } else if (intent.kind === 'commit') {
        recordedEvents.push({ t: intent.t, kind: 'commit' });
        activeWordIdx++;
        activeCharIdx = 0;
      }
      return;
    }

    // Prose / race / ghost-gp / daily-gauntlet / rhythm-typing / boss-duel / accuracy-challenge
    if (intent.kind === 'char') {
      const pos = liveBuffer.length;
      const expected = flatExpectedUnits[pos] ?? null;
      recordedEvents.push({
        t: intent.t,
        kind: 'char',
        char: intent.char,
        expected,
        code: intent.code,
      });
      liveBuffer.push(intent.char);
    } else if (intent.kind === 'backspace') {
      if (!isBackspaceDisabled) {
        recordedEvents.push({ t: intent.t, kind: 'backspace' });
        if (liveBuffer.length > 0) {
          liveBuffer.pop();
        }
      }
    }
  });

  // Ground truth counters tracked by the bot as it dispatches physical keyevents
  let gtTotalCharKeys = 0;
  let gtCorrectCharKeys = 0;
  let gtF = 0;
  let gtIF = 0;
  let gtINF = 0;
  let gtCreditedChars = 0;
  let gtWordsCompleted = 0;
  let firstCharTime: number | null = null;
  let lastCharTime: number | null = null;
  let consecutiveUncorrected = 0;

  const dispatchKey = (key: string, isChar: boolean) => {
    clockMs = Math.round((clockMs + nextStepMs()) * 100) / 100;
    const code = key === 'Backspace' ? 'Backspace' : key === 'Enter' ? 'Enter' : keyCodeForChar(key);
    host.dispatchEvent(createSyntheticKeydown(key, code, clockMs));
    if (isChar) {
      if (firstCharTime === null) firstCharTime = clockMs;
      lastCharTime = clockMs;
    }
  };

  if (isShooterMode) {
    for (let wIdx = 0; wIdx < wordUnitsList.length; wIdx++) {
      const wordUnits = wordUnitsList[wIdx];
      arcadeTargets.push({
        id: `target-${wIdx}`,
        word: wordUnits.join(''),
        spawnedAt: Math.max(0, clockMs - 50),
        completed: false,
      });
      for (let cIdx = 0; cIdx < wordUnits.length; cIdx++) {
        const expected = wordUnits[cIdx];
        if (rng() < errorRate) {
          const wrong = pickSafeWrongChar(wordUnits, expected, 0, rng);
          dispatchKey(wrong, true);
          gtTotalCharKeys++;
        }
        dispatchKey(expected, true);
        gtTotalCharKeys++;
        gtCorrectCharKeys++;
      }
      gtWordsCompleted++;
      gtCreditedChars += wordUnits.length;
    }
  } else {
    let globalCursor = 0;
    for (let wIdx = 0; wIdx < wordUnitsList.length; wIdx++) {
      const wordUnits = wordUnitsList[wIdx];
      const hasTrailingSpace = wIdx < wordUnitsList.length - 1;
      let wordUncorrectedErrors = 0;

      for (let cIdx = 0; cIdx < wordUnits.length; cIdx++) {
        const expected = wordUnits[cIdx];
        const nearby = flatExpectedUnits.slice(
          Math.max(0, globalCursor - 8),
          Math.min(flatExpectedUnits.length, globalCursor + 9),
        );
        if (rng() < errorRate) {
          const wrong = pickSafeWrongChar(nearby, expected, consecutiveUncorrected, rng);
          dispatchKey(wrong, true);
          gtTotalCharKeys++;

          if (!isBackspaceDisabled && rng() < correctionProb) {
            dispatchKey('Backspace', false);
            gtF++;
            gtIF++;
            dispatchKey(expected, true);
            gtTotalCharKeys++;
            gtCorrectCharKeys++;
            consecutiveUncorrected = 0;
          } else {
            gtINF++;
            wordUncorrectedErrors++;
            consecutiveUncorrected++;
          }
        } else {
          dispatchKey(expected, true);
          gtTotalCharKeys++;
          gtCorrectCharKeys++;
          consecutiveUncorrected = 0;
        }
        globalCursor++;
      }

      if (isSignalRun) {
        dispatchKey('Enter', false);
        if (wordUncorrectedErrors === 0) {
          gtWordsCompleted++;
          gtCreditedChars += wordUnits.length;
        }
      } else {
        if (hasTrailingSpace) {
          dispatchKey(' ', true);
          gtTotalCharKeys++;
          gtCorrectCharKeys++;
          consecutiveUncorrected = 0;
          globalCursor++;
        }
        if (wordUncorrectedErrors === 0) {
          gtWordsCompleted++;
          gtCreditedChars += wordUnits.length + (hasTrailingSpace ? 1 : 0);
        }
      }
    }
  }

  controller.detach();

  const transcribedText = liveBuffer.join('');
  const effectivePresented = isShooterMode
    ? wordUnitsList.map((u) => u.join('')).join('')
    : isSignalRun
      ? normalizedPresented
      : normalizedPresented;

  const canonical = computeCanonicalMetrics({
    presentedText: effectivePresented,
    transcribedText,
    events: recordedEvents,
    caseSensitive: policy.caseSensitiveDefault,
    strictQuotes: false,
    rejectIncorrect: isShooterMode,
    arcadeTargets: isShooterMode ? arcadeTargets : undefined,
  });

  // Ground truth C & INF
  const totalEvaluatedUnits = isShooterMode
    ? wordUnitsList.reduce((sum, u) => sum + u.length, 0)
    : isSignalRun
      ? flatExpectedUnits.length
      : flatExpectedUnits.length;
  // Signal Run ends each word with a commit event, so the separator spaces are never typed
  // and are not counted as omitted characters (they earn no credit either).
  const effectiveInf = gtINF;
  const effectiveMaxLen = totalEvaluatedUnits;
  const gtC = effectiveMaxLen - effectiveInf;
  const denom = gtC + effectiveInf + gtIF;
  const gtTER = denom === 0 ? 0 : ((effectiveInf + gtIF) / denom) * 100;
  const gtCER = denom === 0 ? 0 : (gtIF / denom) * 100;
  const gtUER = denom === 0 ? 0 : (effectiveInf / denom) * 100;
  const transcribedLen = graphemes(transcribedText).length;
  const gtKSPC = transcribedLen === 0 ? null : (gtTotalCharKeys + gtF) / transcribedLen;
  const gtAccuracy = gtTotalCharKeys === 0 ? null : (gtCorrectCharKeys / gtTotalCharKeys) * 100;
  const gtActiveDurationMs =
    firstCharTime !== null && lastCharTime !== null && gtTotalCharKeys >= 2
      ? Math.max(0, lastCharTime - firstCharTime)
      : 0;
  const gtNetWpm =
    gtActiveDurationMs < 2000 ? null : (gtCreditedChars * 12000) / gtActiveDurationMs;
  const gtRawWpm =
    gtActiveDurationMs < 2000 ? null : (gtTotalCharKeys * 12000) / gtActiveDurationMs;

  const groundTruth: TypistGroundTruth = {
    C: gtC,
    INF: effectiveInf,
    IF: gtIF,
    F: gtF,
    TER: gtTER,
    CER: gtCER,
    UER: gtUER,
    KSPC: gtKSPC,
    keystrokeAccuracy: gtAccuracy,
    netWpm: gtNetWpm,
    rawWpm: gtRawWpm,
    activeDurationMs: gtActiveDurationMs,
    charKeystrokes: gtTotalCharKeys,
    correctCharKeystrokes: gtCorrectCharKeys,
    creditedWordChars: gtCreditedChars,
    wordsCompleted: gtWordsCompleted,
  };

  return {
    mode,
    config,
    groundTruth,
    canonical,
    emittedIntents,
    recordedEvents,
    transcribedText,
  };
}

/**
 * Assert that `canonical.ts` matches the simulated typist's ground truth within `±tolerance` (default `±0.01`).
 */
export function assertTypistGroundTruth(run: SimulatedTypistRun, tolerance = 0.01): void {
  const { groundTruth: gt, canonical: actual, mode } = run;
  const checkInt = (name: string, a: number, b: number) => {
    if (a !== b) {
      throw new Error(`[${mode}] ${name} mismatch: canonical=${a}, groundTruth=${b}`);
    }
  };
  const checkFloat = (name: string, a: number | null, b: number | null) => {
    if (a === null || b === null) {
      if (a !== b) {
        throw new Error(`[${mode}] ${name} nullability mismatch: canonical=${a}, groundTruth=${b}`);
      }
      return;
    }
    if (Math.abs(a - b) > tolerance) {
      throw new Error(
        `[${mode}] ${name} out of ±${tolerance} tolerance: canonical=${a}, groundTruth=${b}, diff=${Math.abs(a - b)}`,
      );
    }
  };

  checkInt('C', actual.C, gt.C);
  checkInt('INF', actual.INF, gt.INF);
  checkInt('IF', actual.IF, gt.IF);
  checkInt('F', actual.F, gt.F);
  checkInt('wordsCompleted', actual.wordsCompleted, gt.wordsCompleted);
  checkFloat('TER', actual.TER, gt.TER);
  checkFloat('CER', actual.CER, gt.CER);
  checkFloat('UER', actual.UER, gt.UER);
  checkFloat('KSPC', actual.KSPC, gt.KSPC);
  checkFloat('keystrokeAccuracy', actual.keystrokeAccuracy, gt.keystrokeAccuracy);
  checkFloat('netWpm', actual.netWpm, gt.netWpm);
  checkFloat('rawWpm', actual.rawWpm, gt.rawWpm);
}
