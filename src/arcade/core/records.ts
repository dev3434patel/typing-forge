import { utcDay } from './random';
import type { RunSummary } from './metrics';

/** Device-local records for the skill games. One store per workspace owner. */
export const GAMES_STORE_PREFIX = 'sparowtype.games.v2:';
/** Records from the arcade that these games replaced. Cleared with workspace data. */
export const LEGACY_ARCADE_PREFIX = 'sparowtype.arcade.v1:';

export interface BestRun {
  score: number;
  wpm: number;
  accuracy: number;
  bestCombo: number;
  at: string;
  /** Ghost Sprint only: correct characters at each 250 ms tick. */
  timeline?: number[];
}

export interface GameRecord {
  runs: number;
  seconds: number;
  best?: BestRun;
  lastScores: number[];
}

export interface GamesStore {
  version: 2;
  records: Record<string, GameRecord>;
  daily: { day: string; best: number; runs: number } | null;
  streak: { lastDay: string; days: number; longest: number } | null;
  sound: boolean;
}

export interface RunOutcome {
  isBest: boolean;
  previousBest: BestRun | null;
  record: GameRecord;
  streakDays: number;
  dailyBest: boolean;
}

const empty = (): GamesStore => ({ version: 2, records: {}, daily: null, streak: null, sound: false });
const keyFor = (owner: string) => GAMES_STORE_PREFIX + encodeURIComponent(owner || 'guest');

function storage(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function readGames(owner: string): GamesStore {
  const raw = storage()?.getItem(keyFor(owner));
  if (!raw) return empty();
  try {
    const parsed = JSON.parse(raw) as Partial<GamesStore>;
    if (parsed?.version !== 2 || typeof parsed.records !== 'object' || parsed.records === null) return empty();
    return { ...empty(), ...parsed, records: parsed.records } as GamesStore;
  } catch {
    return empty();
  }
}

function write(owner: string, store: GamesStore): void {
  try { storage()?.setItem(keyFor(owner), JSON.stringify(store)); } catch { /* storage full or blocked: keep playing */ }
}

export const recordKey = (gameId: string, variant: string) => `${gameId}:${variant}`;

export function bestFor(owner: string, gameId: string, variant: string): BestRun | null {
  return readGames(owner).records[recordKey(gameId, variant)]?.best ?? null;
}

const dayDiff = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/** Current play streak in days; 0 when the last play was before yesterday. */
export function activeStreak(store: GamesStore, today = utcDay()): number {
  if (!store.streak) return 0;
  return dayDiff(store.streak.lastDay, today) <= 1 ? store.streak.days : 0;
}

export function saveRun(
  owner: string,
  gameId: string,
  variant: string,
  score: number,
  summary: RunSummary,
  options: { daily?: boolean; timeline?: number[]; now?: number } = {},
): RunOutcome {
  const store = readGames(owner);
  const key = recordKey(gameId, variant);
  const previous = store.records[key] ?? { runs: 0, seconds: 0, lastScores: [] };
  const previousBest = previous.best ?? null;
  const counted = summary.keystrokes > 0;
  const isBest = counted && score > 0 && (!previousBest || score > previousBest.score);
  const at = new Date(options.now ?? Date.now()).toISOString();
  const record: GameRecord = {
    runs: previous.runs + 1,
    seconds: previous.seconds + summary.seconds,
    best: isBest
      ? { score, wpm: summary.wpm, accuracy: summary.accuracy, bestCombo: summary.bestCombo, at, ...(options.timeline ? { timeline: options.timeline } : {}) }
      : previousBest ?? undefined,
    lastScores: [...previous.lastScores, score].slice(-10),
  };
  store.records[key] = record;
  const today = utcDay(options.now);
  let dailyBest = false;
  if (options.daily) {
    const current = store.daily?.day === today ? store.daily : { day: today, best: 0, runs: 0 };
    dailyBest = score > current.best;
    store.daily = { day: today, best: Math.max(current.best, score), runs: current.runs + 1 };
  }
  if (counted) {
    const streak = store.streak;
    if (!streak) store.streak = { lastDay: today, days: 1, longest: 1 };
    else if (streak.lastDay !== today) {
      const days = dayDiff(streak.lastDay, today) === 1 ? streak.days + 1 : 1;
      store.streak = { lastDay: today, days, longest: Math.max(streak.longest, days) };
    }
  }
  write(owner, store);
  return { isBest, previousBest, record, streakDays: activeStreak(store, today), dailyBest };
}

export function setSound(owner: string, enabled: boolean): void {
  const store = readGames(owner);
  store.sound = enabled;
  write(owner, store);
}

export function exportGames(owner: string): GamesStore {
  return readGames(owner);
}

export function clearGames(owner: string): void {
  const store = storage();
  if (!store) return;
  store.removeItem(keyFor(owner));
  store.removeItem(LEGACY_ARCADE_PREFIX + encodeURIComponent(owner || 'guest'));
}
