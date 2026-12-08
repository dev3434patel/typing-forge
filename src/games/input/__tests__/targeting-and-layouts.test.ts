import { describe, expect, it } from 'vitest';
import { ArcadeMachine } from '../../engine/arcade-machine';
import { EntityPool } from '../../engine/entities';
import {
  GAME_LAYOUT_IDS,
  areCharsPhysicallyAdjacent,
  inferLayoutFromMap,
} from '../layouts';

function makeGame(
  seed: string,
  options: Partial<ConstructorParameters<typeof ArcadeMachine>[0]> = {},
) {
  let now = 0;
  const game = new ArcadeMachine({
    gameId: 'word-invaders',
    difficulty: 'normal',
    variant: 'endless',
    seed,
    owner: 'guest',
    sessionId: `target-${seed}`,
    now: () => now,
    wallNow: () => 1_700_000_000_000 + now,
    ...options,
  });
  game.start();
  return {
    game,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('Phase 1 — Targeting (§4.3), Per-mode Backspace (§4.4) & 8 Keyboard Layouts (§4.6)', () => {
  it('ships all 8 layout maps and detects layouts from KeyboardLayoutMap', () => {
    expect(GAME_LAYOUT_IDS).toEqual([
      'qwerty',
      'qwerty-uk',
      'qwertz',
      'azerty',
      'dvorak',
      'colemak',
      'colemak-dh',
      'workman',
    ]);
    // QWERTY 'q' and 'w' are adjacent; on Dvorak 'q' (KeyX) and 'w' (Comma) are far apart
    expect(areCharsPhysicallyAdjacent('q', 'w', 'qwerty')).toBe(true);
    expect(areCharsPhysicallyAdjacent('q', 'w', 'dvorak')).toBe(false);
    // AZERTY 'a' (KeyQ) and 'z' (KeyW) are adjacent
    expect(areCharsPhysicallyAdjacent('a', 'z', 'azerty')).toBe(true);

    const fakeAzerty = {
      get: (code: string) => ({ KeyQ: 'a', KeyW: 'z', KeyA: 'q' } as Record<string, string>)[code],
    };
    expect(inferLayoutFromMap(fakeAzerty)).toBe('azerty');
  });

  it('breaks ties by time-to-impact rather than raw pixel Y', () => {
    const pool = new EntityPool(8);
    const slowTank = pool.spawn('starlight', 0.3, 0, 0.02, 0, 'tank')!;
    slowTank.y = 0.55; // remaining = 0.40, speed = 0.02 -> TTI = 20s
    const fastRunner = pool.spawn('sun', 0.7, 1, 0.08, 0, 'runner')!;
    fastRunner.y = 0.45; // lower Y on screen, but remaining = 0.50, speed = 0.08 -> TTI = 6.25s!

    expect(pool.target('s')?.id).toBe(fastRunner.id);
  });

  it('releases lock mid-word keeping typed progress on that target and re-locks on the remaining letter', () => {
    const { game, advance } = makeGame('lock-keep');
    game.pool.clear();
    const target = game.pool.spawn('signal', 0.5, 1, 0.02, 0)!;
    const distraction = game.pool.spawn('calm', 0.3, 0, 0.02, 0)!;

    advance(100);
    game.handleIntent({ kind: 'char', char: 's', code: 'KeyS', t: 100, source: 'key' });
    game.handleIntent({ kind: 'char', char: 'i', code: 'KeyI', t: 140, source: 'key' });
    expect(game.lockedId).toBe(target.id);

    // Release lock mid-word -> preserves 'si' (typedProgress = 2), resets combo
    game.handleIntent({ kind: 'special', action: 'release-lock', t: 180 });
    expect(game.lockedId).toBeNull();
    expect(target.typedProgress).toBe(2);

    // Finish 'calm' in the meantime
    for (const ch of 'calm') {
      advance(40);
      game.handleIntent({ kind: 'char', char: ch, code: null, t: 200, source: 'key' });
    }
    expect(game.pool.get(distraction.id)).toBeUndefined();

    // Now re-lock 'signal' using its FIRST REMAINING LETTER ('g', NOT 's'!)
    advance(40);
    game.handleIntent({ kind: 'char', char: 'g', code: 'KeyG', t: 400, source: 'key' });
    expect(game.lockedId).toBe(target.id);
    for (const ch of 'nal') {
      advance(40);
      game.handleIntent({ kind: 'char', char: ch, code: null, t: 450, source: 'key' });
    }
    expect(game.words).toBe(2);
    expect(game.finish().session.metrics.inputAccuracy).toBe(100);
  });

  it('matches case-insensitively by default (Caps Lock run = 0 errors) and enforces case when caseSensitive is true', () => {
    const insensitive = makeGame('caps-ok', { caseSensitive: false });
    const word1 = insensitive.game.pool.nearest()!.word;
    for (const ch of word1.toUpperCase()) {
      insensitive.advance(50);
      insensitive.game.handleIntent({ kind: 'char', char: ch, code: null, t: 50, source: 'key' });
    }
    expect(insensitive.game.words).toBe(1);
    expect(insensitive.game.finish().session.metrics.inputAccuracy).toBe(100);

    const sensitive = makeGame('caps-strict', { caseSensitive: true });
    const word2 = sensitive.game.pool.nearest()!.word;
    sensitive.advance(50);
    sensitive.game.handleIntent({ kind: 'char', char: word2[0].toUpperCase(), code: null, t: 50, source: 'key' });
    expect(sensitive.game.lockedId).toBeNull();
    expect(sensitive.game.strayCount).toBe(1);
  });

  it('enforces Rhythm Typing backspace-disabled policy and Word Invaders EMP without altering accuracy', () => {
    const rhythm = makeGame('rhythm-bs', { gameId: 'rhythm-typing' });
    const rWord = rhythm.game.pool.nearest()!.word;
    rhythm.advance(50);
    rhythm.game.handleIntent({ kind: 'char', char: rWord[0], code: null, t: 50, source: 'key' });
    rhythm.game.handleIntent({ kind: 'backspace', t: 80 });
    // Backspace is disabled in Rhythm Typing -> draft retains first letter
    expect(rhythm.game.bridge.draft).toBe(rWord[0]);

    const invaders = makeGame('emp-test', { gameId: 'word-invaders' });
    const firstWord = invaders.game.pool.nearest()!.word;
    invaders.advance(50);
    for (const ch of firstWord) {
      invaders.game.handleIntent({ kind: 'char', char: ch, code: null, t: 50, source: 'key' });
    }
    // Spawn extra enemies past y = 0.12 and fire EMP via Enter intent
    const extra = invaders.game.pool.spawn('cloud', 0.4, 1, 0.02, 50)!;
    extra.y = 0.35;
    const attemptsBefore = invaders.game.bridge.snapshot().metrics.insertionAttempts;
    invaders.game.handleIntent({ kind: 'special', action: 'emp', t: 100 });
    expect(invaders.game.empsUsed).toBe(1);
    expect(invaders.game.empCharges).toBe(2);
    expect(invaders.game.pool.get(extra.id)).toBeUndefined();
    expect(invaders.game.bridge.snapshot().metrics.insertionAttempts).toBe(attemptsBefore);
  });

  it('guarantees unique first letters across 10,000 Normal seeds and zero ambiguous target locks', () => {
    for (let i = 1; i <= 10_000; i++) {
      const { game, advance } = makeGame(`seed-${i}`, {
        mobile: i % 2 === 0,
        keyboardLayout: GAME_LAYOUT_IDS[i % GAME_LAYOUT_IDS.length],
      });
      // Advance simulation to spawn up to 5 simultaneous active enemies
      game.edit(0, 0, game.pool.nearest()!.word[0]);
      game.releaseLock();
      for (let step = 0; step < 4; step++) {
        advance(5000);
        game.step(16);
      }
      const active = game.pool.slots.filter((e) => e.active);
      const firstLetters = active.map((e) => e.word[e.typedProgress ?? 0].toLowerCase());
      // Normal difficulty: all simultaneously live enemies have unique remaining first letters
      expect(new Set(firstLetters).size).toBe(firstLetters.length);
      // Every active enemy's remaining first letter deterministically locks a valid active entity
      for (const ch of firstLetters) {
        const chosen = game.pool.target(ch);
        expect(chosen).toBeDefined();
      }
    }
  }, 30_000);
});
