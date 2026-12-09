import type { KeyTiming, PauseInterval } from '../../lib/typing-core/types.ts';
import { fingerForCharacter, type Finger } from '../training/finger-map.ts';

/**
 * Keystroke dynamics from the physical key log (key-down and key-up instants).
 * It describes how the hands moved; it never changes WPM, accuracy or ranking.
 *
 * Definitions follow Dhakal et al., "Observations on Typing from 136 Million
 * Keystrokes" (CHI 2018):
 * - inter-key interval (IKI): time between consecutive key-downs, ignoring gaps
 *   above 5000 ms and gaps that span a pause;
 * - keypress duration (dwell): key-down to key-up;
 * - rollover: a key pressed while the previous key is still held.
 */
export const KEYSTROKE_DYNAMICS_VERSION = 'keystroke-dynamics-v1' as const;
export const MAX_IKI_MS = 5000;
/** Minimum intervals before fitting an ex-Gaussian (fewer give unstable tails). */
export const MIN_EX_GAUSSIAN_SAMPLES = 30;
/** Minimum transitions before a bigram's latency is reported. */
export const MIN_BIGRAM_SAMPLES = 3;

export interface Spread { n: number; median: number; p90: number; mean: number }
export interface ExGaussianFit {
  /** Mean of the Gaussian part (steady motor time), ms. */
  mu: number;
  /** Standard deviation of the Gaussian part, ms. */
  sigma: number;
  /** Mean of the exponential tail (hesitations), ms. */
  tau: number;
  n: number;
  method: 'moments';
}
export interface BigramLatency { pair: string; n: number; median: number; p90: number; transition: Transition | null }
export type Transition = 'same-finger' | 'same-hand' | 'alternate-hand';
export interface KeystrokeDynamics {
  version: typeof KEYSTROKE_DYNAMICS_VERSION;
  /** Printable presses analysed (modifiers, navigation and auto-repeat excluded). */
  presses: number;
  /** Share of analysed presses whose release was observed (0 to 1). */
  releaseCoverage: number | null;
  dwell: Spread | null;
  /** Key-up to next key-down. Negative values are overlaps. */
  flight: Spread | null;
  /** Share of transitions pressed before the previous key was released (0 to 1). */
  rollover: { ratio: number; overlaps: number; transitions: number } | null;
  iki: (Spread & { fit: ExGaussianFit | null }) | null;
  transitions: Partial<Record<Transition, Spread>>;
  /** Slowest first. */
  bigrams: BigramLatency[];
}

export interface DynamicsOptions {
  pauseIntervals?: readonly PauseInterval[];
  layout?: string;
  language?: string;
}

/** Linear-interpolated percentile (0 to 100) of finite values; null when empty. */
export function percentile(values: readonly number[], p: number): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const rank = (Math.min(100, Math.max(0, p)) / 100) * (sorted.length - 1);
  const low = Math.floor(rank), high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

export function spread(values: readonly number[]): Spread | null {
  const valid = values.filter(Number.isFinite);
  if (!valid.length) return null;
  return {
    n: valid.length,
    median: percentile(valid, 50)!,
    p90: percentile(valid, 90)!,
    mean: valid.reduce((sum, value) => sum + value, 0) / valid.length,
  };
}

/**
 * Method-of-moments ex-Gaussian fit. Splits response times into a Gaussian
 * part (mu, sigma) and an exponential tail (tau). Returns null below
 * MIN_EX_GAUSSIAN_SAMPLES, for degenerate data, and when the moments have no
 * valid ex-Gaussian solution (skew of 2 or more, or a non-positive mu). With no positive skew the
 * tail is zero and the fit is a plain Gaussian.
 */
export function fitExGaussian(values: readonly number[]): ExGaussianFit | null {
  const x = values.filter((value) => Number.isFinite(value) && value >= 0);
  const n = x.length;
  if (n < MIN_EX_GAUSSIAN_SAMPLES) return null;
  const mean = x.reduce((sum, value) => sum + value, 0) / n;
  let m2 = 0, m3 = 0;
  for (const value of x) { const d = value - mean; m2 += d * d; m3 += d * d * d; }
  const variance = m2 / (n - 1);
  if (!(variance > 0)) return null;
  const sd = Math.sqrt(variance);
  const skew = (m3 / n) / Math.pow(m2 / n, 1.5);
  // An ex-Gaussian's skew is below 2. Higher skew (a few long hesitations in an
  // otherwise steady run) has no valid moment solution: report no fit rather
  // than a physically impossible steady time.
  if (skew >= 2) return null;
  const tau = sd * Math.cbrt(Math.max(skew, 0) / 2);
  const sigma = Math.sqrt(Math.max(variance - tau * tau, 0));
  const mu = mean - tau;
  if (!(mu > 0)) return null;
  return { mu, sigma, tau, n, method: 'moments' };
}

/**
 * Robust consistency: 100 × (1 − clamp(1.4826 × MAD / median, 0, 1)).
 * A median-based spread, so one long pause cannot wreck the score.
 */
export function computeRobustConsistency(samples: readonly number[]): number | null {
  const valid = samples.filter((value) => Number.isFinite(value) && value >= 0);
  if (valid.length < 2) return null;
  const median = percentile(valid, 50)!;
  if (median <= 0) return 0;
  const mad = percentile(valid.map((value) => Math.abs(value - median)), 50)!;
  return 100 * (1 - Math.min(1, Math.max(0, (1.4826 * mad) / median)));
}

const handOf = (finger: Finger | null) => (finger === null || finger === 'thumb' ? null : finger.startsWith('left') ? 'left' : 'right');

export function classifyTransition(a: string, b: string, layout = 'qwerty', language = 'en'): Transition | null {
  const fa = fingerForCharacter(a, layout, language), fb = fingerForCharacter(b, layout, language);
  if (!fa || !fb || fa === 'thumb' || fb === 'thumb') return null;
  if (fa === fb) return 'same-finger';
  return handOf(fa) === handOf(fb) ? 'same-hand' : 'alternate-hand';
}

const printable = (timing: KeyTiming) => [...timing[1]].length === 1;

function spansPause(from: number, to: number, pauses: readonly PauseInterval[]): boolean {
  return pauses.some((pause) => pause.startMs < to && pause.endMs > from);
}

export function computeKeystrokeDynamics(timings: readonly KeyTiming[] | undefined, options: DynamicsOptions = {}): KeystrokeDynamics | null {
  if (!timings?.length) return null;
  const pauses = options.pauseIntervals ?? [];
  const presses = timings.filter(printable).slice().sort((a, b) => a[2] - b[2]);
  if (!presses.length) return null;

  const dwell: number[] = [];
  for (const press of presses) if (press[3] !== null && press[3] >= press[2]) dwell.push(press[3] - press[2]);

  const iki: number[] = [], flight: number[] = [];
  const transitionValues: Partial<Record<Transition, number[]>> = {};
  const pairs = new Map<string, { values: number[]; transition: Transition | null }>();
  let overlaps = 0, judged = 0;
  for (let index = 1; index < presses.length; index++) {
    const previous = presses[index - 1], current = presses[index];
    const interval = current[2] - previous[2];
    if (!(interval >= 0) || interval > MAX_IKI_MS || spansPause(previous[2], current[2], pauses)) continue;
    iki.push(interval);
    if (previous[3] !== null) {
      judged++;
      if (current[2] < previous[3]) overlaps++;
      flight.push(current[2] - previous[3]);
    }
    const a = previous[1].toLocaleLowerCase(options.language ?? 'en'), b = current[1].toLocaleLowerCase(options.language ?? 'en');
    const transition = classifyTransition(a, b, options.layout, options.language);
    if (transition) (transitionValues[transition] ??= []).push(interval);
    if (a.trim() && b.trim()) {
      const key = a + b;
      const entry = pairs.get(key) ?? { values: [], transition };
      entry.values.push(interval);
      pairs.set(key, entry);
    }
  }

  const ikiSpread = spread(iki);
  const transitions: Partial<Record<Transition, Spread>> = {};
  for (const [name, values] of Object.entries(transitionValues) as Array<[Transition, number[]]>) {
    const value = spread(values);
    if (value) transitions[name] = value;
  }
  const bigrams = [...pairs]
    .filter(([, entry]) => entry.values.length >= MIN_BIGRAM_SAMPLES)
    .map(([pair, entry]) => ({ pair, n: entry.values.length, median: percentile(entry.values, 50)!, p90: percentile(entry.values, 90)!, transition: entry.transition }))
    .sort((a, b) => b.median - a.median || b.n - a.n || a.pair.localeCompare(b.pair));

  return {
    version: KEYSTROKE_DYNAMICS_VERSION,
    presses: presses.length,
    releaseCoverage: presses.length ? presses.filter((press) => press[3] !== null).length / presses.length : null,
    dwell: spread(dwell),
    flight: spread(flight),
    rollover: judged ? { ratio: overlaps / judged, overlaps, transitions: judged } : null,
    iki: ikiSpread ? { ...ikiSpread, fit: fitExGaussian(iki) } : null,
    transitions,
    bigrams,
  };
}
