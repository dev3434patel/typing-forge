import { describe, expect, it } from 'vitest';
import { dailyRankedUsed } from '../daily-ranked';

const day = '2026-12-08';

describe('dailyRankedUsed', () => {
  it('ignores a practice run (local streak) when signed in online', () => {
    expect(dailyRankedUsed({ online: true, day, serverRankedDate: null, localLastCompletedDate: day })).toBe(false);
  });
  it('locks once the server board has your run for today', () => {
    expect(dailyRankedUsed({ online: true, day, serverRankedDate: day, localLastCompletedDate: null })).toBe(true);
  });
  it('does not carry yesterday\'s server run into today', () => {
    expect(dailyRankedUsed({ online: true, day, serverRankedDate: '2026-12-07', localLastCompletedDate: day })).toBe(false);
  });
  it('uses the local streak offline', () => {
    expect(dailyRankedUsed({ online: false, day, serverRankedDate: null, localLastCompletedDate: day })).toBe(true);
    expect(dailyRankedUsed({ online: false, day, serverRankedDate: null, localLastCompletedDate: '2026-12-07' })).toBe(false);
  });
});
