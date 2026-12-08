import { describe, expect, it } from 'vitest';
import { ArcadeMachine } from '../arcade-machine';

describe('ArcadeMachine live-target floor', () => {
  it('tops the playfield back up quickly after a fast typist clears it', () => {
    let now = 0;
    const game = new ArcadeMachine({
      gameId: 'word-invaders', difficulty: 'normal', variant: 'endless', seed: 'floor', owner: 'guest',
      sessionId: 'floor', medianWpm: 35, now: () => now, wallNow: () => 1_700_000_000_000 + now,
    });
    game.start();
    // Clear everything on screen, twice over, as a very fast typist would.
    for (let round = 0; round < 6; round++) {
      let target = game.pool.nearest();
      while (target) {
        now += 50;
        game.edit(0, 0, target.word);
        target = game.pool.nearest();
      }
      expect(game.pool.count).toBe(0);
      // Within ~0.7 s of game time something new is on screen again.
      for (let t = 0; t < 700 && game.pool.count === 0; t += 16) {
        now += 16;
        game.step(16);
      }
      expect(game.pool.count).toBeGreaterThan(0);
    }
  });
});
