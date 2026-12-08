import { COSMETICS } from '@/domain/progression/catalog';
import { seasonTrack } from '@/domain/progression/season';
import type { Profile } from '@/domain/progression/types';
import { apiRequest, isBackendConfigured, type ApiRequestOptions } from '@/services/php-api';
import { readPracticeStyle } from '@/services/practice-style';
import { readSeasonBanner } from '@/services/season-customization';
import { SeededRandom, hashSeed } from '../engine/random';
import type { Difficulty, GameId, Variant } from '../engine/types';
import { pickAdaptiveWord } from '../director/word-tiers';

/**
 * §11 Ethical Engagement & Progression Data Layer (`arcade-progression.ts`).
 *
 * Strictly scoped per `ownerId`. Contains:
 * 1. Personal bests per `gameId + difficulty`, PB deltas (`scoreDelta`, `wpmDelta`, `accuracyDelta`),
 *    PB ghost keystroke logs, IndexedDB + `localStorage` + memory fallback, and optional signed-in sync hook.
 * 2. Weekly personal summary (`computeWeeklyArcadeSummary`) comparing 7-day vs prior-7-day accuracy & weakest keys.
 * 3. Deterministic UTC Daily Gauntlet seed (`dailyGauntletSeed`) + 3-stage generator + streak tracker
 *    with 1 free streak-freeze per ISO week, zero guilt copy, and zero notification prompts.
 * 4. Skill & learning achievements (zero grind-only achievements).
 * 5. Purely cosmetic arcade loadout (`turretSkin`, `shotTrail`, `labelPlateStyle`) mapped read-only from
 *    Studio & season progression unlocks, guaranteed never to alter hitboxes, speed, or metrics.
 */

export const ARCADE_PROGRESSION_SCHEMA_VERSION = 1 as const;
const DAY_MS = 86_400_000;
const IDB_DATABASE_NAME = 'sparowtype-arcade-progression';
const IDB_STORE_NAME = 'owners';
const LOCAL_STORAGE_PREFIX = 'sparowtype.arcade-progression.v1:';
const MAX_RUN_HISTORY = 360;

export type PbSlotKey = `${GameId}:${Difficulty}`;

export interface GhostKeystrokeSample {
  readonly t: number;
  readonly kind: 'char' | 'backspace' | 'commit';
  readonly char?: string;
  readonly correct?: boolean;
}

export interface ArcadePersonalBest {
  readonly slotKey: PbSlotKey;
  readonly gameId: GameId;
  readonly difficulty: Difficulty;
  readonly variant: Variant;
  readonly runId: string;
  readonly score: number;
  readonly wpm: number | null;
  readonly accuracy: number | null;
  readonly completedWords: number;
  readonly elapsedMs: number;
  readonly finishedAt: number;
}

export interface ArcadeGhostReplay {
  readonly slotKey: PbSlotKey;
  readonly runId: string;
  readonly gameId: GameId;
  readonly difficulty: Difficulty;
  readonly score: number;
  readonly wpm: number | null;
  readonly accuracy: number | null;
  readonly elapsedMs: number;
  readonly finishedAt: number;
  readonly keystrokeLog: readonly GhostKeystrokeSample[];
}

export interface PersonalBestDelta {
  readonly slotKey: PbSlotKey;
  readonly isFirstRun: boolean;
  readonly isNewPersonalBest: boolean;
  readonly scoreDelta: number;
  readonly wpmDelta: number | null;
  readonly accuracyDelta: number | null;
  readonly previousBest: ArcadePersonalBest | null;
  readonly updatedBest: ArcadePersonalBest;
}

export interface PerKeySampleCount {
  readonly attempts: number;
  readonly correct: number;
}

export interface StoredRunSummary {
  readonly runId: string;
  readonly gameId: GameId;
  readonly difficulty: Difficulty;
  readonly variant: Variant;
  readonly finishedAt: number;
  readonly utcDate: string;
  readonly score: number;
  readonly wpm: number | null;
  readonly accuracy: number | null;
  readonly elapsedMs: number;
  readonly completedWords: number;
  readonly strayKeys: number;
  readonly perKeyStats: Readonly<Record<string, PerKeySampleCount>>;
}

export interface DailyGauntletStreakState {
  readonly currentStreak: number;
  readonly longestStreak: number;
  readonly lastCompletedUtcDate: string | null;
  readonly usedFreezeIsoWeeks: readonly string[];
  readonly frozenUtcDates: readonly string[];
  readonly freezesRemainingThisWeek: 0 | 1;
  readonly notificationsEnabled: false;
  readonly statusMessage: string;
}

export type ArcadeAchievementId =
  | 'clean-100-words'
  | 'weakest-key-95'
  | 'wave-10-clean'
  | 'daily-gauntlet-3-stage'
  | 'ghost-gp-beat-pb';

export interface ArcadeAchievementDefinition {
  readonly id: ArcadeAchievementId;
  readonly title: string;
  readonly requirement: string;
  readonly category: 'skill' | 'learning';
}

export interface UnlockedArcadeAchievement {
  readonly id: ArcadeAchievementId;
  readonly unlockedAt: number;
  readonly runId: string;
}

export const ARCADE_ACHIEVEMENTS: readonly ArcadeAchievementDefinition[] = [
  {
    id: 'clean-100-words',
    title: '100 words with 0 stray keys',
    requirement: 'Complete at least 100 words in a single run with zero stray keystrokes.',
    category: 'skill',
  },
  {
    id: 'weakest-key-95',
    title: 'Weakest key raised >= 95%',
    requirement: 'Raise a previously weak key (< 90% over >= 15 attempts) to at least 95% accuracy over >= 15 attempts.',
    category: 'learning',
  },
  {
    id: 'wave-10-clean',
    title: 'Wave 10 cleared cleanly',
    requirement: 'Clear Wave 10 in a wave-based arcade mode with zero hull damage taken.',
    category: 'skill',
  },
  {
    id: 'daily-gauntlet-3-stage',
    title: 'Daily Gauntlet 3-stage completion',
    requirement: 'Finish all three stages (accuracy, speed, survival) of a Daily Gauntlet run.',
    category: 'skill',
  },
  {
    id: 'ghost-gp-beat-pb',
    title: 'Ghost GP beat own PB ghost',
    requirement: 'Finish a Ghost GP run ahead of your own saved personal-best ghost.',
    category: 'skill',
  },
] as const;

export type TurretSkinId =
  | 'vector-classic'
  | 'aurora-prism'
  | 'rose-quartz'
  | 'orbit-frame'
  | 'season-crest';

export type ShotTrailId =
  | 'ion-line'
  | 'beam-amber'
  | 'aurora-trace'
  | 'rose-trace'
  | 'ripple-pulse';

export type LabelPlateStyleId =
  | 'matte-instrument'
  | 'outline-keycap'
  | 'dawn-plate'
  | 'season-banner';

export interface GameplayInvarianceGuarantee {
  readonly hitboxScale: 1;
  readonly speedMultiplier: 1;
  readonly spawnRateMultiplier: 1;
  readonly scoreMultiplier: 1;
  readonly metricAdjustment: 0;
}

export const COSMETIC_INVARIANCE: GameplayInvarianceGuarantee = Object.freeze({
  hitboxScale: 1,
  speedMultiplier: 1,
  spawnRateMultiplier: 1,
  scoreMultiplier: 1,
  metricAdjustment: 0,
});

export interface ArcadeCosmeticPreferences {
  readonly turretSkin?: TurretSkinId;
  readonly shotTrail?: ShotTrailId;
  readonly labelPlateStyle?: LabelPlateStyleId;
}

export interface ArcadeCosmeticLoadout {
  readonly turretSkin: TurretSkinId;
  readonly shotTrail: ShotTrailId;
  readonly labelPlateStyle: LabelPlateStyleId;
  readonly seasonBannerTier: number | null;
  readonly accentSwatch: string | null;
  readonly unlockedTurretSkins: readonly TurretSkinId[];
  readonly unlockedShotTrails: readonly ShotTrailId[];
  readonly unlockedLabelPlateStyles: readonly LabelPlateStyleId[];
  readonly invariance: GameplayInvarianceGuarantee;
}

export interface ArcadeProgressionState {
  readonly schemaVersion: typeof ARCADE_PROGRESSION_SCHEMA_VERSION;
  readonly ownerId: string;
  readonly updatedAt: number;
  readonly personalBests: Readonly<Record<string, ArcadePersonalBest>>;
  readonly pbGhosts: Readonly<Record<string, ArcadeGhostReplay>>;
  readonly runHistory: readonly StoredRunSummary[];
  readonly historicalWeakKeys: readonly string[];
  readonly dailyStreak: DailyGauntletStreakState;
  readonly achievements: Readonly<Record<string, UnlockedArcadeAchievement>>;
  readonly cosmeticPreferences: ArcadeCosmeticPreferences;
  readonly lastSyncedAt: number | null;
}

export interface ArcadeRunSubmission {
  readonly runId: string;
  readonly ownerId: string;
  readonly gameId: GameId;
  readonly difficulty: Difficulty;
  readonly variant?: Variant;
  readonly finishedAt: number;
  readonly utcDate?: string;
  readonly score: number;
  readonly wpm: number | null;
  readonly accuracy: number | null;
  readonly elapsedMs: number;
  readonly completedWords: number;
  readonly strayKeys: number;
  readonly maxWaveClearedCleanly?: number;
  readonly dailyStagesCompleted?: number;
  readonly beatOwnPbGhost?: boolean;
  readonly perKeyStats?: Readonly<Record<string, PerKeySampleCount>>;
  readonly priorWeakKeys?: readonly string[];
  readonly keystrokeLog?: readonly GhostKeystrokeSample[];
}

export interface RecordArcadeRunResult {
  readonly state: ArcadeProgressionState;
  readonly pbDelta: PersonalBestDelta;
  readonly newlyUnlockedAchievements: readonly UnlockedArcadeAchievement[];
}

export interface WeakKeyWindowStat {
  readonly key: string;
  readonly attempts: number;
  readonly accuracy: number;
}

export interface WeakKeyTrendEntry {
  readonly key: string;
  readonly currentAccuracy: number;
  readonly priorAccuracy: number | null;
  readonly accuracyDelta: number | null;
  readonly trend: 'improving' | 'steady' | 'declining' | 'new';
}

export interface WeeklyWindowAggregate {
  readonly runCount: number;
  readonly meanAccuracy: number | null;
  readonly medianWpm: number | null;
  readonly weakestKeys: readonly WeakKeyWindowStat[];
}

export interface WeeklyArcadeSummary {
  readonly current7Days: WeeklyWindowAggregate;
  readonly prior7Days: WeeklyWindowAggregate;
  readonly accuracyDelta: number | null;
  readonly accuracyTrend: 'improving' | 'steady' | 'declining' | 'insufficient_data';
  readonly weakestKeysTrend: readonly WeakKeyTrendEntry[];
}

export interface ArcadeProgressionSyncAdapter {
  pull(ownerId: string): Promise<ArcadeProgressionState | null>;
  push(ownerId: string, state: ArcadeProgressionState): Promise<{ syncedAt: number }>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface PersistenceOptions {
  storage?: StorageLike | null;
  disableIndexedDb?: boolean;
  syncAdapter?: ArcadeProgressionSyncAdapter;
}

export interface PersistedArcadeProgressionResult {
  readonly state: ArcadeProgressionState;
  readonly backend: 'indexeddb' | 'localstorage' | 'memory';
  readonly synced: boolean;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function requireArcadeOwner(ownerId: string): string {
  if (typeof ownerId !== 'string') {
    throw new Error('Explicit ownerId is required for arcade progression');
  }
  const trimmed = ownerId.trim();
  if (!trimmed || trimmed.length > 128) {
    throw new Error('Explicit ownerId (1..128 chars) is required for arcade progression');
  }
  return trimmed;
}

export function arcadeProgressionStorageKey(ownerId: string): string {
  const clean = requireArcadeOwner(ownerId);
  return `${LOCAL_STORAGE_PREFIX}${encodeURIComponent(clean)}`;
}

export function pbSlotKey(gameId: GameId, difficulty: Difficulty): PbSlotKey {
  return `${gameId}:${difficulty}`;
}

export function assertValidUtcDate(utcDateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(utcDateStr)) {
    throw new Error(`Invalid UTC date format: ${utcDateStr}`);
  }
  const parsed = Date.parse(`${utcDateStr}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== utcDateStr) {
    throw new Error(`Invalid UTC calendar date: ${utcDateStr}`);
  }
  return utcDateStr;
}

export function utcDateFromTimestamp(timestampMs: number): string {
  if (!Number.isFinite(timestampMs)) {
    throw new Error('UTC date conversion requires a finite timestamp');
  }
  return new Date(timestampMs).toISOString().slice(0, 10);
}

export function utcDayOrdinal(utcDateStr: string): number {
  assertValidUtcDate(utcDateStr);
  return Math.floor(Date.parse(`${utcDateStr}T00:00:00Z`) / DAY_MS);
}

export function addUtcDays(utcDateStr: string, deltaDays: number): string {
  const nextOrdinal = utcDayOrdinal(utcDateStr) + deltaDays;
  return new Date(nextOrdinal * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Computes ISO-8601 week identifier (`YYYY-Www`, Monday start) in UTC.
 */
export function isoWeekKey(utcDateStr: string): string {
  assertValidUtcDate(utcDateStr);
  const [y, m, d] = utcDateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = date.getUTCDay() || 7; // 1 (Mon) .. 7 (Sun)
  date.setUTCDate(date.getUTCDate() + 4 - dayOfWeek); // Nearest Thursday
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Deterministic synchronous UTC day seed for Daily Gauntlet (§8.3 / §11).
 * Produces an identical 64-character hex seed across any client or timezone for the same `utcDateStr`.
 */
export function dailyGauntletSeed(utcDateStr: string): string {
  const validDay = assertValidUtcDate(utcDateStr);
  const rngA = new SeededRandom(`SparowType:daily-gauntlet:v1:${validDay}:alpha`);
  const rngB = new SeededRandom(hashSeed(`SparowType:daily-gauntlet:v1:${validDay}:omega`));
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const wordA = Math.floor(rngA.next() * 0x1_0000_0000) >>> 0;
    const wordB = Math.floor(rngB.next() * 0x1_0000_0000) >>> 0;
    parts.push(wordA.toString(16).padStart(8, '0'), wordB.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

export interface DailyGauntletStages {
  readonly utcDate: string;
  readonly seed: string;
  readonly stages: {
    readonly accuracy: readonly string[];
    readonly speed: readonly string[];
    readonly survival: readonly string[];
  };
}

/**
 * Deterministically builds the 3 Daily Gauntlet stages for `utcDateStr` with `0%` weak-key injection.
 */
export function buildDailyGauntletStages(utcDateStr: string, language = 'en'): DailyGauntletStages {
  const seed = dailyGauntletSeed(utcDateStr);
  const rng = new SeededRandom(seed);

  const pickStageWords = (count: number, tier: number): readonly string[] => {
    const words: string[] = [];
    for (let i = 0; i < count; i++) {
      const next = pickAdaptiveWord({
        rng,
        tier,
        language,
        trainWeakKeys: false,
        mode: 'daily',
        recentWords: words.slice(-3),
      });
      words.push(next);
    }
    return words;
  };

  return {
    utcDate: utcDateStr,
    seed,
    stages: {
      accuracy: pickStageWords(18, 3),
      speed: pickStageWords(22, 1),
      survival: pickStageWords(24, 2.5),
    },
  };
}

export function emptyDailyGauntletStreak(): DailyGauntletStreakState {
  return {
    currentStreak: 0,
    longestStreak: 0,
    lastCompletedUtcDate: null,
    usedFreezeIsoWeeks: [],
    frozenUtcDates: [],
    freezesRemainingThisWeek: 1,
    notificationsEnabled: false,
    statusMessage: 'Complete a Daily Gauntlet run to start a daily record.',
  };
}

export function freezesRemainingForUtcDate(
  streak: DailyGauntletStreakState,
  utcDateStr: string,
): 0 | 1 {
  const week = isoWeekKey(utcDateStr);
  return streak.usedFreezeIsoWeeks.includes(week) ? 0 : 1;
}

/**
 * Pure reducer advancing the Daily Gauntlet streak with 1 free streak-freeze per ISO week.
 * Uses calm, factual status messages — zero guilt copy, zero confirm-shaming, zero notifications.
 */
export function advanceDailyGauntletStreak(
  previous: DailyGauntletStreakState,
  utcDateStr: string,
): DailyGauntletStreakState {
  const date = assertValidUtcDate(utcDateStr);
  const currentIsoWeek = isoWeekKey(date);

  if (previous.lastCompletedUtcDate === null) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(1, previous.longestStreak),
      lastCompletedUtcDate: date,
      usedFreezeIsoWeeks: [...previous.usedFreezeIsoWeeks],
      frozenUtcDates: [...previous.frozenUtcDates],
      freezesRemainingThisWeek: previous.usedFreezeIsoWeeks.includes(currentIsoWeek) ? 0 : 1,
      notificationsEnabled: false,
      statusMessage: 'Day 1 recorded.',
    };
  }

  const diffDays = utcDayOrdinal(date) - utcDayOrdinal(previous.lastCompletedUtcDate);

  // Idempotent on same day or earlier historical replay.
  if (diffDays <= 0) {
    return {
      ...previous,
      freezesRemainingThisWeek: previous.usedFreezeIsoWeeks.includes(currentIsoWeek) ? 0 : 1,
      notificationsEnabled: false,
    };
  }

  if (diffDays === 1) {
    const nextCount = previous.currentStreak + 1;
    return {
      currentStreak: nextCount,
      longestStreak: Math.max(previous.longestStreak, nextCount),
      lastCompletedUtcDate: date,
      usedFreezeIsoWeeks: [...previous.usedFreezeIsoWeeks],
      frozenUtcDates: [...previous.frozenUtcDates],
      freezesRemainingThisWeek: previous.usedFreezeIsoWeeks.includes(currentIsoWeek) ? 0 : 1,
      notificationsEnabled: false,
      statusMessage: `Day ${nextCount} recorded.`,
    };
  }

  // Check if missed days can be covered by unused weekly free freezes (1 free freeze per ISO week).
  if (diffDays === 2) {
    const missedDate = addUtcDays(previous.lastCompletedUtcDate, 1);
    const missedWeek = isoWeekKey(missedDate);
    if (!previous.usedFreezeIsoWeeks.includes(missedWeek)) {
      const updatedUsedWeeks = [...previous.usedFreezeIsoWeeks, missedWeek].slice(-52);
      const updatedFrozenDates = [...previous.frozenUtcDates, missedDate].slice(-52);
      const nextCount = previous.currentStreak + 1;
      return {
        currentStreak: nextCount,
        longestStreak: Math.max(previous.longestStreak, nextCount),
        lastCompletedUtcDate: date,
        usedFreezeIsoWeeks: updatedUsedWeeks,
        frozenUtcDates: updatedFrozenDates,
        freezesRemainingThisWeek: updatedUsedWeeks.includes(currentIsoWeek) ? 0 : 1,
        notificationsEnabled: false,
        statusMessage: `Weekly streak freeze covered ${missedDate}. Day ${nextCount} recorded.`,
      };
    }
  }

  // Gap exceeds available weekly freeze -> start fresh calmly with zero guilt copy.
  return {
    currentStreak: 1,
    longestStreak: Math.max(previous.longestStreak, 1),
    lastCompletedUtcDate: date,
    usedFreezeIsoWeeks: [...previous.usedFreezeIsoWeeks],
    frozenUtcDates: [...previous.frozenUtcDates],
    freezesRemainingThisWeek: previous.usedFreezeIsoWeeks.includes(currentIsoWeek) ? 0 : 1,
    notificationsEnabled: false,
    statusMessage: 'Day 1 recorded.',
  };
}

export function createEmptyArcadeProgression(ownerId: string): ArcadeProgressionState {
  const cleanOwner = requireArcadeOwner(ownerId);
  return {
    schemaVersion: ARCADE_PROGRESSION_SCHEMA_VERSION,
    ownerId: cleanOwner,
    updatedAt: 0,
    personalBests: {},
    pbGhosts: {},
    runHistory: [],
    historicalWeakKeys: [],
    dailyStreak: emptyDailyGauntletStreak(),
    achievements: {},
    cosmeticPreferences: {},
    lastSyncedAt: null,
  };
}

export function isBetterPersonalBest(
  candidate: Pick<ArcadePersonalBest, 'score' | 'accuracy' | 'wpm'>,
  existing: Pick<ArcadePersonalBest, 'score' | 'accuracy' | 'wpm'> | null | undefined,
): boolean {
  if (!existing) return true;
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  const candAcc = candidate.accuracy ?? -1;
  const existAcc = existing.accuracy ?? -1;
  if (candAcc !== existAcc) return candAcc > existAcc;
  return (candidate.wpm ?? -1) > (existing.wpm ?? -1);
}

/**
 * Computes PB deltas (`scoreDelta`, `wpmDelta`, `accuracyDelta`) between a run and the existing PB.
 */
export function computePersonalBestDelta(
  previousBest: ArcadePersonalBest | null | undefined,
  candidate: ArcadePersonalBest,
): PersonalBestDelta {
  if (!previousBest) {
    return {
      slotKey: candidate.slotKey,
      isFirstRun: true,
      isNewPersonalBest: true,
      scoreDelta: candidate.score,
      wpmDelta: null,
      accuracyDelta: null,
      previousBest: null,
      updatedBest: candidate,
    };
  }

  const isNewPb = isBetterPersonalBest(candidate, previousBest);
  const scoreDelta = candidate.score - previousBest.score;
  const wpmDelta =
    candidate.wpm !== null && previousBest.wpm !== null
      ? round2(candidate.wpm - previousBest.wpm)
      : null;
  const accuracyDelta =
    candidate.accuracy !== null && previousBest.accuracy !== null
      ? round2(candidate.accuracy - previousBest.accuracy)
      : null;

  return {
    slotKey: candidate.slotKey,
    isFirstRun: false,
    isNewPersonalBest: isNewPb,
    scoreDelta,
    wpmDelta,
    accuracyDelta,
    previousBest,
    updatedBest: isNewPb ? candidate : previousBest,
  };
}

function aggregatePerKeyHistory(
  runs: readonly StoredRunSummary[],
): Record<string, { attempts: number; correct: number }> {
  const totals: Record<string, { attempts: number; correct: number }> = {};
  for (const run of runs) {
    for (const [rawKey, stat] of Object.entries(run.perKeyStats)) {
      const key = rawKey.normalize('NFC').trim().toLowerCase();
      if (!key || stat.attempts <= 0) continue;
      const cur = totals[key] ?? { attempts: 0, correct: 0 };
      totals[key] = {
        attempts: cur.attempts + stat.attempts,
        correct: cur.correct + Math.min(stat.attempts, Math.max(0, stat.correct)),
      };
    }
  }
  return totals;
}

/**
 * Pure reducer recording an arcade run for `state.ownerId`:
 * - Enforces strict owner match (`run.ownerId === state.ownerId`).
 * - Updates PB and PB ghost replay per `gameId + difficulty`.
 * - Advances Daily Gauntlet streak when `gameId === 'daily-gauntlet'`.
 * - Evaluates all 5 skill & learning achievements.
 */
export function recordArcadeRun(
  state: ArcadeProgressionState,
  run: ArcadeRunSubmission,
): RecordArcadeRunResult {
  const ownerId = requireArcadeOwner(state.ownerId);
  if (requireArcadeOwner(run.ownerId) !== ownerId) {
    throw new Error('Arcade run owner mismatch: cross-owner progression writes are forbidden');
  }
  if (!run.runId || typeof run.runId !== 'string') {
    throw new Error('A non-empty runId is required');
  }
  if (!Number.isFinite(run.score) || run.score < 0) {
    throw new Error('Run score must be a non-negative finite number');
  }

  const variant: Variant = run.variant ?? 'mission';
  const slot = pbSlotKey(run.gameId, run.difficulty);
  const utcDate = run.utcDate
    ? assertValidUtcDate(run.utcDate)
    : utcDateFromTimestamp(run.finishedAt);

  const previousBest = state.personalBests[slot] ?? null;
  const previousGhost = state.pbGhosts[slot] ?? null;

  const candidateBest: ArcadePersonalBest = {
    slotKey: slot,
    gameId: run.gameId,
    difficulty: run.difficulty,
    variant,
    runId: run.runId,
    score: run.score,
    wpm: run.wpm,
    accuracy: run.accuracy,
    completedWords: run.completedWords,
    elapsedMs: run.elapsedMs,
    finishedAt: run.finishedAt,
  };

  const pbDelta = computePersonalBestDelta(previousBest, candidateBest);
  const nextBests = {
    ...state.personalBests,
    [slot]: pbDelta.updatedBest,
  };

  const nextGhosts = { ...state.pbGhosts };
  if (pbDelta.isNewPersonalBest && run.keystrokeLog && run.keystrokeLog.length > 0) {
    nextGhosts[slot] = {
      slotKey: slot,
      runId: run.runId,
      gameId: run.gameId,
      difficulty: run.difficulty,
      score: run.score,
      wpm: run.wpm,
      accuracy: run.accuracy,
      elapsedMs: run.elapsedMs,
      finishedAt: run.finishedAt,
      keystrokeLog: run.keystrokeLog.slice(0, 10_000),
    };
  }

  const sanitizedPerKey: Record<string, PerKeySampleCount> = {};
  if (run.perKeyStats) {
    for (const [rawKey, stat] of Object.entries(run.perKeyStats)) {
      const k = rawKey.normalize('NFC').trim().toLowerCase();
      if (k && Number.isFinite(stat.attempts) && stat.attempts > 0) {
        sanitizedPerKey[k] = {
          attempts: Math.floor(stat.attempts),
          correct: Math.min(Math.floor(stat.attempts), Math.max(0, Math.floor(stat.correct))),
        };
      }
    }
  }

  const summaryEntry: StoredRunSummary = {
    runId: run.runId,
    gameId: run.gameId,
    difficulty: run.difficulty,
    variant,
    finishedAt: run.finishedAt,
    utcDate,
    score: run.score,
    wpm: run.wpm,
    accuracy: run.accuracy,
    elapsedMs: run.elapsedMs,
    completedWords: run.completedWords,
    strayKeys: run.strayKeys,
    perKeyStats: sanitizedPerKey,
  };

  const deduplicatedHistory = state.runHistory.filter((item) => item.runId !== run.runId);
  const nextHistory = [...deduplicatedHistory, summaryEntry]
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .slice(-MAX_RUN_HISTORY);

  // Track keys that previously measured < 90% over >= 15 attempts so raising one >= 95% is recognized.
  const priorTotals = aggregatePerKeyHistory(deduplicatedHistory);
  const weakKeySet = new Set<string>(state.historicalWeakKeys);
  if (run.priorWeakKeys) {
    for (const k of run.priorWeakKeys) {
      const clean = k.normalize('NFC').trim().toLowerCase();
      if (clean) weakKeySet.add(clean);
    }
  }
  for (const [k, stat] of Object.entries(priorTotals)) {
    if (stat.attempts >= 15 && (stat.correct / stat.attempts) * 100 < 90) {
      weakKeySet.add(k);
    }
  }
  // Also record if current run introduces a weak key for future improvement tracking.
  const updatedTotals = aggregatePerKeyHistory(nextHistory);
  const nextHistoricalWeakKeys = new Set<string>(weakKeySet);
  for (const [k, stat] of Object.entries(updatedTotals)) {
    if (stat.attempts >= 15 && (stat.correct / stat.attempts) * 100 < 90) {
      nextHistoricalWeakKeys.add(k);
    }
  }

  // Evaluate skill & learning achievements (zero grind-only achievements).
  const nextAchievements: Record<string, UnlockedArcadeAchievement> = { ...state.achievements };
  const newlyUnlocked: UnlockedArcadeAchievement[] = [];

  const tryUnlock = (id: ArcadeAchievementId, condition: boolean) => {
    if (!condition || nextAchievements[id]) return;
    const unlocked: UnlockedArcadeAchievement = {
      id,
      unlockedAt: run.finishedAt,
      runId: run.runId,
    };
    nextAchievements[id] = unlocked;
    newlyUnlocked.push(unlocked);
  };

  // 1. 100 words with 0 stray keys
  tryUnlock('clean-100-words', run.completedWords >= 100 && run.strayKeys === 0);

  // 2. Weakest key raised >= 95% (over >= 15 attempts in recent/current window)
  let raisedWeakKeyTo95 = false;
  for (const weakKey of weakKeySet) {
    const recentStat = sanitizedPerKey[weakKey];
    const recentWindowRuns = nextHistory.slice(-10);
    const recentAgg = aggregatePerKeyHistory(recentWindowRuns)[weakKey];
    if (recentStat && recentStat.attempts >= 15 && (recentStat.correct / recentStat.attempts) * 100 >= 95) {
      raisedWeakKeyTo95 = true;
      break;
    }
    if (recentAgg && recentAgg.attempts >= 15 && (recentAgg.correct / recentAgg.attempts) * 100 >= 95) {
      raisedWeakKeyTo95 = true;
      break;
    }
  }
  tryUnlock('weakest-key-95', raisedWeakKeyTo95);

  // 3. Wave 10 cleared cleanly
  tryUnlock('wave-10-clean', (run.maxWaveClearedCleanly ?? 0) >= 10);

  // 4. Daily Gauntlet 3-stage completion
  tryUnlock(
    'daily-gauntlet-3-stage',
    run.gameId === 'daily-gauntlet' && (run.dailyStagesCompleted ?? 0) >= 3,
  );

  // 5. Ghost GP beat own PB ghost
  const beatSavedGhostAutomatically =
    run.gameId === 'ghost-gp' &&
    previousBest !== null &&
    (previousGhost !== null || previousBest.score > 0) &&
    pbDelta.isNewPersonalBest &&
    !pbDelta.isFirstRun;
  tryUnlock(
    'ghost-gp-beat-pb',
    run.gameId === 'ghost-gp' && (run.beatOwnPbGhost === true || beatSavedGhostAutomatically),
  );

  // Advance Daily Gauntlet streak when completing a Daily Gauntlet run.
  const nextStreak =
    run.gameId === 'daily-gauntlet'
      ? advanceDailyGauntletStreak(state.dailyStreak, utcDate)
      : state.dailyStreak;

  const nextState: ArcadeProgressionState = {
    ...state,
    updatedAt: Math.max(state.updatedAt, run.finishedAt),
    personalBests: nextBests,
    pbGhosts: nextGhosts,
    runHistory: nextHistory,
    historicalWeakKeys: [...nextHistoricalWeakKeys].sort(),
    dailyStreak: nextStreak,
    achievements: nextAchievements,
  };

  return {
    state: nextState,
    pbDelta,
    newlyUnlockedAchievements: newlyUnlocked,
  };
}

function summarizeWindow(runs: readonly StoredRunSummary[], minKeyAttempts = 5): WeeklyWindowAggregate {
  if (runs.length === 0) {
    return {
      runCount: 0,
      meanAccuracy: null,
      medianWpm: null,
      weakestKeys: [],
    };
  }

  const accuracies = runs
    .map((r) => r.accuracy)
    .filter((a): a is number => a !== null && Number.isFinite(a));
  const meanAccuracy =
    accuracies.length > 0
      ? round2(accuracies.reduce((sum, v) => sum + v, 0) / accuracies.length)
      : null;

  const wpms = runs
    .map((r) => r.wpm)
    .filter((w): w is number => w !== null && Number.isFinite(w))
    .sort((a, b) => a - b);
  const medianWpm =
    wpms.length === 0
      ? null
      : wpms.length % 2 === 1
        ? round2(wpms[Math.floor(wpms.length / 2)])
        : round2((wpms[wpms.length / 2 - 1] + wpms[wpms.length / 2]) / 2);

  const keyTotals = aggregatePerKeyHistory(runs);
  const weakestKeys: WeakKeyWindowStat[] = Object.entries(keyTotals)
    .filter(([, s]) => s.attempts >= minKeyAttempts)
    .map(([key, s]) => ({
      key,
      attempts: s.attempts,
      accuracy: round2((s.correct / s.attempts) * 100),
    }))
    .sort((a, b) => a.accuracy - b.accuracy || a.key.localeCompare(b.key))
    .slice(0, 5);

  return {
    runCount: runs.length,
    meanAccuracy,
    medianWpm,
    weakestKeys,
  };
}

/**
 * Computes the weekly personal summary comparing `[nowMs - 7d, nowMs]` vs `[nowMs - 14d, nowMs - 7d]`.
 */
export function computeWeeklyArcadeSummary(
  state: Pick<ArcadeProgressionState, 'runHistory'>,
  nowMs: number,
  minKeyAttempts = 5,
): WeeklyArcadeSummary {
  const currentStart = nowMs - 7 * DAY_MS;
  const priorStart = nowMs - 14 * DAY_MS;

  const currentRuns = state.runHistory.filter((r) => r.finishedAt > currentStart && r.finishedAt <= nowMs);
  const priorRuns = state.runHistory.filter((r) => r.finishedAt > priorStart && r.finishedAt <= currentStart);

  const current7Days = summarizeWindow(currentRuns, minKeyAttempts);
  const prior7Days = summarizeWindow(priorRuns, minKeyAttempts);

  let accuracyDelta: number | null = null;
  let accuracyTrend: WeeklyArcadeSummary['accuracyTrend'] = 'insufficient_data';

  if (current7Days.meanAccuracy !== null && prior7Days.meanAccuracy !== null) {
    accuracyDelta = round2(current7Days.meanAccuracy - prior7Days.meanAccuracy);
    if (accuracyDelta >= 0.5) accuracyTrend = 'improving';
    else if (accuracyDelta <= -0.5) accuracyTrend = 'declining';
    else accuracyTrend = 'steady';
  }

  const priorKeyTotals = aggregatePerKeyHistory(priorRuns);
  const weakestKeysTrend: WeakKeyTrendEntry[] = current7Days.weakestKeys.map((wk) => {
    const priorStat = priorKeyTotals[wk.key];
    if (!priorStat || priorStat.attempts < minKeyAttempts) {
      return {
        key: wk.key,
        currentAccuracy: wk.accuracy,
        priorAccuracy: null,
        accuracyDelta: null,
        trend: 'new',
      };
    }
    const priorAcc = round2((priorStat.correct / priorStat.attempts) * 100);
    const delta = round2(wk.accuracy - priorAcc);
    const trend = delta >= 1.0 ? 'improving' : delta <= -1.0 ? 'declining' : 'steady';
    return {
      key: wk.key,
      currentAccuracy: wk.accuracy,
      priorAccuracy: priorAcc,
      accuracyDelta: delta,
      trend,
    };
  });

  return {
    current7Days,
    prior7Days,
    accuracyDelta,
    accuracyTrend,
    weakestKeysTrend,
  };
}

export interface ResolveArcadeCosmeticsInput {
  ownerId: string;
  profile?: Profile | null;
  utcDate?: string;
  preferences?: ArcadeCosmeticPreferences;
}

/**
 * Resolves purely cosmetic arcade visuals (`turretSkin`, `shotTrail`, `labelPlateStyle`)
 * from existing Studio (`readPracticeStyle`) & season/progression unlocks (`COSMETICS`, `readSeasonBanner`).
 * Guaranteed never to modify hitboxes, speed, spawn intervals, or measured accuracy/WPM.
 */
export function resolveArcadeCosmeticLoadout(
  input: ResolveArcadeCosmeticsInput,
): ArcadeCosmeticLoadout {
  const ownerId = requireArcadeOwner(input.ownerId);
  const utcDate = input.utcDate ? assertValidUtcDate(input.utcDate) : '2026-11-24';

  const ownedIds = new Set<string>(input.profile?.cosmetics ?? []);
  const equippedId = input.profile?.equipped ?? null;
  const knownCatalogIds = new Set<string>(COSMETICS.map((c) => c.id));

  let seasonBannerTier: number | null = null;
  let seasonSwatch: string | null = null;
  if (input.profile) {
    seasonBannerTier = readSeasonBanner(input.profile, utcDate);
    const track = seasonTrack(input.profile, utcDate);
    if (seasonBannerTier !== null) {
      const tierItem = track.tiers.find((t) => t.tier === seasonBannerTier && t.unlocked);
      seasonSwatch = tierItem?.color ?? null;
    }
  }

  const studioStyle = readPracticeStyle(ownerId);

  const unlockedTurretSkins: TurretSkinId[] = ['vector-classic'];
  if (ownedIds.has('theme-aurora') && knownCatalogIds.has('theme-aurora')) {
    unlockedTurretSkins.push('aurora-prism');
  }
  if (ownedIds.has('theme-rose') && knownCatalogIds.has('theme-rose')) {
    unlockedTurretSkins.push('rose-quartz');
  }
  if (ownedIds.has('frame-orbit') && knownCatalogIds.has('frame-orbit')) {
    unlockedTurretSkins.push('orbit-frame');
  }
  if (seasonBannerTier !== null) {
    unlockedTurretSkins.push('season-crest');
  }

  const unlockedShotTrails: ShotTrailId[] = ['ion-line'];
  if (ownedIds.has('caret-beam') && knownCatalogIds.has('caret-beam')) {
    unlockedShotTrails.push('beam-amber');
  }
  if (ownedIds.has('theme-aurora')) {
    unlockedShotTrails.push('aurora-trace');
  }
  if (ownedIds.has('theme-rose')) {
    unlockedShotTrails.push('rose-trace');
  }
  if (studioStyle.ripple === true) {
    unlockedShotTrails.push('ripple-pulse');
  }

  const unlockedLabelPlateStyles: LabelPlateStyleId[] = ['matte-instrument'];
  if (
    (ownedIds.has('keycap-outline') && knownCatalogIds.has('keycap-outline')) ||
    studioStyle.keycaps === 'outline'
  ) {
    unlockedLabelPlateStyles.push('outline-keycap');
  }
  if (ownedIds.has('banner-dawn') && knownCatalogIds.has('banner-dawn')) {
    unlockedLabelPlateStyles.push('dawn-plate');
  }
  if (seasonBannerTier !== null) {
    unlockedLabelPlateStyles.push('season-banner');
  }

  // Derive defaults from equipped progression item / Studio style, then apply validated preferences.
  let defaultTurret: TurretSkinId = 'vector-classic';
  if (equippedId === 'theme-aurora' && unlockedTurretSkins.includes('aurora-prism')) {
    defaultTurret = 'aurora-prism';
  } else if (equippedId === 'theme-rose' && unlockedTurretSkins.includes('rose-quartz')) {
    defaultTurret = 'rose-quartz';
  } else if (equippedId === 'frame-orbit' && unlockedTurretSkins.includes('orbit-frame')) {
    defaultTurret = 'orbit-frame';
  } else if (seasonBannerTier !== null && unlockedTurretSkins.includes('season-crest')) {
    defaultTurret = 'season-crest';
  }

  let defaultTrail: ShotTrailId = 'ion-line';
  if (equippedId === 'caret-beam' && unlockedShotTrails.includes('beam-amber')) {
    defaultTrail = 'beam-amber';
  } else if (equippedId === 'theme-aurora' && unlockedShotTrails.includes('aurora-trace')) {
    defaultTrail = 'aurora-trace';
  } else if (equippedId === 'theme-rose' && unlockedShotTrails.includes('rose-trace')) {
    defaultTrail = 'rose-trace';
  } else if (studioStyle.ripple && unlockedShotTrails.includes('ripple-pulse')) {
    defaultTrail = 'ripple-pulse';
  }

  let defaultPlate: LabelPlateStyleId = 'matte-instrument';
  if (
    (equippedId === 'keycap-outline' || studioStyle.keycaps === 'outline') &&
    unlockedLabelPlateStyles.includes('outline-keycap')
  ) {
    defaultPlate = 'outline-keycap';
  } else if (equippedId === 'banner-dawn' && unlockedLabelPlateStyles.includes('dawn-plate')) {
    defaultPlate = 'dawn-plate';
  } else if (seasonBannerTier !== null && unlockedLabelPlateStyles.includes('season-banner')) {
    defaultPlate = 'season-banner';
  }

  const pref = input.preferences;
  const turretSkin =
    pref?.turretSkin && unlockedTurretSkins.includes(pref.turretSkin)
      ? pref.turretSkin
      : defaultTurret;
  const shotTrail =
    pref?.shotTrail && unlockedShotTrails.includes(pref.shotTrail)
      ? pref.shotTrail
      : defaultTrail;
  const labelPlateStyle =
    pref?.labelPlateStyle && unlockedLabelPlateStyles.includes(pref.labelPlateStyle)
      ? pref.labelPlateStyle
      : defaultPlate;

  const equippedCatalogColor =
    COSMETICS.find((item) => item.id === equippedId)?.color ?? null;

  return {
    turretSkin,
    shotTrail,
    labelPlateStyle,
    seasonBannerTier,
    accentSwatch: seasonSwatch ?? equippedCatalogColor,
    unlockedTurretSkins,
    unlockedShotTrails,
    unlockedLabelPlateStyles,
    invariance: COSMETIC_INVARIANCE,
  };
}

/**
 * Enforces §11 rule: cosmetics never modify hitboxes, movement speed, spawn timing, or typing metrics.
 */
export function applyCosmeticLoadoutToGameplay<
  T extends {
    hitboxRadius: number;
    speed: number;
    spawnIntervalMs: number;
    wpm: number | null;
    accuracy: number | null;
  },
>(gameplay: T, _loadout: ArcadeCosmeticLoadout): T {
  return { ...gameplay };
}

/**
 * Deterministically merges two progression states belonging to the SAME `ownerId` (used for sync).
 */
export function mergeArcadeProgressionStates(
  local: ArcadeProgressionState,
  remote: ArcadeProgressionState,
): ArcadeProgressionState {
  const ownerId = requireArcadeOwner(local.ownerId);
  if (requireArcadeOwner(remote.ownerId) !== ownerId) {
    throw new Error('Cannot merge arcade progression states from different owners');
  }

  const mergedBests: Record<string, ArcadePersonalBest> = { ...remote.personalBests };
  for (const [slot, cand] of Object.entries(local.personalBests)) {
    if (isBetterPersonalBest(cand, mergedBests[slot])) {
      mergedBests[slot] = cand;
    }
  }

  const mergedGhosts: Record<string, ArcadeGhostReplay> = { ...remote.pbGhosts };
  for (const [slot, ghost] of Object.entries(local.pbGhosts)) {
    const winningBest = mergedBests[slot];
    if (!mergedGhosts[slot] || (winningBest && winningBest.runId === ghost.runId)) {
      mergedGhosts[slot] = ghost;
    }
  }

  const historyMap = new Map<string, StoredRunSummary>();
  for (const item of remote.runHistory) historyMap.set(item.runId, item);
  for (const item of local.runHistory) historyMap.set(item.runId, item);
  const mergedHistory = [...historyMap.values()]
    .sort((a, b) => a.finishedAt - b.finishedAt)
    .slice(-MAX_RUN_HISTORY);

  const mergedAchievements: Record<string, UnlockedArcadeAchievement> = {
    ...remote.achievements,
  };
  for (const [id, ach] of Object.entries(local.achievements)) {
    const existing = mergedAchievements[id];
    if (!existing || ach.unlockedAt < existing.unlockedAt) {
      mergedAchievements[id] = ach;
    }
  }

  const mergedWeak = [...new Set([...remote.historicalWeakKeys, ...local.historicalWeakKeys])].sort();

  // Reconcile streak by replaying unique Daily Gauntlet completion dates in chronological order.
  const dailyDates = new Set<string>();
  for (const item of mergedHistory) {
    if (item.gameId === 'daily-gauntlet') dailyDates.add(item.utcDate);
  }
  if (local.dailyStreak.lastCompletedUtcDate) dailyDates.add(local.dailyStreak.lastCompletedUtcDate);
  if (remote.dailyStreak.lastCompletedUtcDate) dailyDates.add(remote.dailyStreak.lastCompletedUtcDate);

  let rebuiltStreak = emptyDailyGauntletStreak();
  for (const d of [...dailyDates].sort()) {
    rebuiltStreak = advanceDailyGauntletStreak(rebuiltStreak, d);
  }
  if (dailyDates.size === 0) {
    rebuiltStreak =
      local.dailyStreak.longestStreak >= remote.dailyStreak.longestStreak
        ? local.dailyStreak
        : remote.dailyStreak;
  }

  return {
    schemaVersion: ARCADE_PROGRESSION_SCHEMA_VERSION,
    ownerId,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    personalBests: mergedBests,
    pbGhosts: mergedGhosts,
    runHistory: mergedHistory,
    historicalWeakKeys: mergedWeak,
    dailyStreak: rebuiltStreak,
    achievements: mergedAchievements,
    cosmeticPreferences: {
      ...remote.cosmeticPreferences,
      ...local.cosmeticPreferences,
    },
    lastSyncedAt: Math.max(local.lastSyncedAt ?? 0, remote.lastSyncedAt ?? 0) || null,
  };
}

// ---------------------------------------------------------------------------
// IndexedDB + localStorage + in-memory fallback persistence per owner
// ---------------------------------------------------------------------------

const memoryStore = new Map<string, ArcadeProgressionState>();
let idbPromise: Promise<IDBDatabase> | null = null;

function defaultBrowserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function openArcadeIdb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  idbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(IDB_DATABASE_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE_NAME)) {
        req.result.createObjectStore(IDB_STORE_NAME, { keyPath: 'ownerId' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        idbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      idbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
    req.onblocked = () => {
      idbPromise = null;
      reject(new Error('IndexedDB upgrade blocked'));
    };
  });
  return idbPromise;
}

function validateStoredState(raw: unknown, expectedOwner: string): ArcadeProgressionState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Corrupt arcade progression payload');
  }
  const candidate = raw as Partial<ArcadeProgressionState>;
  if (
    candidate.schemaVersion !== ARCADE_PROGRESSION_SCHEMA_VERSION ||
    candidate.ownerId !== expectedOwner ||
    typeof candidate.personalBests !== 'object' ||
    candidate.personalBests === null ||
    !Array.isArray(candidate.runHistory)
  ) {
    throw new Error('Invalid arcade progression schema or mismatched owner');
  }
  return candidate as ArcadeProgressionState;
}

export async function readArcadeProgression(
  ownerId: string,
  options: PersistenceOptions = {},
): Promise<PersistedArcadeProgressionResult> {
  const cleanOwner = requireArcadeOwner(ownerId);
  const storage = options.storage === undefined ? defaultBrowserStorage() : options.storage;

  if (!options.disableIndexedDb) {
    try {
      const db = await openArcadeIdb();
      const fromIdb = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const req = tx.objectStore(IDB_STORE_NAME).get(cleanOwner);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (fromIdb !== undefined) {
        const state = validateStoredState(fromIdb, cleanOwner);
        memoryStore.set(cleanOwner, state);
        return { state, backend: 'indexeddb', synced: state.lastSyncedAt !== null };
      }
      const fresh = createEmptyArcadeProgression(cleanOwner);
      return { state: fresh, backend: 'indexeddb', synced: false };
    } catch {
      // Fall through to localStorage fallback.
    }
  }

  if (storage) {
    try {
      const raw = storage.getItem(arcadeProgressionStorageKey(cleanOwner));
      if (raw !== null) {
        const parsed = validateStoredState(JSON.parse(raw), cleanOwner);
        memoryStore.set(cleanOwner, parsed);
        return { state: parsed, backend: 'localstorage', synced: parsed.lastSyncedAt !== null };
      }
      const fresh = memoryStore.get(cleanOwner) ?? createEmptyArcadeProgression(cleanOwner);
      return { state: fresh, backend: 'localstorage', synced: fresh.lastSyncedAt !== null };
    } catch {
      // Fall through to memory fallback.
    }
  }

  const mem = memoryStore.get(cleanOwner) ?? createEmptyArcadeProgression(cleanOwner);
  memoryStore.set(cleanOwner, mem);
  return { state: mem, backend: 'memory', synced: mem.lastSyncedAt !== null };
}

export async function writeArcadeProgression(
  state: ArcadeProgressionState,
  options: PersistenceOptions = {},
): Promise<PersistedArcadeProgressionResult> {
  const cleanOwner = requireArcadeOwner(state.ownerId);
  const validated = validateStoredState(state, cleanOwner);
  const storage = options.storage === undefined ? defaultBrowserStorage() : options.storage;

  memoryStore.set(cleanOwner, validated);

  // Mirror compact copy to localStorage when writable as resilient fallback.
  let wroteLocal = false;
  if (storage?.setItem) {
    try {
      storage.setItem(arcadeProgressionStorageKey(cleanOwner), JSON.stringify(validated));
      wroteLocal = true;
    } catch {
      wroteLocal = false;
    }
  }

  let backend: 'indexeddb' | 'localstorage' | 'memory' = wroteLocal ? 'localstorage' : 'memory';

  if (!options.disableIndexedDb) {
    try {
      const db = await openArcadeIdb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        tx.objectStore(IDB_STORE_NAME).put(validated);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      backend = 'indexeddb';
    } catch {
      // Fallback already persisted to localStorage or memoryStore above.
    }
  }

  if (options.syncAdapter) {
    try {
      const syncRes = await options.syncAdapter.push(cleanOwner, validated);
      const syncedState: ArcadeProgressionState = {
        ...validated,
        lastSyncedAt: syncRes.syncedAt,
      };
      memoryStore.set(cleanOwner, syncedState);
      if (storage?.setItem) {
        try {
          storage.setItem(arcadeProgressionStorageKey(cleanOwner), JSON.stringify(syncedState));
        } catch {
          // Keep in-memory synced timestamp.
        }
      }
      return { state: syncedState, backend, synced: true };
    } catch {
      return { state: validated, backend, synced: false };
    }
  }

  return { state: validated, backend, synced: validated.lastSyncedAt !== null };
}

export async function saveArcadeRun(
  ownerId: string,
  run: ArcadeRunSubmission,
  options: PersistenceOptions = {},
): Promise<RecordArcadeRunResult & { backend: 'indexeddb' | 'localstorage' | 'memory'; synced: boolean }> {
  const cleanOwner = requireArcadeOwner(ownerId);
  const current = await readArcadeProgression(cleanOwner, options);
  const recorded = recordArcadeRun(current.state, run);
  const persisted = await writeArcadeProgression(recorded.state, options);
  return {
    ...recorded,
    state: persisted.state,
    backend: persisted.backend,
    synced: persisted.synced,
  };
}

export async function syncArcadeProgression(
  ownerId: string,
  adapter: ArcadeProgressionSyncAdapter,
  options: Omit<PersistenceOptions, 'syncAdapter'> = {},
): Promise<PersistedArcadeProgressionResult> {
  const cleanOwner = requireArcadeOwner(ownerId);
  const local = await readArcadeProgression(cleanOwner, options);
  const remote = await adapter.pull(cleanOwner);
  const merged = remote ? mergeArcadeProgressionStates(local.state, remote) : local.state;
  return writeArcadeProgression(merged, { ...options, syncAdapter: adapter });
}

export async function clearArcadeProgression(
  ownerId: string,
  options: PersistenceOptions = {},
): Promise<void> {
  const cleanOwner = requireArcadeOwner(ownerId);
  const storage = options.storage === undefined ? defaultBrowserStorage() : options.storage;
  memoryStore.delete(cleanOwner);
  if (storage?.removeItem) {
    try {
      storage.removeItem(arcadeProgressionStorageKey(cleanOwner));
    } catch {
      // Continue clearing IndexedDB if available.
    }
  }
  if (!options.disableIndexedDb) {
    try {
      const db = await openArcadeIdb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        tx.objectStore(IDB_STORE_NAME).delete(cleanOwner);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore if IndexedDB is unavailable in environment.
    }
  }
}

export type PreferencesApiRequester = <T>(
  path: string,
  options?: ApiRequestOptions,
) => Promise<T>;

interface CloudPreferencesEnvelope {
  readonly ownerId: string;
  readonly preferences: Record<string, unknown>;
  readonly version: number;
  readonly conflict?: boolean;
}

const MAX_CLOUD_GHOST_SAMPLES = 2000;
const MAX_CLOUD_RUN_HISTORY = 120;

export function compactCloudArcadeProgression(
  state: ArcadeProgressionState,
): ArcadeProgressionState {
  const cleanOwner = requireArcadeOwner(state.ownerId);
  const compactGhosts: Record<string, ArcadeGhostReplay> = {};
  for (const [slot, ghost] of Object.entries(state.pbGhosts)) {
    compactGhosts[slot] =
      ghost.keystrokeLog.length > MAX_CLOUD_GHOST_SAMPLES
        ? { ...ghost, keystrokeLog: ghost.keystrokeLog.slice(0, MAX_CLOUD_GHOST_SAMPLES) }
        : ghost;
  }
  const compactHistory =
    state.runHistory.length > MAX_CLOUD_RUN_HISTORY
      ? state.runHistory.slice(-MAX_CLOUD_RUN_HISTORY)
      : state.runHistory;
  return {
    ...state,
    ownerId: cleanOwner,
    pbGhosts: compactGhosts,
    runHistory: compactHistory,
    dailyStreak: {
      ...state.dailyStreak,
      notificationsEnabled: false,
    },
  };
}

function parseRemoteArcadeProgression(
  envelope: CloudPreferencesEnvelope | null | undefined,
  expectedOwner: string,
): ArcadeProgressionState | null {
  if (!envelope || typeof envelope.preferences !== 'object' || envelope.preferences === null) {
    return null;
  }
  const raw = (envelope.preferences as Record<string, unknown>).arcadeProgression;
  if (!raw || typeof raw !== 'object') return null;
  try {
    const candidate = raw as Record<string, unknown>;
    return validateStoredState(
      {
        ...candidate,
        personalBests:
          candidate.personalBests && typeof candidate.personalBests === 'object' && !Array.isArray(candidate.personalBests)
            ? candidate.personalBests
            : {},
        pbGhosts:
          candidate.pbGhosts && typeof candidate.pbGhosts === 'object' && !Array.isArray(candidate.pbGhosts)
            ? candidate.pbGhosts
            : {},
        achievements:
          candidate.achievements && typeof candidate.achievements === 'object' && !Array.isArray(candidate.achievements)
            ? candidate.achievements
            : {},
        cosmeticPreferences:
          candidate.cosmeticPreferences && typeof candidate.cosmeticPreferences === 'object' && !Array.isArray(candidate.cosmeticPreferences)
            ? candidate.cosmeticPreferences
            : {},
      },
      expectedOwner,
    );
  } catch {
    return null;
  }
}

/**
 * §11 / Gate 8: Authenticated PHP backend sync adapter for arcade PBs, PB ghost replays,
 * Daily Gauntlet streak, and skill achievements via optimistic-locked `/preferences`.
 */
export function createBackendArcadeSyncAdapter(
  requestImpl: PreferencesApiRequester = apiRequest,
): ArcadeProgressionSyncAdapter {
  return {
    async pull(ownerId: string): Promise<ArcadeProgressionState | null> {
      const cleanOwner = requireArcadeOwner(ownerId);
      if (cleanOwner === 'guest') return null;
      const envelope = await requestImpl<CloudPreferencesEnvelope>('/preferences', {
        method: 'GET',
        expectedOwner: cleanOwner,
      });
      return parseRemoteArcadeProgression(envelope, cleanOwner);
    },

    async push(ownerId: string, state: ArcadeProgressionState): Promise<{ syncedAt: number }> {
      const cleanOwner = requireArcadeOwner(ownerId);
      const syncedAt = Date.now();
      if (cleanOwner === 'guest') return { syncedAt };

      const current = await requestImpl<CloudPreferencesEnvelope>('/preferences', {
        method: 'GET',
        expectedOwner: cleanOwner,
      });
      const remoteExisting = parseRemoteArcadeProgression(current, cleanOwner);
      const merged = remoteExisting
        ? mergeArcadeProgressionStates(state, remoteExisting)
        : state;
      const payload = compactCloudArcadeProgression({
        ...merged,
        ownerId: cleanOwner,
        lastSyncedAt: syncedAt,
      });

      const posted = await requestImpl<CloudPreferencesEnvelope>('/preferences', {
        method: 'POST',
        expectedOwner: cleanOwner,
        body: {
          expectedVersion: current.version,
          patch: { arcadeProgression: payload },
        },
      });

      if (posted.conflict) {
        const conflictRemote = parseRemoteArcadeProgression(posted, cleanOwner);
        const remerged = conflictRemote
          ? mergeArcadeProgressionStates(payload, conflictRemote)
          : payload;
        const retryPayload = compactCloudArcadeProgression({
          ...remerged,
          ownerId: cleanOwner,
          lastSyncedAt: Date.now(),
        });
        await requestImpl<CloudPreferencesEnvelope>('/preferences', {
          method: 'POST',
          expectedOwner: cleanOwner,
          body: {
            expectedVersion: posted.version,
            patch: { arcadeProgression: retryPayload },
          },
        });
      }

      return { syncedAt: Date.now() };
    },
  };
}

export async function clearBackendArcadeProgression(
  ownerId: string,
  requestImpl: PreferencesApiRequester = apiRequest,
): Promise<void> {
  const cleanOwner = requireArcadeOwner(ownerId);
  if (cleanOwner === 'guest') return;
  const current = await requestImpl<CloudPreferencesEnvelope>('/preferences', {
    method: 'GET',
    expectedOwner: cleanOwner,
  });
  if (!current?.preferences || !('arcadeProgression' in current.preferences)) return;
  await requestImpl<CloudPreferencesEnvelope>('/preferences', {
    method: 'POST',
    expectedOwner: cleanOwner,
    body: {
      expectedVersion: current.version,
      patch: { arcadeProgression: null },
    },
  });
}

export function defaultSignedInArcadeSyncAdapter(
  ownerId: string,
): ArcadeProgressionSyncAdapter | undefined {
  if (!isBackendConfigured || !ownerId || ownerId === 'guest') return undefined;
  return createBackendArcadeSyncAdapter();
}
