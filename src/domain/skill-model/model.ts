/**
 * Bayesian key and bigram skill model.
 *
 * Replaces the fixed rule "at least 20 attempts and accuracy below 92%" with a rule that
 * asks how *sure* we are: a skill is weak when we are at least 80% sure its true accuracy is
 * below 92%, or at least 80% sure its typical latency is 30% slower than the typist's own
 * typical latency. Few samples give wide posteriors, so a key is not flagged on luck, while
 * a key that fails badly is flagged after a handful of attempts instead of twenty.
 *
 * - Accuracy: Beta posterior. The prior is centred on the typist's own pooled accuracy with
 *   the strength of 4 attempts (empirical Bayes), so unseen keys look like "you, on average".
 * - Latency: log-normal. The posterior for a key's log-median is Normal with a known per-key
 *   log spread (0.35, typical for inter-key intervals), prior centred on the typist's median.
 *   The stored EWMA latency stands in for the sample mean, with at most 9 effective samples
 *   (an EWMA with alpha 0.2 summarises about (2 - 0.2) / 0.2 = 9 observations).
 * - Recency: evidence built from dated sessions is weighted by 0.5^(age / 7 days).
 * - Drill choice: rank skills by expected milliseconds saved per 100 characters of ordinary
 *   text if the skill reached 92% (or the typist's own higher norm) and typical pace, using English letter
 *   frequencies, then add a small exploration bonus for skills we know little about.
 */
import type { SkillContribution, SkillMap, SkillStatistic } from '../progression/types';
import { betaCdf, normalCdf } from './math';

export const WEAKNESS_TARGET_ACCURACY = 0.92;
export const WEAKNESS_CERTAINTY = 0.8;
/** Below this much (decayed) evidence a skill is never called weak, whatever the prior says. */
export const MIN_EFFECTIVE_ATTEMPTS = 5;
export const PRIOR_STRENGTH = 4;
export const DECAY_HALF_LIFE_DAYS = 7;
export const LOG_LATENCY_SD = 0.35;
export const LATENCY_PRIOR_STRENGTH = 3;
export const MAX_LATENCY_EFFECTIVE_SAMPLES = 9;
export const SLOW_FACTOR = 1.3;
/** A mistake costs a Backspace, a retype and a recognition pause: about three typical keystrokes. */
export const ERROR_COST_KEYSTROKES = 3;
const DAY_MS = 86_400_000;
/** Reference keystroke time when nothing is timed yet (~50 WPM), so gains still rank by frequency. */
export const DEFAULT_TYPICAL_LATENCY_MS = 240;

/**
 * Relative frequency (% of letters) in English text, from Peter Norvig's count of the Google
 * Books corpus ("English Letter Frequency Counts: Mayzner Revisited", 2013).
 */
export const ENGLISH_LETTER_FREQUENCY: Readonly<Record<string, number>> = Object.freeze({
  e: 12.49, t: 9.28, a: 8.04, o: 7.64, i: 7.57, n: 7.23, s: 6.51, r: 6.28, h: 5.05, l: 4.07,
  d: 3.82, c: 3.34, u: 2.73, m: 2.51, f: 2.4, p: 2.14, g: 1.87, w: 1.68, y: 1.66, b: 1.48,
  v: 1.05, k: 0.54, x: 0.23, j: 0.16, q: 0.12, z: 0.09,
});
const DEFAULT_FREQUENCY = 100 / 26;

export interface SkillEvidence {
  /** Attempts, possibly recency-weighted (so not always an integer). */
  n: number;
  correct: number;
  /** Typical latency of correct presses in ms (EWMA or mean), or null when untimed. */
  latencyMs: number | null;
  /** Timed samples behind `latencyMs` (possibly weighted). Defaults to `correct`. */
  timingN?: number;
}

export interface ModelContext {
  priorAccuracy: number;
  /** Typist's typical latency (ms), the reference for "slow"; null when nothing is timed. */
  typicalLatencyMs: number | null;
}

export interface SkillPosterior {
  key: string;
  kind: 'key' | 'bigram';
  n: number;
  alpha: number;
  beta: number;
  meanAccuracy: number;
  /** P(true accuracy < 92%). */
  pBelowTarget: number;
  latency: { medianMs: number; sdLog: number; pSlow: number } | null;
  weak: boolean;
  reason: 'accuracy' | 'speed' | null;
  /** Expected ms saved per 100 characters of ordinary text if this skill reached your norm. */
  expectedGainMs: number;
}

export interface SkillModel {
  context: ModelContext;
  skills: SkillPosterior[];
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function validEvidence(evidence: SkillEvidence): boolean {
  return Number.isFinite(evidence.n) && Number.isFinite(evidence.correct) && evidence.n > 0 && evidence.correct >= 0 && evidence.correct <= evidence.n + 1e-9;
}

/**
 * Weighted median with real-valued weights: the value where cumulative weight first
 * reaches half the total, averaging the two neighbours on an exact tie (so equal
 * weights reproduce the ordinary median). Decayed, fractional attempt counts keep
 * their true influence instead of being rounded to whole copies.
 */
export function weightedMedian(items: ReadonlyArray<{ value: number; weight: number }>): number | null {
  const usable = items.filter((item) => Number.isFinite(item.value) && Number.isFinite(item.weight) && item.weight > 0);
  if (!usable.length) return null;
  const sorted = [...usable].sort((a, b) => a.value - b.value);
  const half = sorted.reduce((sum, item) => sum + item.weight, 0) / 2;
  let cumulative = 0;
  for (let i = 0; i < sorted.length; i++) {
    cumulative += sorted[i].weight;
    const gap = cumulative - half;
    if (Math.abs(gap) <= 1e-9 * half && i + 1 < sorted.length) return (sorted[i].value + sorted[i + 1].value) / 2;
    if (gap > 0 || Math.abs(gap) <= 1e-9 * half) return sorted[i].value;
  }
  return sorted[sorted.length - 1].value;
}

/** Empirical-Bayes context: pooled accuracy and the attempt-weighted median of key latencies. */
export function modelContext(evidence: Readonly<Record<string, SkillEvidence>>): ModelContext {
  let n = 0;
  let correct = 0;
  const latencies: { value: number; weight: number }[] = [];
  for (const item of Object.values(evidence)) {
    if (!validEvidence(item)) continue;
    n += item.n;
    correct += item.correct;
    if (item.latencyMs !== null && item.latencyMs > 0 && Number.isFinite(item.latencyMs)) {
      // Weight by attempts (decayed counts stay fractional) so frequent keys count more toward
      // "typical"; the cap stops one heavily drilled key from defining the whole norm.
      latencies.push({ value: item.latencyMs, weight: Math.min(item.n, 50) });
    }
  }
  return {
    priorAccuracy: n > 0 ? clamp((correct + 1) / (n + 2), 0.5, 0.995) : 0.95,
    typicalLatencyMs: weightedMedian(latencies),
  };
}

export function letterFrequency(skill: string, language = 'en'): number {
  if (language !== 'en') return DEFAULT_FREQUENCY;
  const chars = [...skill.toLocaleLowerCase('en')];
  if (chars.length === 1) return ENGLISH_LETTER_FREQUENCY[chars[0]] ?? DEFAULT_FREQUENCY * 0.25;
  // Bigram: independence approximation, rescaled so an average bigram weighs like an average letter.
  const product = chars.reduce((value, char) => value * ((ENGLISH_LETTER_FREQUENCY[char] ?? DEFAULT_FREQUENCY * 0.25) / 100), 1);
  return product * 100 * 26;
}

export function skillPosterior(key: string, evidence: SkillEvidence, context: ModelContext, language = 'en'): SkillPosterior {
  const kind = [...key].length > 1 ? 'bigram' : 'key';
  const n = Math.max(0, evidence.n);
  const correct = clamp(evidence.correct, 0, n);
  const alpha = PRIOR_STRENGTH * context.priorAccuracy + correct;
  const beta = PRIOR_STRENGTH * (1 - context.priorAccuracy) + (n - correct);
  const meanAccuracy = alpha / (alpha + beta);
  const pBelowTarget = betaCdf(WEAKNESS_TARGET_ACCURACY, alpha, beta);

  let latency: SkillPosterior['latency'] = null;
  const typical = context.typicalLatencyMs;
  if (typical !== null && typical > 0 && evidence.latencyMs !== null && evidence.latencyMs > 0 && Number.isFinite(evidence.latencyMs)) {
    const priorMean = Math.log(typical);
    const samples = clamp(evidence.timingN ?? correct, 0, MAX_LATENCY_EFFECTIVE_SAMPLES);
    const precision = LATENCY_PRIOR_STRENGTH + samples;
    const mean = (LATENCY_PRIOR_STRENGTH * priorMean + samples * Math.log(evidence.latencyMs)) / precision;
    const sdLog = LOG_LATENCY_SD / Math.sqrt(precision);
    const pSlow = 1 - normalCdf((priorMean + Math.log(SLOW_FACTOR) - mean) / sdLog);
    latency = { medianMs: Math.exp(mean), sdLog, pSlow };
  }

  const enough = n >= MIN_EFFECTIVE_ATTEMPTS;
  const accuracyWeak = enough && pBelowTarget >= WEAKNESS_CERTAINTY;
  const speedWeak = enough && latency !== null && latency.pSlow >= WEAKNESS_CERTAINTY;

  const reference = typical ?? DEFAULT_TYPICAL_LATENCY_MS;
  const errorCostMs = ERROR_COST_KEYSTROKES * reference;
  // Aim for the higher of the 92% target and the typist's own norm, so one very weak key
  // dragging the pooled norm down does not hide the cost of the others.
  const errorGap = Math.max(0, Math.max(context.priorAccuracy, WEAKNESS_TARGET_ACCURACY) - meanAccuracy);
  const paceGap = latency ? Math.max(0, latency.medianMs - reference) : 0;
  const expectedGainMs = letterFrequency(key, language) * (errorGap * errorCostMs + paceGap);

  return {
    key,
    kind,
    n,
    alpha,
    beta,
    meanAccuracy,
    pBelowTarget,
    latency,
    weak: accuracyWeak || speedWeak,
    reason: accuracyWeak ? 'accuracy' : speedWeak ? 'speed' : null,
    expectedGainMs,
  };
}

/** Build posteriors for every skill. `context` defaults to the pooled single-key evidence. */
export function buildSkillModel(
  keys: Readonly<Record<string, SkillEvidence>>,
  bigrams: Readonly<Record<string, SkillEvidence>> = {},
  options: { language?: string; context?: ModelContext } = {},
): SkillModel {
  const context = options.context ?? modelContext(keys);
  const skills: SkillPosterior[] = [];
  for (const [key, evidence] of [...Object.entries(keys), ...Object.entries(bigrams)]) {
    if (!validEvidence(evidence)) continue;
    skills.push(skillPosterior(key, evidence, context, options.language));
  }
  return { context, skills };
}

/** Weak skills, most certain first, then by expected gain. */
export function weakSkills(model: SkillModel, limit = Infinity): SkillPosterior[] {
  return model.skills
    .filter((skill) => skill.weak)
    .sort(
      (a, b) =>
        Math.max(b.pBelowTarget, b.latency?.pSlow ?? 0) - Math.max(a.pBelowTarget, a.latency?.pSlow ?? 0) ||
        b.expectedGainMs - a.expectedGainMs ||
        a.key.localeCompare(b.key),
    )
    .slice(0, Math.max(0, limit));
}

export interface DrillTarget {
  key: string;
  kind: 'key' | 'bigram';
  score: number;
  expectedGainMs: number;
  reason: 'accuracy' | 'speed' | 'explore';
}

/**
 * Pick what to drill: highest expected gain, with a small bonus for uncertainty so the
 * planner gathers evidence on rarely-seen skills instead of drilling one key forever.
 * Only skills with real evidence are eligible; a weak bigram is preferred over its letters
 * when it would cover them, because practising the pair practises both keys in context.
 */
export function selectDrillTargets(model: SkillModel, options: { limit?: number; explore?: number } = {}): DrillTarget[] {
  const raw = options.limit ?? 5;
  const limit = Number.isNaN(raw) ? 0 : Math.max(0, Math.min(5, Math.floor(raw)));
  const explore = options.explore ?? 0.15;
  const scored = model.skills
    .filter((skill) => skill.n >= 1)
    .map((skill) => {
      const sd = Math.sqrt((skill.alpha * skill.beta) / ((skill.alpha + skill.beta) ** 2 * (skill.alpha + skill.beta + 1)));
      const reference = model.context.typicalLatencyMs ?? DEFAULT_TYPICAL_LATENCY_MS;
      const bonus = explore * letterFrequency(skill.key) * sd * ERROR_COST_KEYSTROKES * reference;
      return {
        key: skill.key,
        kind: skill.kind,
        score: skill.expectedGainMs + bonus,
        expectedGainMs: skill.expectedGainMs,
        reason: skill.reason ?? (skill.expectedGainMs > bonus ? (skill.latency && skill.latency.medianMs > reference ? 'speed' : 'accuracy') : 'explore'),
      } satisfies DrillTarget;
    })
    .filter((target) => target.score > 0)
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const chosen: DrillTarget[] = [];
  for (const target of scored) {
    if (chosen.length >= limit) break;
    if (target.kind === 'key' && chosen.some((pick) => pick.kind === 'bigram' && pick.key.includes(target.key))) continue;
    chosen.push(target);
  }
  return chosen;
}

/** Adapt an aggregate skill-map entry (no dates) to model evidence. */
export function evidenceFromStatistic(statistic: SkillStatistic): SkillEvidence {
  // Older profiles do not record how many timed presses stand behind `speedMs`; trust
  // them as a single sample rather than assuming every correct press was timed.
  const timingN = statistic.speedMs === null ? 0 : Math.max(0, statistic.timingN ?? 1);
  return { n: statistic.n, correct: statistic.correct, latencyMs: statistic.speedMs, timingN };
}

export function evidenceFromSkillMap(skills: SkillMap): { keys: Record<string, SkillEvidence>; bigrams: Record<string, SkillEvidence> } {
  const keys: Record<string, SkillEvidence> = {};
  const bigrams: Record<string, SkillEvidence> = {};
  for (const [key, value] of Object.entries(skills.keys)) keys[key] = evidenceFromStatistic(value);
  for (const [key, value] of Object.entries(skills.bigrams)) bigrams[key] = evidenceFromStatistic(value);
  return { keys, bigrams };
}

/**
 * Recency-weighted evidence from dated session contributions (e.g. progression receipts).
 * Each session counts with weight 0.5^(age / 7 days); latency is the weight-averaged EWMA.
 */
export function decayedEvidence(
  sessions: ReadonlyArray<{ at: number; skills: readonly SkillContribution[] }>,
  group: 'keys' | 'bigrams',
  now: number,
  halfLifeDays = DECAY_HALF_LIFE_DAYS,
): Record<string, SkillEvidence> {
  const totals = new Map<string, { n: number; correct: number; timingN: number; latencyWeighted: number }>();
  for (const session of sessions) {
    if (!Number.isFinite(session.at)) continue;
    const ageDays = Math.max(0, (now - session.at) / DAY_MS);
    const weight = 0.5 ** (ageDays / halfLifeDays);
    for (const contribution of session.skills) {
      if (contribution.group !== group || !(contribution.n > 0)) continue;
      const total = totals.get(contribution.key) ?? { n: 0, correct: 0, timingN: 0, latencyWeighted: 0 };
      total.n += weight * contribution.n;
      total.correct += weight * Math.min(contribution.correct, contribution.n);
      if (contribution.timingN > 0 && contribution.ewma !== null && contribution.ewma > 0) {
        total.timingN += weight * contribution.timingN;
        total.latencyWeighted += weight * contribution.timingN * contribution.ewma;
      }
      totals.set(contribution.key, total);
    }
  }
  const out: Record<string, SkillEvidence> = {};
  for (const [key, total] of totals) {
    out[key] = {
      n: total.n,
      correct: total.correct,
      latencyMs: total.timingN > 0 ? total.latencyWeighted / total.timingN : null,
      timingN: total.timingN,
    };
  }
  return out;
}

/**
 * The "problem keys" list used across the app: skills we are at least 80% sure are weak,
 * ordered by expected time saved, with a weak bigram standing in for its own letters.
 */
export function weakFocus(model: SkillModel, options: { limit?: number; accept?: (key: string) => boolean } = {}): string[] {
  const raw = options.limit ?? 5;
  const limit = Number.isNaN(raw) ? 0 : Math.max(0, Math.floor(raw));
  const accept = options.accept ?? (() => true);
  const ranked = model.skills
    .filter((skill) => skill.weak && accept(skill.key))
    .sort(
      (a, b) =>
        b.expectedGainMs - a.expectedGainMs ||
        Math.max(b.pBelowTarget, b.latency?.pSlow ?? 0) - Math.max(a.pBelowTarget, a.latency?.pSlow ?? 0) ||
        a.key.localeCompare(b.key),
    );
  const chosen: SkillPosterior[] = [];
  for (const skill of ranked) {
    if (chosen.length >= limit) break;
    if (skill.kind === 'key' && chosen.some((pick) => pick.kind === 'bigram' && pick.key.includes(skill.key))) continue;
    chosen.push(skill);
  }
  return chosen.map((skill) => skill.key);
}

/** Weak single keys from an aggregate skill map, most useful first (for practice suggestions). */
export function practiceFocusKeys(skills: SkillMap, limit = 5): string[] {
  return weakFocus(buildSkillModel(evidenceFromSkillMap(skills).keys), { limit });
}

/**
 * Weak single keys from dated receipts, with each session's weight halving every 7 days.
 * `scope` keeps language/layout/method/domain evidence separate; receipts with no scope are
 * the default English QWERTY keyboard prose scope.
 */
export function recentFocusKeys(
  receipts: ReadonlyArray<{ at: number; skills: readonly SkillContribution[]; skillScope?: string }>,
  now: number,
  options: { scope?: string | null; limit?: number } = {},
): string[] {
  const scope = options.scope ?? null;
  const inScope = scope === null ? receipts : receipts.filter((receipt) => (receipt.skillScope ?? 'en|qwerty|keyboard|prose') === scope);
  const language = scope?.split('|')[0] ?? 'en';
  return weakFocus(buildSkillModel(decayedEvidence(inScope, 'keys', now), {}, { language }), { limit: options.limit ?? 5 });
}
