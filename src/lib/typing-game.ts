import {
  computeCanonicalMetrics,
  formatAccuracyDisplay,
  type ArcadeTargetMetricInput,
  type CanonicalMetricsResult,
  type KeystrokeEvent,
} from "../domain/metrics/canonical";
import { graphemes } from "./typing-core/transcript";

export const SIGNAL_RUN_VERSION = "signal-run-v1";
export const SIGNAL_RUN_DURATION = 60_000;
export const SIGNAL_RUN_GATES_PER_STAGE = 6;
export const SIGNAL_RUN_TOTAL_GATES = 18;
export const CLEAN_SIGNAL_STEP_BONUS = 25;
export const CLEAN_SIGNAL_MILESTONES = [3, 6, 12, 18] as const;

/** Zero-based relay obstacle gate indices across the 3 stages (1 in Stage 1, 2 in Stage 2, 3 in Stage 3). */
export const SIGNAL_RUN_OBSTACLE_GATES = [4, 7, 10, 13, 15, 17] as const;

export const SIGNAL_RUN_STAGES = [
  {
    name: "The uplink",
    label: "Find the signal",
    words: [
      "glow",
      "beam",
      "wave",
      "echo",
      "link",
      "flow",
      "star",
      "path",
      "dawn",
      "calm",
      "rise",
      "open",
    ],
  },
  {
    name: "The crossing",
    label: "Carry it further",
    words: [
      "signal",
      "orbit",
      "drift",
      "pulse",
      "quiet",
      "light",
      "relay",
      "spark",
      "focus",
      "clear",
      "trace",
      "unity",
    ],
  },
  {
    name: "The horizon",
    label: "Bring the network home",
    words: [
      "horizon",
      "radiant",
      "clarity",
      "journey",
      "connect",
      "balance",
      "harmony",
      "reflect",
      "starlight",
      "resonance",
      "velocity",
      "discover",
    ],
  },
] as const;

/**
 * Original relay obstacle word pools strictly stratified by character length:
 * - Tier 0: 6–7 letters (baseline pace < 12 gates/min)
 * - Tier 1: 8–9 letters (elevated pace >= 12 gates/min)
 * - Tier 2: 10–11 letters (rapid pace >= 22 gates/min)
 * - Tier 3: 12–14 letters (overdrive pace >= 36 gates/min)
 */
export const SIGNAL_RUN_OBSTACLE_TIERS = [
  [
    "beacon",
    "vector",
    "uplink",
    "filter",
    "bridge",
    "anchor",
    "sector",
    "switch",
    "packet",
    "router",
    "conduit",
    "transit",
  ],
  [
    "waypoint",
    "waveform",
    "receiver",
    "repeater",
    "spectrum",
    "corridor",
    "terminal",
    "altitude",
    "junction",
    "override",
    "harmonic",
    "telemetry",
  ],
  [
    "wavelength",
    "checkpoint",
    "ionosphere",
    "modulation",
    "pathfinder",
    "switchgear",
    "fieldstone",
    "substation",
    "watchtower",
    "transceiver",
    "calibration",
    "diagnostics",
  ],
  [
    "transmission",
    "oscilloscope",
    "synchronizer",
    "microseconds",
    "multiplexing",
    "constellation",
    "triangulation",
    "magnetosphere",
    "recalibration",
    "amplification",
    "counterweight",
    "interferometer",
  ],
] as const;

export type SignalSpeedTier = 0 | 1 | 2 | 3;
export type TypingGameMode = "calm" | "paced";
export type TypingGamePhase = "ready" | "playing" | "paused" | "complete";

export interface TypingGameEdit {
  start: number;
  end: number;
  text: string;
}

export interface TypingGameState {
  version: typeof SIGNAL_RUN_VERSION;
  mode: TypingGameMode;
  phase: TypingGamePhase;
  seed: number;
  deck: readonly string[];
  gate: number;
  draft: string;
  attempts: number;
  correctAttempts: number;
  deletedCharacters: number;
  gateMistakes: number;
  cleanGates: number;
  cleanChain: number;
  bestCleanChain: number;
  cleanStreak: number;
  peakCleanStreak: number;
  cleanSignalBonus: number;
  rollingGatesPerMin: number;
  speedTier: SignalSpeedTier;
  obstacleGates: readonly number[];
  gateClearedAtMs: readonly number[];
  errorCountsByKey: Readonly<Record<string, number>>;
  keystrokeLog: readonly KeystrokeEvent[];
  elapsedMs: number;
  lastAt: number | null;
  paused: boolean;
  assisted: boolean;
  outcome: "cleared" | "timeout" | "ended" | null;
}

export function isSignalObstacleGate(
  gateIndex: number,
  obstacleGates: readonly number[] = SIGNAL_RUN_OBSTACLE_GATES,
): boolean {
  return obstacleGates.includes(gateIndex);
}

export function computeSignalSpeedTier(rollingGatesPerMin: number): SignalSpeedTier {
  if (!Number.isFinite(rollingGatesPerMin) || rollingGatesPerMin < 12) return 0;
  if (rollingGatesPerMin < 22) return 1;
  if (rollingGatesPerMin < 36) return 2;
  return 3;
}

export function computeRollingGatesPerMin(
  gateClearedAtMs: readonly number[],
  windowSize = 3,
): number {
  const count = gateClearedAtMs.length;
  if (count === 0) return 0;
  const spanCount = Math.min(Math.max(1, windowSize), count);
  const startMs = count > spanCount ? gateClearedAtMs[count - 1 - spanCount] : 0;
  const endMs = gateClearedAtMs[count - 1];
  const deltaMs = Math.max(250, endMs - startMs);
  return Math.min(180, (spanCount * 60_000) / deltaMs);
}

/** Deterministic obstacle word selector seeded by (seed, gateIndex, tier). */
export function selectRelayObstacleWord(
  seed: number,
  gateIndex: number,
  tier: SignalSpeedTier,
  existingDeck: readonly string[],
): string {
  const pool = SIGNAL_RUN_OBSTACLE_TIERS[tier];
  let state =
    ((seed >>> 0) ^
      Math.imul(gateIndex + 1, 0x9e3779b1) ^
      Math.imul(tier + 1, 0x85ebca6b)) >>>
      0 || 1;
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  const startIdx = (state >>> 0) % pool.length;
  for (let offset = 0; offset < pool.length; offset++) {
    const candidate = pool[(startIdx + offset) % pool.length];
    if (
      !existingDeck.some(
        (word, idx) => idx !== gateIndex && word === candidate,
      )
    ) {
      return candidate;
    }
  }
  return pool[startIdx];
}

/** Same small public word pools, shuffled locally; no remote content or assets. */
export function signalRunDeck(seed: number): string[] {
  let value = seed >>> 0 || 1;
  const random = () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4_294_967_296;
  };
  return SIGNAL_RUN_STAGES.flatMap((stage) => {
    const words: string[] = [...stage.words];
    for (let index = words.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [words[index], words[other]] = [words[other], words[index]];
    }
    return words.slice(0, SIGNAL_RUN_GATES_PER_STAGE);
  });
}

export function createTypingGame(
  mode: TypingGameMode = "calm",
  seed = 1,
): TypingGameState {
  const normalizedSeed = seed >>> 0 || 1;
  return {
    version: SIGNAL_RUN_VERSION,
    mode,
    phase: "ready",
    seed: normalizedSeed,
    deck: signalRunDeck(normalizedSeed),
    gate: 0,
    draft: "",
    attempts: 0,
    correctAttempts: 0,
    deletedCharacters: 0,
    gateMistakes: 0,
    cleanGates: 0,
    cleanChain: 0,
    bestCleanChain: 0,
    cleanStreak: 0,
    peakCleanStreak: 0,
    cleanSignalBonus: 0,
    rollingGatesPerMin: 0,
    speedTier: 0,
    obstacleGates: SIGNAL_RUN_OBSTACLE_GATES,
    gateClearedAtMs: [],
    errorCountsByKey: {},
    keystrokeLog: [],
    elapsedMs: 0,
    lastAt: null,
    paused: false,
    assisted: false,
    outcome: null,
  };
}

export function startTypingGame(
  state: TypingGameState,
  now: number,
): TypingGameState {
  if (state.phase !== "ready" || !Number.isFinite(now)) return state;
  // Launch prepares the target and native field. Only inserted text starts time.
  return { ...state, phase: "playing", lastAt: null };
}

/** A monotonic active clock, never a count of timer callbacks. Paused time is excluded. */
export function tickTypingGame(
  state: TypingGameState,
  now: number,
): TypingGameState {
  if (
    state.phase !== "playing" ||
    state.lastAt === null ||
    !Number.isFinite(now) ||
    now <= state.lastAt
  )
    return state;
  const elapsedMs = state.elapsedMs + now - state.lastAt;
  if (state.mode === "paced" && elapsedMs >= SIGNAL_RUN_DURATION) {
    return {
      ...state,
      elapsedMs: SIGNAL_RUN_DURATION,
      lastAt: null,
      phase: "complete",
      outcome: "timeout",
    };
  }
  return { ...state, elapsedMs, lastAt: now };
}

function completedGatesGraphemeOffset(
  deck: readonly string[],
  gate: number,
): number {
  let total = 0;
  const limit = Math.min(gate, deck.length);
  for (let i = 0; i < limit; i++) {
    total += graphemes(deck[i]).length;
  }
  return total;
}

/** Native input is diffed in normalized graphemes. Every inserted unit is an
 * attempt, including corrections, extra letters and an IME batch's characters.
 * Deletions never remove original error evidence. No physical-key timing is inferred.
 */
export function editTypingGame(
  state: TypingGameState,
  text: string,
  now: number,
  assisted = false,
  nativeEdit?: TypingGameEdit,
  options: { caseSensitive?: boolean; strictQuotes?: boolean } = {},
): TypingGameState {
  if (!Number.isFinite(now)) return state;
  const current = tickTypingGame(state, now);
  if (current.phase !== "playing") return current;
  const normalizeForGate = (s: string) => {
    const folded = options.strictQuotes
      ? s.normalize("NFC")
      : s
          .normalize("NFC")
          .replace(/[\u2018\u2019\u201B\u2032\u02BC]/gu, "'")
          .replace(/[\u201C\u201D\u201F\u2033]/gu, '"');
    if (options.caseSensitive || !current.deck[current.gate]) return folded;
    const targetUnits = graphemes(current.deck[current.gate]);
    return graphemes(folded)
      .map((u, idx) =>
        targetUnits[idx] &&
        u.toLocaleLowerCase() === targetUnits[idx].toLocaleLowerCase()
          ? targetUnits[idx]
          : u,
      )
      .join("");
  };
  const normalized = normalizeForGate(text);
  if (normalized.length > 512) return current;
  const before = graphemes(current.draft),
    after = graphemes(normalized);
  if (after.length > 64) return current;
  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start] === after[start]
  )
    start++;
  let end = before.length,
    nextEnd = after.length;
  while (
    end > start &&
    nextEnd > start &&
    before[end - 1] === after[nextEnd - 1]
  ) {
    end--;
    nextEnd--;
  }
  let inserted = after.slice(start, nextEnd);
  if (
    nativeEdit &&
    Number.isInteger(nativeEdit.start) &&
    Number.isInteger(nativeEdit.end) &&
    nativeEdit.start >= 0 &&
    nativeEdit.end >= nativeEdit.start &&
    nativeEdit.end <= before.length &&
    normalizeForGate(
      before.slice(0, nativeEdit.start).join("") +
        nativeEdit.text +
        before.slice(nativeEdit.end).join(""),
    ) === normalized
  ) {
    const insertedLen = graphemes(nativeEdit.text.normalize("NFC")).length;
    start = nativeEdit.start;
    end = nativeEdit.end;
    nextEnd = start + insertedLen;
    inserted = after.slice(start, nextEnd);
  }
  if (start === end && start === nextEnd) {
    // A replacement can leave the same visible text when beforeinput supplied
    // no usable range. Preserve observed assistance without inventing attempts.
    return assisted && !current.assisted
      ? { ...current, assisted: true }
      : current;
  }

  const target = graphemes(current.deck[current.gate] ?? "");
  const correct = inserted.filter(
    (unit, index) => target[start + index] === unit,
  ).length;
  const addedMistakes = inserted.length - correct;
  const deletedCount = end - start;

  let nextErrorCounts = current.errorCountsByKey;
  if (addedMistakes > 0) {
    const updated: Record<string, number> = { ...current.errorCountsByKey };
    for (let index = 0; index < inserted.length; index++) {
      const unit = inserted[index];
      const expectedUnit = target[start + index];
      if (expectedUnit !== undefined && unit !== expectedUnit) {
        const key = expectedUnit.toLocaleLowerCase();
        updated[key] = (updated[key] ?? 0) + 1;
      }
    }
    nextErrorCounts = updated;
  }

  const gateOffset = completedGatesGraphemeOffset(current.deck, current.gate);
  const appendedEvents: KeystrokeEvent[] = [];
  if (deletedCount > 0) {
    appendedEvents.push({
      t: current.elapsedMs,
      kind: "backspace",
      deleteCount: deletedCount,
      deleteStart: gateOffset + start,
    });
  }
  for (let index = 0; index < inserted.length; index++) {
    const unit = inserted[index];
    const expectedUnit = target[start + index] ?? null;
    appendedEvents.push({
      t: current.elapsedMs,
      kind: "char",
      char: unit,
      expected: expectedUnit,
      insertAt: gateOffset + start + index,
      buffered: true,
      stray: false,
      targetId: `gate-${current.gate}`,
    });
  }

  return {
    ...current,
    lastAt: current.lastAt ?? (inserted.length ? now : null),
    draft: normalized,
    attempts: current.attempts + inserted.length,
    correctAttempts: current.correctAttempts + correct,
    deletedCharacters: current.deletedCharacters + deletedCount,
    gateMistakes: current.gateMistakes + addedMistakes,
    cleanStreak: addedMistakes > 0 ? 0 : current.cleanStreak,
    errorCountsByKey: nextErrorCounts,
    keystrokeLog:
      appendedEvents.length > 0
        ? [...current.keystrokeLog, ...appendedEvents]
        : current.keystrokeLog,
    assisted: current.assisted || assisted,
  };
}

export function canOpenTypingGate(state: TypingGameState): boolean {
  return state.phase === "playing" && state.draft === state.deck[state.gate];
}

export function openTypingGate(
  state: TypingGameState,
  now: number,
): TypingGameState {
  const current = tickTypingGame(state, now);
  if (!canOpenTypingGate(current)) return current;
  const gate = current.gate + 1;
  const clean = current.gateMistakes === 0;
  const cleanChain = clean ? current.cleanChain + 1 : 0;
  const cleanStreak = cleanChain;
  const peakCleanStreak = Math.max(current.peakCleanStreak, cleanStreak);
  const bonusDelta = clean ? cleanStreak * CLEAN_SIGNAL_STEP_BONUS : 0;
  const cleanSignalBonus = current.cleanSignalBonus + bonusDelta;
  const cleared = gate === current.deck.length;

  const gateClearedAtMs = [...current.gateClearedAtMs, current.elapsedMs];
  const rollingGatesPerMin = computeRollingGatesPerMin(gateClearedAtMs);
  const speedTier = computeSignalSpeedTier(rollingGatesPerMin);

  let nextDeck = current.deck;
  if (!cleared && current.deck.length === SIGNAL_RUN_TOTAL_GATES) {
    const obstacle = isSignalObstacleGate(gate, current.obstacleGates);
    const stageIndex = Math.floor(gate / SIGNAL_RUN_GATES_PER_STAGE);
    if (obstacle) {
      const effectiveTier: SignalSpeedTier =
        stageIndex === 0
          ? (Math.min(2, speedTier) as SignalSpeedTier)
          : stageIndex === 1
            ? speedTier
            : (Math.max(1, speedTier) as SignalSpeedTier);
      const scaledWord = selectRelayObstacleWord(
        current.seed,
        gate,
        effectiveTier,
        current.deck,
      );
      if (scaledWord !== current.deck[gate]) {
        const copy = [...current.deck];
        copy[gate] = scaledWord;
        nextDeck = copy;
      }
    } else if (stageIndex >= 1 && speedTier >= 2) {
      const bonusTier = (speedTier - 1) as SignalSpeedTier;
      const candidate = selectRelayObstacleWord(
        current.seed,
        gate,
        bonusTier,
        current.deck,
      );
      if (candidate.length > current.deck[gate].length) {
        const copy = [...current.deck];
        copy[gate] = candidate;
        nextDeck = copy;
      }
    }
  }

  return {
    ...current,
    deck: nextDeck,
    gate,
    draft: "",
    gateMistakes: 0,
    cleanGates: current.cleanGates + Number(clean),
    cleanChain,
    bestCleanChain: Math.max(current.bestCleanChain, cleanChain),
    cleanStreak,
    peakCleanStreak,
    cleanSignalBonus,
    rollingGatesPerMin,
    speedTier,
    gateClearedAtMs,
    keystrokeLog: [
      ...current.keystrokeLog,
      { t: current.elapsedMs, kind: "commit", targetId: `gate-${current.gate}` },
    ],
    phase: cleared ? "complete" : "playing",
    outcome: cleared ? "cleared" : null,
    lastAt: cleared ? null : current.lastAt,
  };
}

export function pauseTypingGame(
  state: TypingGameState,
  now: number,
): TypingGameState {
  const current = tickTypingGame(state, now);
  return current.phase === "playing"
    ? {
        ...current,
        phase: "paused",
        paused: current.paused || current.attempts > 0,
        lastAt: null,
      }
    : current;
}

export function resumeTypingGame(
  state: TypingGameState,
  now: number,
): TypingGameState {
  return state.phase === "paused" && Number.isFinite(now)
    ? { ...state, phase: "playing", lastAt: state.attempts > 0 ? now : null }
    : state;
}

export function endTypingGame(
  state: TypingGameState,
  now: number,
): TypingGameState {
  const current = tickTypingGame(state, now);
  return current.phase === "playing" || current.phase === "paused"
    ? { ...current, phase: "complete", outcome: "ended", lastAt: null }
    : current;
}

export function typingGameAccuracy(
  state: Pick<TypingGameState, "attempts" | "correctAttempts">,
): number | null {
  return state.attempts ? (state.correctAttempts / state.attempts) * 100 : null;
}

/**
 * Compute Soukoreff & MacKenzie canonical metrics (`TER`, `CER`, `UER`, `KSPC`, `keystrokeAccuracy`)
 * directly via `src/domain/metrics/canonical.ts` for Signal Run results inspection.
 */
export function computeSignalRunCanonicalMetrics(
  state: TypingGameState,
): CanonicalMetricsResult {
  const completedCount = Math.min(state.gate, state.deck.length);
  const completedWords = state.deck.slice(0, completedCount);
  const completedText = completedWords.join("");

  const currentWord =
    state.gate < state.deck.length ? (state.deck[state.gate] ?? "") : "";
  const currentTargetUnits = graphemes(currentWord);
  const draftUnits = graphemes(state.draft);
  const partialTarget =
    draftUnits.length > 0
      ? currentTargetUnits
          .slice(0, Math.min(currentTargetUnits.length, draftUnits.length))
          .join("")
      : "";

  const presentedText = completedText + partialTarget;
  const transcribedText = completedText + state.draft;

  const arcadeTargets: ArcadeTargetMetricInput[] = completedWords.map(
    (word, idx) => ({
      id: `gate-${idx}`,
      word,
      spawnedAt: idx === 0 ? 0 : (state.gateClearedAtMs[idx - 1] ?? 0),
      completed: true,
    }),
  );

  return computeCanonicalMetrics({
    presentedText,
    transcribedText,
    events: state.keystrokeLog,
    caseSensitive: false,
    strictQuotes: false,
    arcadeTargets,
    explicitActiveDurationMs: state.elapsedMs,
  });
}

/** Top expected character keys that accumulated errors during the run (max 5). */
export function signalRunFocusKeys(
  state: Pick<TypingGameState, "errorCountsByKey">,
  limit = 5,
): string[] {
  return Object.entries(state.errorCountsByKey)
    .filter(([key, count]) => key.trim().length > 0 && count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, Math.max(1, limit))
    .map(([key]) => key);
}

/** Build a targeted `/learn?focusKeys=...` deep-link when specific characters had errors. */
export function signalRunLearnHref(
  state: Pick<TypingGameState, "errorCountsByKey">,
  options: { language?: string; layout?: string } = {},
): string | null {
  const focusKeys = signalRunFocusKeys(state);
  if (focusKeys.length === 0) return null;
  const focusParam = focusKeys.map((key) => encodeURIComponent(key)).join(",");
  const plainKeys = focusKeys.join("");
  let href = `/learn?focusKeys=${focusParam}`;
  if (plainKeys) {
    href += `&keys=${encodeURIComponent(plainKeys)}`;
  }
  if (options.language) {
    href += `&language=${encodeURIComponent(options.language)}`;
  }
  if (options.layout) {
    href += `&layout=${encodeURIComponent(options.layout)}`;
  }
  return href;
}

export { formatAccuracyDisplay };
