import { formatAccuracyDisplay } from '@/domain/metrics/canonical';
import { learningEvidenceFromResult } from '@/lib/learning-evidence';
import type { KeyboardHeatmap } from '@/lib/live-keyboard';
import type { Difficulty, GameEvidence, GameId } from '../engine/types';

/**
 * §6.2, §10 & §13 — Game-World Presentation Copy, Grade Formula & Results Guard Helpers
 *
 * Copy rules (§6.2 & §10):
 * - Concrete game-world verbs and telemetry nouns ("Intercept descending carriers", "Hold thermal clearance").
 * - Zero motivational filler, zero stock slogans, zero emoji icons.
 */

export interface GamePresentationSpec {
  readonly genre: string;
  readonly goal: string;
  readonly openingTarget: string;
  readonly tutorialSteps: readonly [string, string, string];
}

export const GAME_PRESENTATION: Readonly<Record<GameId, GamePresentationSpec>> = {
  'word-invaders': {
    genre: 'Vector interceptor',
    goal: 'Lock descending threats on first letter. Hold perimeter integrity.',
    openingTarget: 'Clear Wave 3 · 95.0% accuracy',
    tutorialSteps: [
      'Type any live ship’s first letter to lock the nearest threat.',
      'Finish the locked word to fire. Backspace on an empty lock releases it.',
      'Press Enter to discharge EMP (3 charges; zero WPM credit).',
    ],
  },
  'ghost-gp': {
    genre: 'Telemetry circuit',
    goal: 'Advance strictly on clean text. Fix errors with Backspace.',
    openingTarget: 'Finish clean · 96.0% accuracy',
    tutorialSteps: [
      'Type the circuit passage word by word; cars advance on credited letters only.',
      'Mistakes stall pace — press Backspace to clear red characters.',
      'Race your saved PB ghost or calibrated pace bots to the finish line.',
    ],
  },
  'daily-gauntlet': {
    genre: 'UTC 3-stage trial',
    goal: 'One shared UTC seed across accuracy, speed, and survival stages.',
    openingTarget: 'Complete all 3 stages · 95.0% accuracy',
    tutorialSteps: [
      'Every player receives the identical UTC passage sequence today.',
      'Progress moves through Stage 1 Accuracy, Stage 2 Speed, Stage 3 Survival.',
      'Backspace fixes errors; first Ranked run records your daily mark.',
    ],
  },
  'rhythm-typing': {
    genre: 'Audio-synced pulse',
    goal: 'Finish each word on the beat marker. Visual staves match audio.',
    openingTarget: 'Hold 15 beat streak · 95.0% accuracy',
    tutorialSteps: [
      'Watch the beat ring and horizontal staves converge at the center line.',
      'Complete the final letter on the pulse: ±45ms Exact, ±90ms Great, ±135ms Good.',
      'Backspace is disabled; use Calibrate Offset if audio feels early or late.',
    ],
  },
  'key-tower': {
    genre: '3-lane bastion',
    goal: 'Clear lane creeps for scrap. Type lane1, lane2, or lane3 between waves.',
    openingTarget: 'Hold 3 lanes to Wave 4 · 94.0% accuracy',
    tutorialSteps: [
      'Type a creep’s first letter to lock its lane turret onto that target.',
      'Runners sprint, shielded tanks absorb hits, splitters divide on clear.',
      'Between waves, type lane1, lane2, lane3, or ready without touching the mouse.',
    ],
  },
  'snake-words': {
    genre: 'Lattice pathfinder',
    goal: 'Complete the beacon word to steer along a clear vector route.',
    openingTarget: 'Reach length 12 · 96.0% accuracy',
    tutorialSteps: [
      'No arrow keys needed — type the food beacon’s word to steer toward it.',
      'Each collected beacon lengthens the hull and raises grid velocity.',
      'Food labels stay above the grid so your next word is never occluded.',
    ],
  },
  'lava-rise': {
    genre: 'Vertical ascent',
    goal: 'Type each ledge word to climb. Clean streaks charge the heat shield.',
    openingTarget: 'Climb 15 ledges · 95.0% accuracy',
    tutorialSteps: [
      'Complete the active ledge word to step upward; next 3 ledges stay in sight.',
      'Sustained accuracy charges the heat shield and slows thermal rise.',
      'Missed keys accelerate the lava line — keep a steady cadence.',
    ],
  },
  'boss-duel': {
    genre: '3-phase phrase combat',
    goal: 'Read 1-second attack telegraphs. Counter phrases above 95% accuracy.',
    openingTarget: 'Outpace boss baseline · 95.0% accuracy',
    tutorialSteps: [
      'Watch the top telegraph banner 1.0s before each boss phase mechanic.',
      'Counter normal phrases with Backspace; glitch phrases lock Backspace.',
      'Finish 90 seconds ahead of boss progress at 95.0% or higher accuracy.',
    ],
  },
};

/** §10: Ignore keyboard shortcuts for the first 400 ms after Results appear. */
export const RESULTS_KEYBOARD_GUARD_MS = 400;

export function isResultsKeyboardGuardActive(
  resultsMountedAtMs: number,
  nowMs: number,
  guardMs = RESULTS_KEYBOARD_GUARD_MS,
): boolean {
  if (!Number.isFinite(resultsMountedAtMs) || !Number.isFinite(nowMs)) return false;
  return Math.max(0, nowMs - resultsMountedAtMs) < guardMs;
}

export type ArcadeGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface ArcadeGradeInput {
  readonly accuracy: number | null;
  readonly netWpm: number | null;
  readonly difficulty?: Difficulty;
  readonly targetWpm?: number;
  readonly completedWords: number;
  readonly insertionAttempts: number;
}

export interface ArcadeGradeEvaluation {
  readonly grade: ArcadeGrade;
  readonly targetWpm: number;
  readonly paceRatio: number;
  readonly formulaSummary: string;
}

export const DIFFICULTY_TARGET_WPM: Readonly<Record<Difficulty, number>> = {
  easy: 35,
  normal: 45,
  hard: 60,
};

/**
 * §10.1 Documented Grade Formula (`S` / `A` / `B` / `C` / `D`):
 *
 * Accuracy gates every tier first so sloppy speed cannot earn top grades:
 * - `S`: keystroke accuracy >= 98.0%, net WPM >= 1.15x target pace, >= 3 words completed
 * - `A`: keystroke accuracy >= 95.0%, net WPM >= 0.90x target pace (or >= 2 words on sub-2s sprint)
 * - `B`: keystroke accuracy >= 90.0%, net WPM >= 0.65x target pace (or >= 1 word on sub-2s sprint)
 * - `C`: keystroke accuracy >= 80.0%
 * - `D`: keystroke accuracy < 80.0% or 0 character attempts
 */
export function computeArcadeGrade(input: ArcadeGradeInput): ArcadeGradeEvaluation {
  const baseTarget =
    input.targetWpm !== undefined && Number.isFinite(input.targetWpm) && input.targetWpm >= 15
      ? input.targetWpm
      : DIFFICULTY_TARGET_WPM[input.difficulty ?? 'normal'];

  const formulaSummary = `S: ≥98.0% acc & ≥${Math.round(baseTarget * 1.15)} WPM · A: ≥95.0% & ≥${Math.round(baseTarget * 0.9)} WPM · B: ≥90.0% · C: ≥80.0%`;

  if (
    input.insertionAttempts <= 0 ||
    input.accuracy === null ||
    !Number.isFinite(input.accuracy)
  ) {
    return { grade: 'D', targetWpm: baseTarget, paceRatio: 0, formulaSummary };
  }

  const acc = input.accuracy;
  const wpm = input.netWpm !== null && Number.isFinite(input.netWpm) ? input.netWpm : null;
  const paceRatio = wpm !== null ? Math.round((wpm / baseTarget) * 100) / 100 : 0;

  if (acc >= 98.0 && wpm !== null && wpm >= baseTarget * 1.15 && input.completedWords >= 3) {
    return { grade: 'S', targetWpm: baseTarget, paceRatio, formulaSummary };
  }
  if (acc >= 95.0 && (wpm !== null ? wpm >= baseTarget * 0.9 : input.completedWords >= 2)) {
    return { grade: 'A', targetWpm: baseTarget, paceRatio, formulaSummary };
  }
  if (acc >= 90.0 && (wpm !== null ? wpm >= baseTarget * 0.65 : input.completedWords >= 1)) {
    return { grade: 'B', targetWpm: baseTarget, paceRatio, formulaSummary };
  }
  if (acc >= 80.0) {
    return { grade: 'C', targetWpm: baseTarget, paceRatio, formulaSummary };
  }
  return { grade: 'D', targetWpm: baseTarget, paceRatio, formulaSummary };
}

/**
 * Formats headline accuracy using `formatAccuracyDisplay` (§5.2: never rounds `< 100` such as
 * `99.95` up to `100%`) while preserving `'100.0%'` when every attempt was genuinely error-free.
 */
export function formatArcadeResultAccuracy(
  accuracy: number | null,
  allCorrect: boolean,
): string {
  const canonical = formatAccuracyDisplay(accuracy, { allCorrect });
  if (canonical === '100%') return '100.0%';
  return canonical;
}

export function formatRelativePlayedAt(finishedAtMs: number | null | undefined, nowMs: number): string {
  if (!finishedAtMs || !Number.isFinite(finishedAtMs) || finishedAtMs <= 0) return 'Unplayed';
  const diffMs = Math.max(0, nowMs - finishedAtMs);
  const dayMs = 86_400_000;
  if (diffMs < 3_600_000) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return diffMs < 60_000 ? 'Just now' : `${mins}m ago`;
  }
  if (diffMs < dayMs) {
    return `${Math.floor(diffMs / 3_600_000)}h ago`;
  }
  const days = Math.floor(diffMs / dayMs);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(finishedAtMs).toISOString().slice(0, 10);
}

export interface WeakKeyEntry {
  readonly key: string;
  readonly attempts: number;
  readonly errors: number;
  readonly errorRate: number;
  readonly accuracy: number;
  readonly medianLatencyMs: number | null;
}

export interface ExtractedKeyTelemetry {
  readonly weakestKeys: readonly WeakKeyEntry[];
  readonly heatmap: KeyboardHeatmap;
  readonly focusKeys: readonly string[];
  readonly learnHref: string;
}

export function buildLearnFocusHref(keys: readonly string[]): string {
  const cleaned = keys
    .map((k) => k.normalize('NFC').trim().toLowerCase())
    .filter((k) => k.length > 0 && k !== ' ')
    .slice(0, 5);
  if (cleaned.length === 0) return '/learn';
  const joined = cleaned.join(',');
  const encoded = encodeURIComponent(joined);
  return `/learn?focusKeys=${encoded}&keys=${encoded}`;
}

/**
 * Extracts per-key heatmap and the 5 weakest keys from `GameEvidence.keyStats`,
 * falling back to canonical `SessionResult` character attempts when `keyStats` is absent.
 */
export function extractWeakestKeysAndHeatmap(
  evidence: GameEvidence,
  fallbackWeakKeys: readonly string[] = [],
): ExtractedKeyTelemetry {
  const aggregated = new Map<
    string,
    { attempts: number; errors: number; medianLatencyMs: number | null }
  >();

  if (evidence.keyStats && Object.keys(evidence.keyStats).length > 0) {
    for (const [rawKey, stat] of Object.entries(evidence.keyStats)) {
      const key = rawKey.normalize('NFC').trim();
      if (!key || stat.attempts <= 0) continue;
      aggregated.set(key, {
        attempts: stat.attempts,
        errors: Math.max(0, Math.min(stat.attempts, stat.errors)),
        medianLatencyMs: stat.medianLatencyMs ?? null,
      });
    }
  } else {
    try {
      const learning = learningEvidenceFromResult(evidence.session);
      for (const attempt of learning.attempts) {
        const expected = attempt.expected.normalize('NFC').trim().toLowerCase();
        if (!expected || expected === ' ') continue;
        const prev = aggregated.get(expected) ?? {
          attempts: 0,
          errors: 0,
          medianLatencyMs: null,
        };
        aggregated.set(expected, {
          attempts: prev.attempts + 1,
          errors: prev.errors + (attempt.correct ? 0 : 1),
          medianLatencyMs: prev.medianLatencyMs,
        });
      }
    } catch {
      // Session may have 0 attempts; leave aggregated empty.
    }
  }

  const heatmap: Record<string, { attempts: number; errors: number; errorRate: number }> = {};
  const entries: WeakKeyEntry[] = [];

  for (const [key, stat] of aggregated.entries()) {
    const errorRate = stat.attempts > 0 ? stat.errors / stat.attempts : 0;
    const accuracy = Math.round((1 - errorRate) * 1000) / 10;
    heatmap[key] = {
      attempts: stat.attempts,
      errors: stat.errors,
      errorRate,
    };
    const displayKey = key.startsWith('Key') && key.length === 4 ? key.slice(3).toLowerCase() : key.toLowerCase();
    if (displayKey.length === 1 && /[a-z0-9]/i.test(displayKey)) {
      entries.push({
        key: displayKey,
        attempts: stat.attempts,
        errors: stat.errors,
        errorRate,
        accuracy,
        medianLatencyMs: stat.medianLatencyMs,
      });
    }
  }

  // Deduplicate display keys if keyStats was keyed by physical KeyCode + char
  const mergedByChar = new Map<string, WeakKeyEntry>();
  for (const entry of entries) {
    const existing = mergedByChar.get(entry.key);
    if (!existing) {
      mergedByChar.set(entry.key, entry);
    } else {
      const totalAttempts = existing.attempts + entry.attempts;
      const totalErrors = existing.errors + entry.errors;
      const rate = totalAttempts > 0 ? totalErrors / totalAttempts : 0;
      mergedByChar.set(entry.key, {
        key: entry.key,
        attempts: totalAttempts,
        errors: totalErrors,
        errorRate: rate,
        accuracy: Math.round((1 - rate) * 1000) / 10,
        medianLatencyMs: existing.medianLatencyMs ?? entry.medianLatencyMs,
      });
    }
  }

  const weakestKeys = [...mergedByChar.values()]
    .sort(
      (a, b) =>
        b.errorRate - a.errorRate ||
        b.errors - a.errors ||
        (b.medianLatencyMs ?? 0) - (a.medianLatencyMs ?? 0) ||
        a.key.localeCompare(b.key),
    )
    .slice(0, 5);

  const errorFocus = weakestKeys.filter((k) => k.errors > 0).map((k) => k.key);
  const focusKeys =
    errorFocus.length > 0
      ? errorFocus
      : weakestKeys.length > 0
        ? weakestKeys.slice(0, 3).map((k) => k.key)
        : fallbackWeakKeys.slice(0, 3);

  return {
    weakestKeys,
    heatmap,
    focusKeys,
    learnHref: buildLearnFocusHref(focusKeys),
  };
}

// ---------------------------------------------------------------------------
// §8 & §10 — First-Play 20s Tutorial & Rhythm Audio Offset Pure Helpers
// ---------------------------------------------------------------------------

export const TUTORIAL_DURATION_MS = 20_000;
export const TUTORIAL_STORAGE_PREFIX = 'sparowtype.arcade.tutorial.v1:';

export interface SimpleStorageLike {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
}

function defaultBrowserStorage(): SimpleStorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function tutorialStorageKey(owner: string): string {
  const safeOwner = owner.trim() || 'guest';
  return `${TUTORIAL_STORAGE_PREFIX}${encodeURIComponent(safeOwner)}`;
}

export function hasCompletedTutorial(
  owner: string,
  gameId: GameId,
  storage: SimpleStorageLike | null = defaultBrowserStorage(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(tutorialStorageKey(owner));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed?.[gameId] === true;
  } catch {
    return false;
  }
}

export function markTutorialCompleted(
  owner: string,
  gameId: GameId,
  storage: SimpleStorageLike | null = defaultBrowserStorage(),
): void {
  if (!storage?.setItem) return;
  try {
    const key = tutorialStorageKey(owner);
    const raw = storage.getItem(key);
    const prev = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    const next = { ...(typeof prev === 'object' && prev !== null ? prev : {}), [gameId]: true };
    storage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors; tutorial remains dismissible in memory.
  }
}

export function resolveTutorialStepIndex(
  elapsedMs: number,
  locked: boolean,
  wordsCompleted: number,
): 0 | 1 | 2 {
  if (wordsCompleted >= 1 || elapsedMs >= 13_400) return 2;
  if (locked || elapsedMs >= 6_700) return 1;
  return 0;
}

export const RHYTHM_OFFSET_STORAGE_KEY = 'sparowtype.arcade.rhythm-offset.v1';
export const MIN_RHYTHM_OFFSET_MS = -200;
export const MAX_RHYTHM_OFFSET_MS = 200;
export const CALIBRATION_BPM = 110;
export const CALIBRATION_BEAT_SEC = 60 / CALIBRATION_BPM;
export const REQUIRED_CALIBRATION_TAPS = 8;

export function clampRhythmOffsetMs(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(MIN_RHYTHM_OFFSET_MS, Math.min(MAX_RHYTHM_OFFSET_MS, Math.round(value)));
}

export function readRhythmOffsetMs(
  storage: SimpleStorageLike | null = defaultBrowserStorage(),
): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(RHYTHM_OFFSET_STORAGE_KEY);
    if (raw === null) return 0;
    return clampRhythmOffsetMs(Number.parseFloat(raw));
  } catch {
    return 0;
  }
}

export function writeRhythmOffsetMs(
  offsetMs: number,
  storage: SimpleStorageLike | null = defaultBrowserStorage(),
): number {
  const clamped = clampRhythmOffsetMs(offsetMs);
  try {
    storage?.setItem?.(RHYTHM_OFFSET_STORAGE_KEY, String(clamped));
  } catch {
    // Keep calibrated value active in memory if browser storage is restricted.
  }
  return clamped;
}

export function computeBeatTapDeltaMs(
  tapAudioTimeSec: number,
  originAudioTimeSec: number,
  beatSec = CALIBRATION_BEAT_SEC,
): number {
  if (!Number.isFinite(tapAudioTimeSec) || !Number.isFinite(originAudioTimeSec) || beatSec <= 0) {
    return 0;
  }
  const elapsedBeats = (tapAudioTimeSec - originAudioTimeSec) / beatSec;
  const nearestBeatIndex = Math.round(elapsedBeats);
  const nearestBeatTimeSec = originAudioTimeSec + nearestBeatIndex * beatSec;
  return (tapAudioTimeSec - nearestBeatTimeSec) * 1000;
}

export function summarizeCalibrationTaps(deltasMs: readonly number[]): number {
  if (deltasMs.length === 0) return 0;
  const sorted = [...deltasMs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return clampRhythmOffsetMs(median);
}
