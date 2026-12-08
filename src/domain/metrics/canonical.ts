import type { PauseInterval, SessionConfig, SessionEvent, SessionResult, TargetSegment } from '../../lib/typing-core/types.ts';
import {
  alignTranscript,
  applyEvent,
  emptyTranscript,
  graphemes,
  normalizeTarget,
  segmentPrecedesEvent,
  targetGraphemes,
} from '../../lib/typing-core/transcript.ts';
import { activeOffset, levenshteinGraphemes, rate, soukoreffRates } from '../../lib/typing-core/metrics.ts';

export { activeOffset, graphemes, levenshteinGraphemes, soukoreffRates };

/** Minimum active run duration (ms) required to report numeric WPM (§5.2 / §5.3). */
export const MIN_WPM_ACTIVE_DURATION_MS = 2000;

/** Rolling window size (ms) for Burst WPM (§5.2). */
export const BURST_WINDOW_MS = 5000;

const CURLY_SINGLE_QUOTES = /[\u2018\u2019\u201B\u2032\u02BC]/gu;
const CURLY_DOUBLE_QUOTES = /[\u201C\u201D\u201F\u2033]/gu;

export interface KeystrokeEvent {
  t: number;
  kind: 'char' | 'backspace' | 'commit';
  char?: string;
  expected?: string | null;
  code?: string | null;
  targetId?: string;
  holdMs?: number | null;
  stray?: boolean;
  provenance?: string;
  /** Optional number of graphemes deleted by a range delete (defaults to 1). */
  deleteCount?: number;
  /** Optional start index in the retained buffer for range replacements/deletions. */
  deleteStart?: number;
  /** Optional insert position in the retained buffer for non-tail edits. */
  insertAt?: number;
  /** Optional override when an erroneous character was rejected before entering the buffer. */
  buffered?: boolean;
}

export interface ArcadeTargetMetricInput {
  id: string;
  word: string;
  spawnedAt: number;
  completed: boolean;
  missed?: boolean;
  destroyedByEmp?: boolean;
}

export interface CanonicalMetricsInput {
  presentedText: string;
  transcribedText?: string;
  events: readonly KeystrokeEvent[];
  pausedMs?: number;
  pauseIntervals?: readonly PauseInterval[];
  caseSensitive?: boolean;
  strictQuotes?: boolean;
  codeMode?: boolean;
  /** When true (arcade shooter or stop-on-error), wrong chars do not enter the edit buffer. */
  rejectIncorrect?: boolean;
  /** Optional discrete target telemetry for target-based arcade modes. */
  arcadeTargets?: readonly ArcadeTargetMetricInput[];
  /** Optional raw timestamps where target lock was manually released, breaking combo. */
  lockReleaseTimestamps?: readonly number[];
  /** Optional explicit active duration override (ms) for fixed-timer session adapters. */
  explicitActiveDurationMs?: number;
  /** Minimum active duration (ms) required to emit numeric WPM; defaults to 2000. */
  minWpmDurationMs?: number;
}

export interface CanonicalMetricsResult {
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
  consistency: number | null;
  burstWpm: number | null;
  activeDurationMs: number;
  charKeystrokes: number;
  correctCharKeystrokes: number;
  creditedWordChars: number;
  strayKeystrokes: number;
  strayRate: number | null;
  wordsCompleted: number;
  wordsMissed: number;
  peakCombo: number;
  medianTimeToLockMs: number | null;
  perCodeMedianLatencyMs: Record<string, number>;
}

export function normalizeMetricText(
  value: string,
  options: { strictQuotes?: boolean; codeMode?: boolean } = {},
): string {
  const base = options.codeMode ? value.replace(/\r\n/g, '\n') : value.normalize('NFC');
  if (options.strictQuotes) return base;
  return base.replace(CURLY_SINGLE_QUOTES, "'").replace(CURLY_DOUBLE_QUOTES, '"');
}

function foldCase(unit: string, caseSensitive: boolean): string {
  return caseSensitive ? unit : unit.toLowerCase();
}

export function computeMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Shared WPM rate formula: (units / 5) / (elapsedMs / 60000) = units * 12000 / elapsedMs.
 * Returns null when elapsedMs <= 0 or elapsedMs < minDurationMs.
 */
export function computeWpmRate(
  units: number,
  elapsedMs: number,
  minDurationMs = 0,
): number | null {
  if (!Number.isFinite(units) || !Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs < minDurationMs) {
    return null;
  }
  return rate(units, elapsedMs);
}

/**
 * Shared coefficient-of-variation consistency: 100 * (1 - clamp(stdev / mean, 0, 1)).
 * Returns null when fewer than 2 valid samples exist or mean <= 0.
 */
export function computeSeriesConsistency(samples: readonly number[]): number | null {
  const valid = samples.filter((v) => Number.isFinite(v) && v >= 0);
  if (valid.length < 2) return null;
  const mean = valid.reduce((sum, v) => sum + v, 0) / valid.length;
  if (mean <= 0) return 0;
  const variance = valid.reduce((sum, v) => sum + (v - mean) ** 2, 0) / valid.length;
  const cv = Math.sqrt(variance) / mean;
  const clampedCv = Math.min(1, Math.max(0, cv));
  return 100 * (1 - clampedCv);
}

/**
 * Display formatter (§5.2):
 * - Returns "—" when accuracy is null or non-finite.
 * - Shows "100%" only when accuracy >= 100 and all keystrokes were correct.
 * - Below 100 (e.g. 99.95%), formats to 1 decimal capped at "99.9%" so < 100 never rounds up to "100%".
 */
export function formatAccuracyDisplay(
  accuracy: number | null,
  options: { allCorrect?: boolean } = {},
): string {
  if (accuracy === null || !Number.isFinite(accuracy)) return '—';
  const clamped = Math.min(100, Math.max(0, accuracy));
  const isCleanHundred = clamped >= 100 && options.allCorrect !== false;
  if (isCleanHundred) return '100%';
  const oneDecimal = Math.min(99.9, Math.round(clamped * 10) / 10);
  return `${oneDecimal.toFixed(1)}%`;
}

/**
 * Display formatter for WPM (§5.2 / §5.3):
 * Hides WPM below 2.0 s (2000 ms) active duration, returning "—".
 */
export function formatWpmDisplay(
  wpm: number | null,
  activeDurationMs: number,
  decimals = 0,
): string {
  if (
    wpm === null ||
    !Number.isFinite(wpm) ||
    !Number.isFinite(activeDurationMs) ||
    activeDurationMs < MIN_WPM_ACTIVE_DURATION_MS
  ) {
    return '—';
  }
  const safe = Math.max(0, wpm);
  return decimals <= 0 ? `${Math.round(safe)}` : safe.toFixed(decimals);
}

interface WordToken {
  chars: string[];
  hasTrailingSpace: boolean;
  submitted: boolean;
}

function splitWords(units: readonly string[], submissions: readonly number[] = []): WordToken[] {
  if (units.length === 0 && submissions.length === 0) return [];
  // Count submissions per position: two submits at one index (e.g. an arcade target
  // abandoned with nothing typed, then the next one) are two word boundaries.
  const subCount = new Map<number, number>();
  for (const pos of submissions) subCount.set(pos, (subCount.get(pos) ?? 0) + 1);
  const subSet = { has: (pos: number) => subCount.has(pos) };
  const tokens: WordToken[] = [];
  let current: string[] = [];
  const flushSubmissions = (pos: number) => {
    const count = subCount.get(pos) ?? 0;
    for (let k = 0; k < count; k++) {
      tokens.push({ chars: current, hasTrailingSpace: false, submitted: true });
      current = [];
    }
  };
  for (let i = 0; i < units.length; i++) {
    if (subSet.has(i)) flushSubmissions(i);
    if (units[i] === ' ') {
      tokens.push({ chars: current, hasTrailingSpace: true, submitted: false });
      current = [];
    } else {
      current.push(units[i]);
    }
  }
  if (subSet.has(units.length)) {
    flushSubmissions(units.length);
  } else if (current.length > 0 || (units.length > 0 && units[units.length - 1] === ' ')) {
    if (current.length > 0) {
      tokens.push({ chars: current, hasTrailingSpace: false, submitted: false });
    }
  }
  return tokens;
}

/**
 * Compress scalar pausedMs out of the largest inter-character gaps when explicit
 * pauseIntervals were not provided, keeping relative timestamps aligned with activeDurationMs.
 */
function compressScalarPause(
  timestamps: readonly number[],
  pausedMs: number,
): { adjusted: number[]; pausedGapIndices: Set<number> } {
  const n = timestamps.length;
  const pausedGapIndices = new Set<number>();
  if (n < 2 || pausedMs <= 0) {
    return { adjusted: [...timestamps], pausedGapIndices };
  }
  const gaps = new Array<number>(n - 1);
  for (let i = 1; i < n; i++) {
    gaps[i - 1] = Math.max(0, timestamps[i] - timestamps[i - 1]);
  }
  let remaining = pausedMs;
  while (remaining > 1e-9) {
    let bestIdx = -1;
    let bestGap = 0;
    for (let i = 0; i < gaps.length; i++) {
      if (gaps[i] > bestGap) {
        bestGap = gaps[i];
        bestIdx = i;
      }
    }
    if (bestIdx === -1 || bestGap <= 0) break;
    const deduct = Math.min(remaining, bestGap);
    gaps[bestIdx] -= deduct;
    remaining -= deduct;
    pausedGapIndices.add(bestIdx + 1);
  }
  const adjusted = new Array<number>(n);
  adjusted[0] = timestamps[0];
  for (let i = 1; i < n; i++) {
    adjusted[i] = adjusted[i - 1] + gaps[i - 1];
  }
  return { adjusted, pausedGapIndices };
}

function crossesAnyPause(prevRawT: number, currRawT: number, pauses: readonly PauseInterval[]): boolean {
  for (const pause of pauses) {
    if (pause.startMs < currRawT && pause.endMs >= prevRawT && pause.endMs > pause.startMs) {
      return true;
    }
  }
  return false;
}

/**
 * Canonical metrics engine (§5.1–§5.3).
 * Exact 1:1 twin of `SparowType\Metrics\Canonical::compute()` in `backend/src/Metrics/Canonical.php`.
 */
export function computeCanonicalMetrics(input: CanonicalMetricsInput): CanonicalMetricsResult {
  const caseSensitive = input.caseSensitive ?? true;
  const strictQuotes = input.strictQuotes ?? false;
  const codeMode = input.codeMode ?? false;
  const rejectIncorrect = input.rejectIncorrect ?? false;
  const minWpmDurationMs = input.minWpmDurationMs ?? MIN_WPM_ACTIVE_DURATION_MS;
  const pauses = input.pauseIntervals ?? [];

  const normPresented = normalizeMetricText(input.presentedText, { strictQuotes, codeMode });
  const presentedRaw = graphemes(normPresented);
  const presentedCmp = presentedRaw.map((u) => foldCase(u, caseSensitive));

  const buffer: Array<{ char: string; cmpChar: string; correct: boolean }> = [];
  let F = 0;
  let IF = 0;
  let charKeystrokes = 0;
  let correctCharKeystrokes = 0;
  let strayKeystrokes = 0;
  let currentCombo = 0;
  let peakCombo = 0;

  const charActiveTimestamps: number[] = [];
  const charRawTimestamps: number[] = [];
  const charCodes: Array<string | null> = [];
  const submittedPositions: number[] = [];
  const firstCorrectByTarget = new Map<string, number>();

  const lockReleases = input.lockReleaseTimestamps ? [...input.lockReleaseTimestamps].sort((a, b) => a - b) : [];
  let lockReleaseIdx = 0;

  for (const event of input.events) {
    while (lockReleaseIdx < lockReleases.length && lockReleases[lockReleaseIdx] <= event.t) {
      currentCombo = 0;
      lockReleaseIdx++;
    }
    const activeT = pauses.length > 0 ? activeOffset(event.t, [...pauses]) : event.t;

    if (event.kind === 'backspace') {
      F++;
      const deleteCount = Math.max(0, event.deleteCount ?? 1);
      if (deleteCount > 0 && buffer.length > 0) {
        if (event.deleteStart !== undefined) {
          const start = Math.max(0, Math.min(buffer.length, event.deleteStart));
          const removed = buffer.splice(start, deleteCount);
          for (const item of removed) {
            if (!item.correct) IF++;
          }
          for (let s = submittedPositions.length - 1; s >= 0; s--) {
            const pos = submittedPositions[s];
            if (pos > start && pos <= start + removed.length) {
              submittedPositions.splice(s, 1);
            } else if (pos > start + removed.length) {
              submittedPositions[s] = pos - removed.length;
            }
          }
        } else {
          for (let k = 0; k < deleteCount && buffer.length > 0; k++) {
            const popped = buffer.pop()!;
            if (!popped.correct) IF++;
          }
          while (submittedPositions.length > 0 && submittedPositions[submittedPositions.length - 1] > buffer.length) {
            submittedPositions.pop();
          }
        }
      }
      continue;
    }

    if (event.kind === 'commit') {
      submittedPositions.push(buffer.length);
      continue;
    }

    if (event.kind === 'char') {
      const normChar = normalizeMetricText(event.char ?? '', { strictQuotes, codeMode });
      const rawUnits = graphemes(normChar);
      if (rawUnits.length === 0) continue;

      let expectedUnits: string[] | null | undefined;
      if (event.expected === null) {
        expectedUnits = null;
      } else if (event.expected !== undefined) {
        expectedUnits = graphemes(normalizeMetricText(event.expected, { strictQuotes, codeMode }));
      } else {
        expectedUnits = undefined;
      }

      let insertCursor =
        event.insertAt !== undefined ? Math.max(0, Math.min(buffer.length, event.insertAt)) : buffer.length;

      for (let uIdx = 0; uIdx < rawUnits.length; uIdx++) {
        const unit = rawUnits[uIdx];
        const cmpUnit = foldCase(unit, caseSensitive);

        let expectedCmp: string | null;
        if (expectedUnits === null) {
          expectedCmp = null;
        } else if (expectedUnits !== undefined) {
          const expUnit = expectedUnits[uIdx] ?? (rawUnits.length === 1 ? expectedUnits[0] : undefined);
          expectedCmp = expUnit !== undefined ? foldCase(expUnit, caseSensitive) : (presentedCmp[insertCursor] ?? null);
        } else {
          expectedCmp = presentedCmp[insertCursor] ?? null;
        }

        const isStray = event.stray === true || (event.expected === null && event.buffered !== true);
        const isCorrect = !isStray && expectedCmp !== null && cmpUnit === expectedCmp;

        charKeystrokes++;
        if (isStray) strayKeystrokes++;

        if (isCorrect) {
          correctCharKeystrokes++;
          currentCombo++;
          if (currentCombo > peakCombo) peakCombo = currentCombo;
          if (event.targetId && !firstCorrectByTarget.has(event.targetId)) {
            firstCorrectByTarget.set(event.targetId, activeT);
          }
        } else {
          currentCombo = 0;
        }

        charActiveTimestamps.push(activeT);
        charRawTimestamps.push(event.t);
        charCodes.push(uIdx === 0 ? (event.code ?? null) : null);

        const shouldBuffer =
          event.buffered !== undefined ? event.buffered : !isStray && (!rejectIncorrect || isCorrect);
        if (shouldBuffer) {
          if (insertCursor === buffer.length) {
            buffer.push({ char: unit, cmpChar: cmpUnit, correct: isCorrect });
          } else {
            buffer.splice(insertCursor, 0, { char: unit, cmpChar: cmpUnit, correct: isCorrect });
            for (let s = 0; s < submittedPositions.length; s++) {
              if (submittedPositions[s] > insertCursor) submittedPositions[s]++;
            }
          }
          insertCursor++;
        }
      }
    }
  }

  const transcribedRaw =
    input.transcribedText !== undefined
      ? graphemes(normalizeMetricText(input.transcribedText, { strictQuotes, codeMode }))
      : buffer.map((item) => item.char);
  const transcribedCmp = transcribedRaw.map((u) => foldCase(u, caseSensitive));

  // A target ended by a submit event (arcade) has no typed separator in the transcript.
  // Leave that untyped separator out of the presented side of the error distance as well,
  // or every clean word boundary would count as an uncorrected error. No credit is granted.
  const rateSubs = transcribedCmp.length === buffer.length ? submittedPositions : [];
  let presentedForRates = presentedCmp;
  if (rateSubs.length > 0 && !codeMode) {
    const typedWords = splitWords(transcribedCmp, rateSubs);
    presentedForRates = [];
    let word = 0;
    for (const unit of presentedCmp) {
      if (unit === ' ') {
        const typed = typedWords[word++];
        if (typed?.submitted) continue;
      }
      presentedForRates.push(unit);
    }
  }
  const rates = soukoreffRates(presentedForRates, transcribedCmp, IF, F, charKeystrokes);
  const keystrokeAccuracy =
    charKeystrokes === 0 ? null : (correctCharKeystrokes / charKeystrokes) * 100;
  const strayRate = charKeystrokes === 0 ? null : strayKeystrokes / charKeystrokes;

  // Word completion & credit (§5.2)
  let creditedWordChars = 0;
  let wordsCompleted = 0;
  let wordsMissed = 0;

  if (input.arcadeTargets) {
    for (const target of input.arcadeTargets) {
      if (target.completed) {
        wordsCompleted++;
        creditedWordChars += graphemes(
          normalizeMetricText(target.word, { strictQuotes, codeMode }),
        ).length;
      } else if (target.missed) {
        wordsMissed++;
      }
    }
  } else if (codeMode) {
    // Code mode has no prose spaces requirement; count matching positions in exact lines/tokens or aligned words.
    const pWords = splitWords(presentedCmp);
    const tWords = splitWords(transcribedCmp);
    const pairCount = Math.min(pWords.length, tWords.length);
    for (let i = 0; i < pairCount; i++) {
      const pw = pWords[i];
      const tw = tWords[i];
      const isLast = !pw.hasTrailingSpace;
      const exact =
        pw.chars.length === tw.chars.length &&
        pw.chars.every((ch, idx) => ch === tw.chars[idx]);
      if (exact && (tw.hasTrailingSpace || isLast)) {
        if (pw.chars.length > 0) wordsCompleted++;
        creditedWordChars += pw.chars.length + (pw.hasTrailingSpace && tw.hasTrailingSpace ? 1 : 0);
      }
    }
    const nonEmptyTargetWords = pWords.filter((w) => w.chars.length > 0).length;
    wordsMissed = Math.max(0, nonEmptyTargetWords - wordsCompleted);
  } else {
    const pWords = splitWords(presentedCmp);
    const subs = transcribedCmp.length === buffer.length ? submittedPositions : [];
    const tWords = splitWords(transcribedCmp, subs);
    const pairCount = Math.min(pWords.length, tWords.length);
    for (let i = 0; i < pairCount; i++) {
      const pw = pWords[i];
      const tw = tWords[i];
      const isLast = !pw.hasTrailingSpace;
      const exact =
        pw.chars.length > 0 &&
        tw.chars.length === pw.chars.length &&
        pw.chars.every((ch, idx) => ch === tw.chars[idx]);
      if (exact && (tw.hasTrailingSpace || tw.submitted || isLast)) {
        wordsCompleted++;
        const sepCredit = pw.hasTrailingSpace && tw.hasTrailingSpace ? 1 : 0;
        creditedWordChars += pw.chars.length + sepCredit;
      }
    }
    const nonEmptyTargetWords = pWords.filter((w) => w.chars.length > 0).length;
    wordsMissed = Math.max(0, nonEmptyTargetWords - wordsCompleted);
  }

  // Active duration & pause-adjusted relative timeline
  const scalarPausedMs = pauses.length > 0 ? 0 : Math.max(0, input.pausedMs ?? 0);
  const { adjusted: timelineActive, pausedGapIndices } =
    scalarPausedMs > 0
      ? compressScalarPause(charActiveTimestamps, scalarPausedMs)
      : { adjusted: charActiveTimestamps, pausedGapIndices: new Set<number>() };

  let activeDurationMs = 0;
  if (input.explicitActiveDurationMs !== undefined) {
    activeDurationMs = Math.max(0, input.explicitActiveDurationMs - scalarPausedMs);
  } else if (timelineActive.length >= 2) {
    activeDurationMs = Math.max(0, timelineActive[timelineActive.length - 1] - timelineActive[0]);
  }

  const relTimestamps =
    timelineActive.length > 0 ? timelineActive.map((t) => Math.max(0, t - timelineActive[0])) : [];

  const netWpm = computeWpmRate(creditedWordChars, activeDurationMs, minWpmDurationMs);
  const rawWpm = computeWpmRate(charKeystrokes, activeDurationMs, minWpmDurationMs);

  // Consistency: 100 * (1 - clamp(CV of per-second raw WPM, 0, 1)) over full seconds with >= 1 keystroke
  let consistency: number | null = null;
  const fullSeconds = Math.floor(activeDurationMs / 1000);
  if (fullSeconds >= 2 && relTimestamps.length > 0) {
    const bucketCounts = new Array<number>(fullSeconds).fill(0);
    const upperBound = fullSeconds * 1000;
    for (const relT of relTimestamps) {
      if (relT >= 0 && relT < upperBound) {
        bucketCounts[Math.floor(relT / 1000)]++;
      }
    }
    const activeWpms: number[] = [];
    for (const count of bucketCounts) {
      if (count >= 1) activeWpms.push(count * 12);
    }
    consistency = computeSeriesConsistency(activeWpms);
  }

  // Burst WPM: best rolling 5-second raw WPM
  let burstWpm: number | null = null;
  if (activeDurationMs >= BURST_WINDOW_MS && relTimestamps.length > 0) {
    let bestCount = 0;
    const maxGridStart = Math.floor((activeDurationMs - BURST_WINDOW_MS) / 1000) * 1000;
    let left = 0;
    let right = 0;
    for (let start = 0; start <= maxGridStart; start += 1000) {
      const end = start + BURST_WINDOW_MS;
      while (left < relTimestamps.length && relTimestamps[left] < start) left++;
      while (right < relTimestamps.length && relTimestamps[right] < end) right++;
      const count = right - left;
      if (count > bestCount) bestCount = count;
    }
    // Trailing 5,000 ms half-open window (activeDurationMs - 5000, activeDurationMs]
    const trailStart = activeDurationMs - BURST_WINDOW_MS;
    let trailCount = 0;
    for (let i = relTimestamps.length - 1; i >= 0; i--) {
      if (relTimestamps[i] <= trailStart) break;
      if (relTimestamps[i] <= activeDurationMs) trailCount++;
    }
    if (trailCount > bestCount) bestCount = trailCount;
    burstWpm = (bestCount * 12000) / BURST_WINDOW_MS;
  }

  // Arcade time-to-lock median (ms)
  let medianTimeToLockMs: number | null = null;
  if (input.arcadeTargets && input.arcadeTargets.length > 0) {
    const lockDelays: number[] = [];
    for (const target of input.arcadeTargets) {
      const firstHitT = firstCorrectByTarget.get(target.id);
      if (firstHitT !== undefined) {
        const spawnActive =
          pauses.length > 0 ? activeOffset(target.spawnedAt, [...pauses]) : target.spawnedAt;
        lockDelays.push(Math.max(0, firstHitT - spawnActive));
      }
    }
    medianTimeToLockMs = computeMedian(lockDelays);
  }

  // Per-code median inter-keystroke latency (ms)
  const codeLatencies = new Map<string, number[]>();
  for (let i = 1; i < relTimestamps.length; i++) {
    const code = charCodes[i];
    if (!code) continue;
    if (pausedGapIndices.has(i)) continue;
    if (pauses.length > 0 && crossesAnyPause(charRawTimestamps[i - 1], charRawTimestamps[i], pauses)) {
      continue;
    }
    const delta = relTimestamps[i] - relTimestamps[i - 1];
    if (delta >= 0) {
      let list = codeLatencies.get(code);
      if (!list) {
        list = [];
        codeLatencies.set(code, list);
      }
      list.push(delta);
    }
  }
  const perCodeMedianLatencyMs: Record<string, number> = {};
  for (const code of Array.from(codeLatencies.keys()).sort()) {
    const med = computeMedian(codeLatencies.get(code)!);
    if (med !== null) perCodeMedianLatencyMs[code] = med;
  }

  return {
    ...rates,
    keystrokeAccuracy,
    netWpm,
    rawWpm,
    consistency,
    burstWpm,
    activeDurationMs,
    charKeystrokes,
    correctCharKeystrokes,
    creditedWordChars,
    strayKeystrokes,
    strayRate,
    wordsCompleted,
    wordsMissed,
    peakCombo,
    medianTimeToLockMs,
    perCodeMedianLatencyMs,
  };
}

/**
 * Adapter converting portable `forge-v3` `SessionEvent[]` into `KeystrokeEvent[]` and
 * computing canonical Soukoreff & MacKenzie + WPM metrics.
 */
export function fromSessionEvents(
  config: SessionConfig,
  events: readonly SessionEvent[],
  elapsedMs: number,
  options: {
    targetText?: string;
    pauseIntervals?: readonly PauseInterval[];
    finiteFinal?: boolean;
    issuedTargetSegments?: readonly TargetSegment[];
  } = {},
): CanonicalMetricsResult {
  const policy = config.scoringPolicy ?? (config.mode === 'code' ? 'code' : 'prose');
  const initialTarget = normalizeTarget(config.initialTarget, policy);
  const segments = options.issuedTargetSegments;
  const fullTarget = options.targetText ?? initialTarget + (segments?.map((s) => s.text).join('') ?? '');
  const pauses = options.pauseIntervals ? [...options.pauseIntervals] : [];

  const state = emptyTranscript();
  let issuedTarget = segments ? initialTarget : fullTarget;
  let segmentIndex = 0;

  const keystrokeEvents: KeystrokeEvent[] = [];

  for (const event of events) {
    const active = activeOffset(event.offsetMs, pauses);
    if (active > elapsedMs || (config.durationMs !== undefined && active >= config.durationMs)) {
      continue;
    }
    while (segments && segmentIndex < segments.length && segmentPrecedesEvent(segments[segmentIndex], event)) {
      issuedTarget += segments[segmentIndex++].text;
    }
    const prevAttempts = state.attempts.length;
    const prevDeletions = state.deletionActions;
    const deleteRangeLen = event.type !== 'reject' && event.end > event.start ? event.end - event.start : 0;
    const insertStart = event.start;

    applyEvent(state, event, issuedTarget, config);

    if (state.deletionActions > prevDeletions) {
      keystrokeEvents.push({
        t: event.offsetMs,
        kind: 'backspace',
        deleteCount: deleteRangeLen,
        deleteStart: deleteRangeLen > 0 ? event.start : undefined,
        provenance: event.provenance,
      });
    }
    if (event.type === 'submit') {
      keystrokeEvents.push({
        t: event.offsetMs,
        kind: 'commit',
        provenance: event.provenance,
      });
      continue;
    }
    let cursorOffset = insertStart;
    for (let aIdx = prevAttempts; aIdx < state.attempts.length; aIdx++) {
      const attempt = state.attempts[aIdx];
      const buffered = event.type !== 'reject' && !(config.rejectIncorrect && !attempt.correct);
      keystrokeEvents.push({
        t: attempt.offsetMs,
        kind: 'char',
        char: attempt.typed,
        expected: policy === 'free' ? attempt.typed : (attempt.expected ?? null),
        provenance: attempt.provenance,
        insertAt: cursorOffset,
        buffered,
      });
      if (buffered) cursorOffset++;
    }
  }

  const finalText = state.units.join('');
  const finiteFinal = options.finiteFinal ?? false;
  let presentedText: string;
  if (policy === 'free') {
    presentedText = finalText;
  } else if (finiteFinal) {
    presentedText = fullTarget;
  } else {
    const aligned = alignTranscript(
      targetGraphemes(fullTarget),
      state.units,
      policy,
      false,
      state.submissions,
    );
    presentedText = targetGraphemes(fullTarget).slice(0, aligned.processed).join('');
  }

  return computeCanonicalMetrics({
    presentedText,
    transcribedText: finalText,
    events: keystrokeEvents,
    pauseIntervals: pauses,
    caseSensitive: true,
    strictQuotes: true,
    codeMode: policy === 'code',
    rejectIncorrect: config.rejectIncorrect ?? false,
    explicitActiveDurationMs: elapsedMs,
  });
}

/**
 * Adapter computing the full canonical metrics breakdown from a `forge-v3` `SessionResult`.
 */
export function fromSessionResult(result: SessionResult): CanonicalMetricsResult {
  const finiteFinal =
    result.status === 'finished' &&
    !['time', 'zen'].includes(result.configuration.mode) &&
    result.configuration.scoringPolicy !== 'free';

  return fromSessionEvents(result.configuration, result.events, result.elapsedMs, {
    targetText: result.targetText,
    pauseIntervals: result.pauseIntervals,
    finiteFinal,
    issuedTargetSegments: result.issuedTargetSegments,
  });
}
