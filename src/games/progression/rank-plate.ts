import { GAME_XP_DAILY_CAP, levelThreshold } from '@/domain/progression/catalog';
import { seasonTrack } from '@/domain/progression/season';
import type { Profile } from '@/domain/progression/types';

export interface RankPlateModel {
  level: number;
  title: string;
  xp: number;
  /** XP earned inside the current level, and the size of that level. */
  levelXp: number;
  levelSpan: number;
  /** 0..1 progress through the current level. */
  levelProgress: number;
  /** Arcade XP already earned today, and the daily cap it counts toward. */
  gameXpToday: number;
  gameXpCap: number;
  season: {
    tier: number;
    tiers: number;
    xp: number;
    nextThreshold: number | null;
    /** 0..1 progress from the last unlocked tier to the next one. */
    progress: number;
    end: string;
    daysLeft: number;
  };
  verified: boolean;
}

function dayIndex(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/**
 * Everything the arcade rank plate shows, derived from the same progression profile the
 * Progression page uses. No separate arcade XP economy exists: game runs already add
 * `kind: 'game'` facts (at 0.4x XP), so this only reads.
 */
export function rankPlateModel(profile: Pick<Profile, 'xp' | 'level' | 'title' | 'weeklyXp' | 'verification' | 'gameXp'>, today: string): RankPlateModel {
  const floor = levelThreshold(profile.level);
  const ceiling = levelThreshold(profile.level + 1);
  const levelSpan = Math.max(1, ceiling - floor);
  const levelXp = Math.max(0, Math.min(levelSpan, profile.xp - floor));
  const track = seasonTrack(profile, today);
  const unlocked = track.tiers.filter((tier) => tier.unlocked).length;
  const next = track.tiers[unlocked] ?? null;
  const previousThreshold = unlocked > 0 ? track.tiers[unlocked - 1].threshold : 0;
  const seasonProgress = next
    ? Math.max(0, Math.min(1, (track.xp - previousThreshold) / (next.threshold - previousThreshold)))
    : 1;
  const rawToday = profile.gameXp?.[today] ?? 0;
  const gameXpToday = Number.isFinite(rawToday) ? Math.max(0, Math.min(GAME_XP_DAILY_CAP, rawToday)) : 0;
  return {
    level: profile.level,
    title: profile.title,
    xp: profile.xp,
    levelXp,
    levelSpan,
    levelProgress: levelXp / levelSpan,
    gameXpToday,
    gameXpCap: GAME_XP_DAILY_CAP,
    season: {
      tier: unlocked,
      tiers: track.tiers.length,
      xp: track.xp,
      nextThreshold: next?.threshold ?? null,
      progress: seasonProgress,
      end: track.end,
      daysLeft: Math.max(0, dayIndex(track.end) - dayIndex(today) + 1),
    },
    verified: profile.verification === 'server-verified',
  };
}
