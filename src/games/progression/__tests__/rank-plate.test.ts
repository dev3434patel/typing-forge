import { describe, expect, it } from 'vitest';
import { levelThreshold } from '@/domain/progression/catalog';
import { GAME_XP_DAILY_CAP, emptyProfile } from '@/domain/progression/engine';
import { seasonForDate } from '@/domain/progression/season';
import { rankPlateModel } from '../rank-plate';

const today = '2026-12-09';

describe('rankPlateModel', () => {
  it('starts a new profile at level 1, tier 0 and no arcade XP', () => {
    const model = rankPlateModel(emptyProfile('guest'), today);
    expect(model).toMatchObject({ level: 1, levelXp: 0, levelSpan: levelThreshold(2), levelProgress: 0, gameXpToday: 0, gameXpCap: GAME_XP_DAILY_CAP, verified: false });
    expect(model.season).toMatchObject({ tier: 0, tiers: 30, xp: 0, nextThreshold: 500, progress: 0, end: seasonForDate(today).end });
  });

  it('places XP inside the current level span', () => {
    const level = 4;
    const xp = levelThreshold(level) + 37;
    const model = rankPlateModel({ ...emptyProfile('guest'), xp, level, title: 'Tracker' }, today);
    expect(model.levelXp).toBe(37);
    expect(model.levelSpan).toBe(levelThreshold(level + 1) - levelThreshold(level));
    expect(model.levelProgress).toBeCloseTo(37 / model.levelSpan, 10);
  });

  it('measures season progress between the last unlocked tier and the next', () => {
    const week = seasonForDate(today).weeks[0];
    const model = rankPlateModel({ ...emptyProfile('guest'), weeklyXp: { [week]: 1250 } }, today);
    expect(model.season.tier).toBe(2);
    expect(model.season.nextThreshold).toBe(1500);
    expect(model.season.progress).toBeCloseTo(0.5, 10);
  });

  it('reports every tier unlocked at the top of the track', () => {
    const week = seasonForDate(today).weeks[1];
    const model = rankPlateModel({ ...emptyProfile('guest'), weeklyXp: { [week]: 99_999 } }, today);
    expect(model.season).toMatchObject({ tier: 30, nextThreshold: null, progress: 1 });
  });

  it('reads only today’s arcade XP and clamps bad values', () => {
    expect(rankPlateModel({ ...emptyProfile('guest'), gameXp: { [today]: 420, '2026-12-08': 900 } }, today).gameXpToday).toBe(420);
    expect(rankPlateModel({ ...emptyProfile('guest'), gameXp: { [today]: 1e9 } }, today).gameXpToday).toBe(GAME_XP_DAILY_CAP);
    expect(rankPlateModel({ ...emptyProfile('guest'), gameXp: { [today]: Number.NaN } }, today).gameXpToday).toBe(0);
  });

  it('counts the final day of the season as one day left', () => {
    const { end } = seasonForDate(today);
    expect(rankPlateModel(emptyProfile('guest'), end).season.daysLeft).toBe(1);
  });
});
