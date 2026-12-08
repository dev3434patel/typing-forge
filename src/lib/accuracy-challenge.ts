import type { InputIntent } from "@/games/input/intents";
import { graphemes } from "@/lib/content-packs";

/** A small local practice goal. Typing metrics and race progress remain independent. */
export const ACCURACY_CHALLENGE_GOAL = 25;

export interface AccuracyChallengeState {
  sessionId: string;
  lastSequence: number;
  current: number;
  best: number;
  completed: boolean;
}

export type AccuracyChallengeProgress = AccuracyChallengeState;

export interface AccuracyChallengeAttempt {
  correct: boolean;
  eventSequence: number;
}

export interface AccuracyChallengeErrorRecord {
  index: number;
  typed: string;
  expected: string;
  prevExpected: string | null;
}

export interface AccuracyChallengeObservation {
  index: number;
  typed: string;
  expected: string;
  prevExpected?: string | null;
}

export interface AccuracyChallengeKeyStat {
  key: string;
  attempts: number;
  errors: number;
  errorRate: number;
}

export interface AccuracyChallengeBigramStat {
  bigram: string;
  attempts: number;
  errors: number;
  errorRate: number;
}

export interface AccuracyChallengeSummaryOptions {
  targetText?: string;
  language?: string;
  layout?: string;
  sortBy?: "errors" | "errorRate";
}

export interface AccuracyChallengeSummary {
  untimed: true;
  totalAttempts: number;
  correctAttempts: number;
  totalErrors: number;
  accuracy: number | null;
  errors: readonly AccuracyChallengeErrorRecord[];
  perKey: readonly AccuracyChallengeKeyStat[];
  perBigram: readonly AccuracyChallengeBigramStat[];
  focusKeys: readonly string[];
  learnHref: string | null;
  heatmap: Readonly<
    Record<string, { attempts: number; errors: number; errorRate: number }>
  >;
}

export function createAccuracyChallenge(
  sessionId: string,
): AccuracyChallengeState {
  return { sessionId, lastSequence: -1, current: 0, best: 0, completed: false };
}

/** Consume only the newest canonical edit's grapheme attempts, once.
 * Empty batches (deletions/submissions) preserve the chain. A corrected error
 * remains an error in the attempt stream; deleting it cannot restore a chain.
 */
export function advanceAccuracyChallenge(
  previous: AccuracyChallengeState,
  sessionId: string,
  sequence: number | null | undefined,
  attempts: readonly AccuracyChallengeAttempt[],
): AccuracyChallengeState {
  const state =
    previous.sessionId === sessionId
      ? previous
      : createAccuracyChallenge(sessionId);
  if (
    !Number.isSafeInteger(sequence) ||
    sequence === null ||
    sequence === undefined ||
    sequence < 0 ||
    sequence <= state.lastSequence
  )
    return state;

  let { current, best, completed } = state;
  for (const attempt of attempts) {
    // A stale last-input batch cannot be attributed to a newer empty edit.
    if (attempt.eventSequence !== sequence) continue;
    current = attempt.correct
      ? Math.min(ACCURACY_CHALLENGE_GOAL, current + 1)
      : 0;
    best = Math.max(best, current);
    completed ||= current === ACCURACY_CHALLENGE_GOAL;
  }
  return { sessionId, lastSequence: sequence, current, best, completed };
}

/**
 * Unified Phase 1 intent adapter (§4.1) so Accuracy Challenge can also advance
 * directly from normalized InputIntents with known expected character context.
 */
export function advanceAccuracyChallengeFromIntent(
  previous: AccuracyChallengeState,
  sessionId: string,
  sequence: number,
  intent: InputIntent,
  expectedChar: string | null,
): AccuracyChallengeState {
  if (intent.kind !== "char" || expectedChar === null) return previous;
  return advanceAccuracyChallenge(previous, sessionId, sequence, [
    { correct: intent.char === expectedChar, eventSequence: sequence },
  ]);
}

export function buildAccuracyChallengeLearnLink(
  focusKeys: readonly string[],
  options: { language?: string; layout?: string } = {},
): string | null {
  if (focusKeys.length === 0) return null;
  const focusParam = focusKeys.map((key) => encodeURIComponent(key)).join(",");
  const plainKeys = focusKeys.filter((key) => key.trim().length > 0).join("");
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

function compareErrorStats<
  T extends { attempts: number; errors: number; errorRate: number },
>(
  a: T,
  b: T,
  labelA: string,
  labelB: string,
  sortBy: "errors" | "errorRate",
): number {
  const aHasError = a.errors > 0 ? 1 : 0;
  const bHasError = b.errors > 0 ? 1 : 0;
  if (bHasError !== aHasError) return bHasError - aHasError;
  if (sortBy === "errorRate") {
    return (
      b.errorRate - a.errorRate ||
      b.errors - a.errors ||
      b.attempts - a.attempts ||
      labelA.localeCompare(labelB)
    );
  }
  return (
    b.errors - a.errors ||
    b.errorRate - a.errorRate ||
    b.attempts - a.attempts ||
    labelA.localeCompare(labelB)
  );
}

/**
 * §8.10 Untimed Accuracy Challenge session analysis:
 * records every mistake with `{ index, typed, expected, prevExpected }`,
 * computes sorted per-key and per-bigram error tables, and builds a targeted
 * `/learn?focusKeys=...` deep-link when errors occur.
 */
export function buildAccuracyChallengeSummary(
  observations: readonly AccuracyChallengeObservation[],
  options: AccuracyChallengeSummaryOptions = {},
): AccuracyChallengeSummary {
  const locale = options.language || "en";
  const sortBy = options.sortBy ?? "errors";
  const targetUnits = options.targetText
    ? graphemes(options.targetText, locale)
    : null;

  const errors: AccuracyChallengeErrorRecord[] = [];
  const keyBuckets = new Map<string, { attempts: number; errors: number }>();
  const bigramBuckets = new Map<string, { attempts: number; errors: number }>();
  let correctAttempts = 0;

  for (let i = 0; i < observations.length; i++) {
    const obs = observations[i];
    const expectedNorm = obs.expected.normalize("NFC");
    const typedNorm = obs.typed.normalize("NFC");
    const prevObs = i > 0 ? observations[i - 1] : null;
    const resolvedPrev =
      obs.prevExpected !== undefined
        ? obs.prevExpected
        : obs.index > 0 && targetUnits && obs.index - 1 < targetUnits.length
          ? targetUnits[obs.index - 1]
          : prevObs && prevObs.index === obs.index - 1
            ? prevObs.expected
            : null;
    const prevNorm = resolvedPrev !== null ? resolvedPrev.normalize("NFC") : null;
    const isCorrect = typedNorm === expectedNorm;

    if (isCorrect) {
      correctAttempts++;
    } else {
      errors.push({
        index: obs.index,
        typed: typedNorm,
        expected: expectedNorm,
        prevExpected: prevNorm,
      });
    }

    const keyId = expectedNorm.toLocaleLowerCase(locale);
    const keyBucket = keyBuckets.get(keyId) ?? { attempts: 0, errors: 0 };
    keyBucket.attempts++;
    if (!isCorrect) keyBucket.errors++;
    keyBuckets.set(keyId, keyBucket);

    if (prevNorm !== null && prevNorm.length > 0) {
      const bigramId = `${prevNorm}${expectedNorm}`.toLocaleLowerCase(locale);
      const bigramBucket = bigramBuckets.get(bigramId) ?? {
        attempts: 0,
        errors: 0,
      };
      bigramBucket.attempts++;
      if (!isCorrect) bigramBucket.errors++;
      bigramBuckets.set(bigramId, bigramBucket);
    }
  }

  const perKey: AccuracyChallengeKeyStat[] = [...keyBuckets.entries()]
    .map(([key, bucket]) => ({
      key,
      attempts: bucket.attempts,
      errors: bucket.errors,
      errorRate: bucket.attempts > 0 ? bucket.errors / bucket.attempts : 0,
    }))
    .sort((a, b) => compareErrorStats(a, b, a.key, b.key, sortBy));

  const perBigram: AccuracyChallengeBigramStat[] = [...bigramBuckets.entries()]
    .map(([bigram, bucket]) => ({
      bigram,
      attempts: bucket.attempts,
      errors: bucket.errors,
      errorRate: bucket.attempts > 0 ? bucket.errors / bucket.attempts : 0,
    }))
    .sort((a, b) => compareErrorStats(a, b, a.bigram, b.bigram, sortBy));

  const erroredKeys = perKey.filter((entry) => entry.errors > 0);
  const printableErroredKeys = erroredKeys.filter(
    (entry) => entry.key.trim().length > 0,
  );
  const focusKeys = (
    printableErroredKeys.length > 0 ? printableErroredKeys : erroredKeys
  )
    .slice(0, 5)
    .map((entry) => entry.key);

  const learnHref =
    errors.length > 0
      ? buildAccuracyChallengeLearnLink(focusKeys, {
          language: options.language,
          layout: options.layout,
        })
      : null;

  const heatmap: Record<
    string,
    { attempts: number; errors: number; errorRate: number }
  > = {};
  for (const item of perKey) {
    heatmap[item.key] = {
      attempts: item.attempts,
      errors: item.errors,
      errorRate: item.errorRate,
    };
  }

  const totalAttempts = observations.length;
  const totalErrors = errors.length;
  const accuracy =
    totalAttempts > 0 ? (correctAttempts / totalAttempts) * 100 : null;

  return {
    untimed: true,
    totalAttempts,
    correctAttempts,
    totalErrors,
    accuracy,
    errors,
    perKey,
    perBigram,
    focusKeys,
    learnHref,
    heatmap,
  };
}

export class AccuracyChallengeAnalyzer {
  private options: AccuracyChallengeSummaryOptions;
  private targetUnits: readonly string[] | null;
  private observations: AccuracyChallengeObservation[] = [];
  private recordedErrors: AccuracyChallengeErrorRecord[] = [];
  private lastSequence = -1;

  constructor(options: AccuracyChallengeSummaryOptions = {}) {
    this.options = { ...options };
    this.targetUnits = options.targetText
      ? graphemes(options.targetText, options.language || "en")
      : null;
  }

  record(input: {
    index?: number;
    typed: string;
    expected: string;
    prevExpected?: string | null;
  }): AccuracyChallengeErrorRecord | null {
    const index = input.index ?? this.observations.length;
    const prevObs = this.observations.at(-1);
    const prevExpected =
      input.prevExpected !== undefined
        ? input.prevExpected
        : index > 0 && this.targetUnits && index - 1 < this.targetUnits.length
          ? this.targetUnits[index - 1]
          : prevObs && prevObs.index === index - 1
            ? prevObs.expected
            : null;
    const expected = input.expected.normalize("NFC");
    const typed = input.typed.normalize("NFC");
    const normalizedPrev =
      prevExpected !== null ? prevExpected.normalize("NFC") : null;

    this.observations.push({
      index,
      typed,
      expected,
      prevExpected: normalizedPrev,
    });

    if (typed !== expected) {
      const err: AccuracyChallengeErrorRecord = {
        index,
        typed,
        expected,
        prevExpected: normalizedPrev,
      };
      this.recordedErrors.push(err);
      return err;
    }
    return null;
  }

  recordIntent(
    intent: InputIntent,
    index: number,
    expected: string | null,
    prevExpected?: string | null,
  ): AccuracyChallengeErrorRecord | null {
    if (intent.kind !== "char" || expected === null) return null;
    return this.record({ index, typed: intent.char, expected, prevExpected });
  }

  recordSessionAttempts(
    sequence: number | null | undefined,
    attempts: readonly {
      typed: string;
      expected?: string;
      position?: number;
      index?: number;
      correct: boolean;
      eventSequence: number;
    }[],
  ): readonly AccuracyChallengeErrorRecord[] {
    if (
      !Number.isSafeInteger(sequence) ||
      sequence === null ||
      sequence === undefined ||
      sequence < 0 ||
      sequence <= this.lastSequence
    ) {
      return [];
    }
    this.lastSequence = sequence;
    const added: AccuracyChallengeErrorRecord[] = [];
    for (const attempt of attempts) {
      if (attempt.eventSequence !== sequence || attempt.expected === undefined) {
        continue;
      }
      const idx = attempt.index ?? attempt.position ?? this.observations.length;
      const err = this.record({
        index: idx,
        typed: attempt.typed,
        expected: attempt.expected,
      });
      if (err) added.push(err);
    }
    return added;
  }

  getObservations(): readonly AccuracyChallengeObservation[] {
    return this.observations;
  }

  getErrors(): readonly AccuracyChallengeErrorRecord[] {
    return this.recordedErrors;
  }

  summary(
    overrideOptions: Partial<AccuracyChallengeSummaryOptions> = {},
  ): AccuracyChallengeSummary {
    return buildAccuracyChallengeSummary(this.observations, {
      ...this.options,
      ...overrideOptions,
    });
  }

  reset(targetText?: string): void {
    this.observations = [];
    this.recordedErrors = [];
    this.lastSequence = -1;
    if (targetText !== undefined) {
      this.options = { ...this.options, targetText };
      this.targetUnits = graphemes(targetText, this.options.language || "en");
    }
  }
}
