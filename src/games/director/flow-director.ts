import { WORD_TIERS, type WordTier } from './word-tiers';
import type { Difficulty, Variant } from '../engine/types';

/**
 * §9 Adaptive Difficulty Director (`FlowDirector`).
 *
 * Computes unified `pressure = spawnRateMultiplier * speedMultiplier * wordTierFloat`
 * and evaluates player telemetry every `10_000 ms` against the target flow band:
 * - Rolling keystroke accuracy: `92% .. 97%`
 * - Median time-to-lock: `<= 1400 ms`
 * - Rolling hull loss: `< 1` hull loss per 2 waves
 *
 * Per-step pressure adjustments are strictly clamped to `0.90x .. 1.10x` (`±10%`).
 * Ranked mode locks to a deterministic fixed curve and never drops below starting pressure.
 * Endless mode removes any upper pressure ceiling and progressively unlocks enemy families & word tiers.
 */

export const DIRECTOR_STEP_MS = 10_000;
export const FLOW_ACCURACY_MIN = 92;
export const FLOW_ACCURACY_MAX = 97;
export const FLOW_MAX_MEDIAN_LOCK_MS = 1_400;
export const FLOW_FAST_MEDIAN_LOCK_MS = 350;
export const FLOW_MAX_HULL_LOSS_PER_TWO_WAVES = 1;
export const MIN_STEP_MULTIPLIER = 0.9;
export const MAX_STEP_MULTIPLIER = 1.1;
export const MIN_CASUAL_PRESSURE_FLOOR = 0.25;
export const DEFAULT_RANKED_STEP_GROWTH = 1.04;

export type DirectorMode = 'casual' | 'ranked' | 'practice';

export type InvaderEnemyFamily =
  | 'drifter'
  | 'weaver'
  | 'splitter'
  | 'shielded'
  | 'carrier'
  | 'boss';

export interface PressureDecomposition {
  readonly pressure: number;
  readonly spawnRateMultiplier: number;
  readonly speedMultiplier: number;
  readonly wordTierFloat: number;
  readonly wordTier: WordTier;
  readonly unlockedWordTiers: readonly WordTier[];
  readonly unlockedEnemyFamilies: readonly InvaderEnemyFamily[];
}

export interface DirectorWindowTelemetry {
  /**Elapsed simulation time (ms) at evaluation boundary. */
  elapsedMs: number;
  /** Rolling keystroke accuracy percentage `[0 .. 100]`. */
  rollingAccuracy: number;
  /** Median spawn-to-lock latency in ms across recent locks. */
  medianTimeToLockMs: number;
  /** Hull points lost per 2 waves over the rolling window. */
  hullLossPerTwoWaves: number;
  /** Number of character keystrokes observed in the rolling window. */
  sampleKeystrokes?: number;
}

export type DirectorDecision = 'raise' | 'lower' | 'hold' | 'ranked_curve';

export interface DirectorStepLog {
  readonly stepIndex: number;
  readonly elapsedMs: number;
  readonly mode: DirectorMode;
  readonly variant: Variant;
  readonly previousPressure: number;
  readonly nextPressure: number;
  readonly stepMultiplier: number;
  readonly spawnRateMultiplier: number;
  readonly speedMultiplier: number;
  readonly wordTierFloat: number;
  readonly wordTier: WordTier;
  readonly rollingAccuracy: number;
  readonly medianTimeToLockMs: number;
  readonly hullLossPerTwoWaves: number;
  readonly inFlowBand: boolean;
  readonly decision: DirectorDecision;
  readonly unlockedEnemyFamilies: readonly InvaderEnemyFamily[];
}

export interface FlowDirectorOptions {
  mode?: DirectorMode;
  variant?: Variant;
  difficulty?: Difficulty;
  startingPressure?: number;
  /** Optional cap for finite missions; ignored (`Infinity`) when `variant === 'endless'`. */
  missionMaxPressure?: number;
  /** Fixed per-10s multiplier for `ranked` mode (clamped to `[1.0, 1.10]`). */
  rankedStepGrowth?: number;
  /** Rolling window duration for keystrokes and lock latencies (default `10_000 ms`, fallback `20_000 ms`). */
  rollingWindowMs?: number;
}

const DIFFICULTY_STARTING_PRESSURE: Readonly<Record<Difficulty, number>> = {
  easy: 0.78,
  normal: 1.0,
  hard: 1.28,
};

const ENEMY_FAMILY_UNLOCK_THRESHOLDS: ReadonlyArray<{
  family: InvaderEnemyFamily;
  minPressure: number;
}> = [
  { family: 'drifter', minPressure: 0 },
  { family: 'weaver', minPressure: 1.12 },
  { family: 'splitter', minPressure: 1.38 },
  { family: 'shielded', minPressure: 1.68 },
  { family: 'carrier', minPressure: 2.05 },
  { family: 'boss', minPressure: 2.5 },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function unlockedEnemyFamiliesForPressure(pressure: number): readonly InvaderEnemyFamily[] {
  const families: InvaderEnemyFamily[] = [];
  for (const entry of ENEMY_FAMILY_UNLOCK_THRESHOLDS) {
    if (pressure >= entry.minPressure) families.push(entry.family);
  }
  return families.length > 0 ? families : ['drifter'];
}

export function unlockedWordTiersForFloat(wordTierFloat: number): readonly WordTier[] {
  const maxUnlocked = clamp(Math.ceil(wordTierFloat - 0.05), 1, 4) as WordTier;
  return WORD_TIERS.filter((tier) => tier <= maxUnlocked);
}

/**
 * Decomposes scalar `pressure` into `(spawnRateMultiplier, speedMultiplier, wordTierFloat)`
 * such that `spawnRateMultiplier * speedMultiplier * wordTierFloat === pressure`.
 */
export function decomposePressure(rawPressure: number): PressureDecomposition {
  const pressure = Math.max(MIN_CASUAL_PRESSURE_FLOOR, rawPressure);
  // Power-law split above 1.0 guarantees all three factors grow monotonically with pressure.
  const wordTierFloat =
    pressure <= 1
      ? 1.0
      : Math.min(4.0, Math.pow(pressure, 0.58));

  const remaining = pressure / wordTierFloat;
  const spawnRateMultiplier = Math.pow(remaining, 0.56);
  const speedMultiplier = remaining / spawnRateMultiplier;
  const wordTier = clamp(Math.round(wordTierFloat), 1, 4) as WordTier;

  return {
    pressure,
    spawnRateMultiplier,
    speedMultiplier,
    wordTierFloat,
    wordTier,
    unlockedWordTiers: unlockedWordTiersForFloat(wordTierFloat),
    unlockedEnemyFamilies: unlockedEnemyFamiliesForPressure(pressure),
  };
}

/**
 * Deterministic fixed pressure curve for `ranked` runs.
 * Guaranteed monotonic (`>= startingPressure`) and within `[1.0, 1.10]` per 10s step.
 */
export function computeRankedCurvePressure(
  startingPressure: number,
  stepIndex: number,
  stepGrowth = DEFAULT_RANKED_STEP_GROWTH,
): number {
  const safeStart = Math.max(MIN_CASUAL_PRESSURE_FLOOR, startingPressure);
  const safeStep = Math.max(0, Math.floor(stepIndex));
  const growth = clamp(stepGrowth, 1.0, MAX_STEP_MULTIPLIER);
  return Math.max(safeStart, safeStart * Math.pow(growth, safeStep));
}

export function isTelemetryInFlowBand(telemetry: Pick<
  DirectorWindowTelemetry,
  'rollingAccuracy' | 'medianTimeToLockMs' | 'hullLossPerTwoWaves'
>): boolean {
  return (
    telemetry.rollingAccuracy >= FLOW_ACCURACY_MIN &&
    telemetry.rollingAccuracy <= FLOW_ACCURACY_MAX &&
    telemetry.hullLossPerTwoWaves < FLOW_MAX_HULL_LOSS_PER_TWO_WAVES &&
    telemetry.medianTimeToLockMs <= FLOW_MAX_MEDIAN_LOCK_MS
  );
}

interface KeystrokeSample {
  t: number;
  correct: boolean;
}

interface LockSample {
  t: number;
  latencyMs: number;
}

interface HullLossSample {
  t: number;
  amount: number;
  wave: number;
}

export class FlowDirector {
  readonly mode: DirectorMode;
  readonly variant: Variant;
  readonly startingPressure: number;
  readonly maxPressure: number;
  readonly rankedStepGrowth: number;
  readonly rollingWindowMs: number;

  private currentPressure: number;
  private lastEvaluatedStep = 0;
  private currentWave = 1;
  private readonly keystrokes: KeystrokeSample[] = [];
  private readonly locks: LockSample[] = [];
  private readonly hullLosses: HullLossSample[] = [];
  private readonly stepLogs: DirectorStepLog[] = [];

  constructor(options: FlowDirectorOptions = {}) {
    this.mode = options.mode ?? 'casual';
    this.variant = options.variant ?? 'endless';
    const defaultStart = DIFFICULTY_STARTING_PRESSURE[options.difficulty ?? 'normal'];
    this.startingPressure = Math.max(
      MIN_CASUAL_PRESSURE_FLOOR,
      options.startingPressure ?? defaultStart,
    );
    this.currentPressure = this.startingPressure;
    this.maxPressure =
      this.variant === 'endless'
        ? Number.POSITIVE_INFINITY
        : Math.max(this.startingPressure, options.missionMaxPressure ?? 6.0);
    this.rankedStepGrowth = clamp(
      options.rankedStepGrowth ?? DEFAULT_RANKED_STEP_GROWTH,
      1.0,
      MAX_STEP_MULTIPLIER,
    );
    this.rollingWindowMs = Math.max(5_000, options.rollingWindowMs ?? 20_000);
  }

  get pressure(): number {
    return this.currentPressure;
  }

  get logs(): readonly DirectorStepLog[] {
    return this.stepLogs;
  }

  snapshot(): PressureDecomposition {
    return decomposePressure(this.currentPressure);
  }

  recordKeystroke(t: number, correct: boolean): void {
    if (!Number.isFinite(t) || t < 0) return;
    this.keystrokes.push({ t, correct });
    if (this.keystrokes.length > 4_000) {
      this.keystrokes.splice(0, this.keystrokes.length - 2_000);
    }
  }

  recordTargetLock(t: number, spawnedAt: number): void {
    if (!Number.isFinite(t) || !Number.isFinite(spawnedAt)) return;
    const latencyMs = Math.max(0, t - spawnedAt);
    this.locks.push({ t, latencyMs });
    if (this.locks.length > 1_000) {
      this.locks.splice(0, this.locks.length - 500);
    }
  }

  recordHullLoss(t: number, amount = 1, wave = this.currentWave): void {
    if (!Number.isFinite(t) || amount <= 0) return;
    this.hullLosses.push({ t, amount, wave });
  }

  recordWaveAdvance(wave: number): void {
    if (Number.isInteger(wave) && wave > this.currentWave) {
      this.currentWave = wave;
    }
  }

  /**
   * Computes rolling telemetry at `elapsedMs` from recorded gameplay samples.
   */
  computeRollingTelemetry(elapsedMs: number): DirectorWindowTelemetry {
    const primaryCutoff = elapsedMs - this.rollingWindowMs;
    const fallbackCutoff = elapsedMs - this.rollingWindowMs * 2;

    let recentKeys = this.keystrokes.filter((k) => k.t > primaryCutoff && k.t <= elapsedMs);
    if (recentKeys.length < 10) {
      recentKeys = this.keystrokes.filter((k) => k.t > fallbackCutoff && k.t <= elapsedMs);
    }
    const rollingAccuracy =
      recentKeys.length > 0
        ? (recentKeys.filter((k) => k.correct).length / recentKeys.length) * 100
        : 100;

    let recentLocks = this.locks.filter((l) => l.t > primaryCutoff && l.t <= elapsedMs);
    if (recentLocks.length < 2) {
      recentLocks = this.locks.filter((l) => l.t > fallbackCutoff && l.t <= elapsedMs);
    }
    const medianTimeToLockMs =
      recentLocks.length > 0 ? median(recentLocks.map((l) => l.latencyMs)) : 600;

    // Hull loss rate per 2 waves over the rolling 20s / 2-wave window.
    const hullWindowCutoff = elapsedMs - Math.max(20_000, this.rollingWindowMs * 2);
    const recentHullLost = this.hullLosses
      .filter((h) => h.t > hullWindowCutoff && h.t <= elapsedMs && h.wave >= this.currentWave - 1)
      .reduce((sum, h) => sum + h.amount, 0);

    return {
      elapsedMs,
      rollingAccuracy,
      medianTimeToLockMs,
      hullLossPerTwoWaves: recentHullLost,
      sampleKeystrokes: recentKeys.length,
    };
  }

  /**
   * Advances the director clock to `elapsedMs`, running one evaluation at every `10_000 ms` boundary.
   */
  advanceTo(elapsedMs: number): readonly DirectorStepLog[] {
    if (!Number.isFinite(elapsedMs) || elapsedMs < DIRECTOR_STEP_MS) return [];
    const targetStep = Math.floor(elapsedMs / DIRECTOR_STEP_MS);
    const emitted: DirectorStepLog[] = [];
    while (this.lastEvaluatedStep < targetStep) {
      const nextStep = this.lastEvaluatedStep + 1;
      const boundaryMs = nextStep * DIRECTOR_STEP_MS;
      const telemetry = this.computeRollingTelemetry(boundaryMs);
      emitted.push(this.evaluateWindow(telemetry, nextStep));
    }
    return emitted;
  }

  /**
   * Evaluates a single `10_000 ms` step from explicit or computed window telemetry.
   */
  evaluateWindow(
    telemetry: DirectorWindowTelemetry,
    explicitStepIndex?: number,
  ): DirectorStepLog {
    const stepIndex = explicitStepIndex ?? this.lastEvaluatedStep + 1;
    this.lastEvaluatedStep = Math.max(this.lastEvaluatedStep, stepIndex);

    const previousPressure = this.currentPressure;
    const inFlow = isTelemetryInFlowBand(telemetry);

    let nextPressure = previousPressure;
    let decision: DirectorDecision = 'hold';
    let stepMultiplier = 1.0;

    if (this.mode === 'ranked') {
      decision = 'ranked_curve';
      const targetRanked = computeRankedCurvePressure(
        this.startingPressure,
        stepIndex,
        this.rankedStepGrowth,
      );
      const rawRatio = targetRanked / previousPressure;
      stepMultiplier = clamp(rawRatio, 1.0, MAX_STEP_MULTIPLIER);
      nextPressure = Math.max(
        this.startingPressure,
        Math.min(this.maxPressure, previousPressure * stepMultiplier),
      );
      stepMultiplier = nextPressure / previousPressure;
    } else {
      const belowAccuracy = telemetry.rollingAccuracy < FLOW_ACCURACY_MIN;
      const hullOverLimit = telemetry.hullLossPerTwoWaves >= FLOW_MAX_HULL_LOSS_PER_TWO_WAVES;
      const lockTooSlow = telemetry.medianTimeToLockMs > FLOW_MAX_MEDIAN_LOCK_MS;
      const aboveAccuracy = telemetry.rollingAccuracy > FLOW_ACCURACY_MAX;

      if (belowAccuracy || hullOverLimit || lockTooSlow) {
        decision = 'lower';
        const accDeficit = Math.max(0, FLOW_ACCURACY_MIN - telemetry.rollingAccuracy);
        const lockExcess = Math.max(0, telemetry.medianTimeToLockMs - FLOW_MAX_MEDIAN_LOCK_MS) / 800;
        const hullPenalty = hullOverLimit ? 1.0 : 0;
        const severity = clamp(accDeficit / 5 + lockExcess * 0.5 + hullPenalty, 0.25, 1.0);
        const desired = 1.0 - 0.1 * severity;
        stepMultiplier = clamp(desired, MIN_STEP_MULTIPLIER, 1.0);
      } else if (aboveAccuracy) {
        decision = 'raise';
        const accSurplus = Math.max(0, telemetry.rollingAccuracy - FLOW_ACCURACY_MAX);
        const lockBonus =
          telemetry.medianTimeToLockMs > 0 && telemetry.medianTimeToLockMs < FLOW_FAST_MEDIAN_LOCK_MS
            ? (FLOW_FAST_MEDIAN_LOCK_MS - telemetry.medianTimeToLockMs) / FLOW_FAST_MEDIAN_LOCK_MS
            : 0;
        const headroom = clamp(accSurplus / 1.4 + lockBonus * 0.45, 0.4, 1.0);
        const desired = 1.0 + 0.1 * headroom;
        stepMultiplier = clamp(desired, 1.0, MAX_STEP_MULTIPLIER);
      } else {
        decision = 'hold';
        stepMultiplier = 1.0;
      }

      const unclampedNext = previousPressure * stepMultiplier;
      nextPressure = clamp(unclampedNext, MIN_CASUAL_PRESSURE_FLOOR, this.maxPressure);
      stepMultiplier = clamp(nextPressure / previousPressure, MIN_STEP_MULTIPLIER, MAX_STEP_MULTIPLIER);
      nextPressure = previousPressure * stepMultiplier;
    }

    this.currentPressure = nextPressure;
    const decomp = decomposePressure(nextPressure);

    const log: DirectorStepLog = {
      stepIndex,
      elapsedMs: telemetry.elapsedMs,
      mode: this.mode,
      variant: this.variant,
      previousPressure: round4(previousPressure),
      nextPressure: round4(decomp.pressure),
      stepMultiplier: round4(stepMultiplier),
      spawnRateMultiplier: round4(decomp.spawnRateMultiplier),
      speedMultiplier: round4(decomp.speedMultiplier),
      wordTierFloat: round4(decomp.wordTierFloat),
      wordTier: decomp.wordTier,
      rollingAccuracy: round4(telemetry.rollingAccuracy),
      medianTimeToLockMs: Math.round(telemetry.medianTimeToLockMs),
      hullLossPerTwoWaves: round4(telemetry.hullLossPerTwoWaves),
      inFlowBand: inFlow,
      decision,
      unlockedEnemyFamilies: decomp.unlockedEnemyFamilies,
    };

    this.stepLogs.push(log);
    return log;
  }
}

/**
 * Formats structured `DirectorStepLog[]` rows into a compact Gate 6 report table.
 */
export function formatDirectorStepLogs(label: string, logs: readonly DirectorStepLog[]): string {
  const header = `[FlowDirector: ${label}] step | t(s) | prev->next (mult) | spawn*speed*tier | acc% | lockMs | hull/2w | decision | inFlow | families`;
  const rows = logs.map((l) =>
    `  #${l.stepIndex} | ${(l.elapsedMs / 1000).toFixed(0)}s | ${l.previousPressure.toFixed(3)}->${l.nextPressure.toFixed(3)} (${l.stepMultiplier.toFixed(3)}x) | ${l.spawnRateMultiplier.toFixed(2)}*${l.speedMultiplier.toFixed(2)}*${l.wordTierFloat.toFixed(2)} | ${l.rollingAccuracy.toFixed(1)}% | ${l.medianTimeToLockMs}ms | ${l.hullLossPerTwoWaves.toFixed(1)} | ${l.decision} | ${l.inFlowBand ? 'YES' : 'NO'} | [${l.unlockedEnemyFamilies.join(',')}]`,
  );
  return [header, ...rows].join('\n');
}
