import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from '../core/audio';
import { Effects } from '../core/fx';
import { RunStats, comboMultiplier } from '../core/metrics';
import { createRng, utcDay } from '../core/random';
import { activeStreak, bestFor, clearGames, readGames, saveRun } from '../core/records';
import { TextTape } from '../core/tape';
import { pickWord, wordStream } from '../core/words';
import { createGame, GAMES } from '../catalog';
import type { GameContext, GameId } from '../games/types';

const context = (id: GameId, variant: string, overrides: Partial<GameContext> = {}): GameContext => {
  const rng = createRng(`test:${id}`);
  return { width: 900, height: 700, rng, fx: new Effects(rng, true), audio: new GameAudio(), stats: new RunStats(), focus: [], variant, reduced: true, demo: false, best: null, ...overrides };
};

const summary = (overrides = {}) => ({ wpm: 60, accuracy: 98, consistency: 80, correct: 100, errors: 2, keystrokes: 102, bestCombo: 40, seconds: 20, ...overrides });

describe('run statistics', () => {
  it('measures WPM from correct characters with the first keystroke excluded', () => {
    const stats = new RunStats();
    // 61 correct keys, one every 200 ms: 60 intervals in 12 s => 60 / 12 * 12 = 60 wpm
    for (let index = 0; index <= 60; index++) stats.hit(index * 200);
    expect(stats.wpm()).toBeCloseTo(60, 5);
    expect(stats.accuracy()).toBe(1);
  });

  it('counts wrong keys against accuracy and resets the combo', () => {
    const stats = new RunStats();
    stats.hit(0); stats.hit(100); stats.hit(200); stats.miss();
    expect(stats.accuracy()).toBeCloseTo(0.75);
    expect(stats.combo).toBe(0);
    expect(stats.bestCombo).toBe(3);
  });

  it('keeps live WPM silent for the first two seconds', () => {
    const stats = new RunStats();
    for (let index = 0; index < 10; index++) stats.hit(index * 100);
    expect(stats.liveWpm(1500)).toBe(0);
    expect(stats.liveWpm(2500)).toBeGreaterThan(0);
  });

  it('scores an even pace as more consistent than a bursty one', () => {
    const even = new RunStats();
    const bursty = new RunStats();
    for (let second = 0; second < 8; second++) {
      for (let key = 0; key < 5; key++) even.hit(second * 1000 + key * 200);
      const count = second % 2 ? 9 : 1;
      for (let key = 0; key < count; key++) bursty.hit(second * 1000 + key * 100);
    }
    expect(even.consistency()).toBeGreaterThan(bursty.consistency());
  });

  it('raises the multiplier every ten combo and caps it at 4', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(10)).toBe(1.5);
    expect(comboMultiplier(500)).toBe(4);
  });
});

describe('records', () => {
  const owner = 'records-test';
  beforeEach(() => clearGames(owner));

  it('saves a best only when the score beats it', () => {
    expect(saveRun(owner, 'sky-strike', 'normal', 500, summary()).isBest).toBe(true);
    const lower = saveRun(owner, 'sky-strike', 'normal', 300, summary());
    expect(lower.isBest).toBe(false);
    expect(lower.previousBest?.score).toBe(500);
    expect(saveRun(owner, 'sky-strike', 'normal', 900, summary()).isBest).toBe(true);
    expect(bestFor(owner, 'sky-strike', 'normal')?.score).toBe(900);
    expect(readGames(owner).records['sky-strike:normal'].runs).toBe(3);
  });

  it('keeps difficulties apart', () => {
    saveRun(owner, 'word-stack', 'easy', 800, summary());
    expect(bestFor(owner, 'word-stack', 'hard')).toBeNull();
  });

  it('does not count an empty run as a best or a streak day', () => {
    const outcome = saveRun(owner, 'high-wire', 'normal', 0, summary({ keystrokes: 0, correct: 0, errors: 0 }));
    expect(outcome.isBest).toBe(false);
    expect(readGames(owner).streak).toBeNull();
  });

  it('grows a streak on consecutive days and resets after a gap', () => {
    const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
    saveRun(owner, 'sky-strike', 'normal', 10, summary(), { now: day('2026-12-01') });
    saveRun(owner, 'sky-strike', 'normal', 10, summary(), { now: day('2026-12-02') });
    expect(saveRun(owner, 'sky-strike', 'normal', 10, summary(), { now: day('2026-12-03') }).streakDays).toBe(3);
    expect(activeStreak(readGames(owner), '2026-12-05')).toBe(0);
    expect(saveRun(owner, 'sky-strike', 'normal', 10, summary(), { now: day('2026-12-06') }).streakDays).toBe(1);
    expect(readGames(owner).streak?.longest).toBe(3);
  });

  it('tracks the daily best for today only', () => {
    const outcome = saveRun(owner, 'sky-strike', 'daily', 420, summary(), { daily: true });
    expect(outcome.dailyBest).toBe(true);
    expect(readGames(owner).daily).toMatchObject({ day: utcDay(), best: 420, runs: 1 });
  });

  it('survives corrupt storage', () => {
    localStorage.setItem('sparowtype.games.v2:records-test', '{not json');
    expect(readGames(owner).records).toEqual({});
  });
});

describe('words', () => {
  it('respects length and first-letter limits', () => {
    const rng = createRng(1);
    for (let index = 0; index < 200; index++) {
      const word = pickWord(rng, { minLength: 4, maxLength: 6, avoidFirst: new Set(['a', 's', 't']) });
      expect(word.length).toBeGreaterThanOrEqual(4);
      expect(word.length).toBeLessThanOrEqual(6);
      expect(['a', 's', 't']).not.toContain(word[0]);
    }
  });

  it('prefers words with the focus letters', () => {
    const rng = createRng(2);
    const picks = Array.from({ length: 300 }, () => pickWord(rng, { minLength: 3, maxLength: 8, focus: ['z'], focusBias: 0.8 }));
    expect(picks.filter(word => word.includes('z')).length).toBeGreaterThan(150);
  });

  it('is reproducible from a seed', () => {
    expect(wordStream(createRng('daily'), 20)).toBe(wordStream(createRng('daily'), 20));
  });
});

describe('text tape', () => {
  it('advances only on the right character', () => {
    const tape = new TextTape('ab');
    expect(tape.type('x')).toBe(false);
    expect(tape.index).toBe(0);
    expect(tape.type('a')).toBe(true);
    expect(tape.type('b')).toBe(true);
    expect(tape.done).toBe(true);
  });
});

const run = (game: ReturnType<typeof createGame>, seconds: number, step = 1 / 60) => {
  for (let time = 0; time < seconds; time += step) game.update(step, time * 1000);
};

describe('games', () => {
  it('lists four games with unique ids and valid default variants', () => {
    expect(new Set(GAMES.map(game => game.id)).size).toBe(4);
    for (const game of GAMES) expect(game.variants.some(variant => variant.id === game.defaultVariant)).toBe(true);
  });

  it('Sky Strike locks a target on its first letter and destroys it on the last', () => {
    const ctx = context('sky-strike', 'normal');
    const game = createGame('sky-strike', ctx);
    run(game, 4);
    let typed = 0;
    let now = 5000;
    while (game.score === 0 || ctx.stats.correct < 3) {
      const key = game.demoKey();
      if (key) { game.type(key, now); typed++; }
      run(game, 0.2);
      now += 200;
      if (typed > 200) break;
    }
    expect(ctx.stats.correct).toBeGreaterThan(0);
    expect(ctx.stats.errors).toBe(0);
    run(game, 1);
    expect(game.score).toBeGreaterThan(0);
  });

  it('Sky Strike counts a key that matches no word as an error', () => {
    const ctx = context('sky-strike', 'normal');
    const game = createGame('sky-strike', ctx);
    run(game, 3);
    game.type('9', 3000);
    expect(ctx.stats.errors).toBe(1);
  });

  it('Sky Strike ends when the shields run out', () => {
    const game = createGame('sky-strike', context('sky-strike', 'hard'));
    run(game, 240, 1 / 30);
    expect(game.over).toBe(true);
  });

  it('Word Stack shatters a block when its word is complete', () => {
    const ctx = context('word-stack', 'normal');
    const game = createGame('word-stack', ctx);
    run(game, 3);
    let now = 3000;
    for (let index = 0; index < 40 && game.score === 0; index++) {
      const key = game.demoKey();
      if (key) game.type(key, now);
      now += 120;
    }
    expect(game.score).toBeGreaterThan(0);
    expect(ctx.stats.errors).toBe(0);
  });

  it('Word Stack fills up and ends when nobody types', () => {
    const game = createGame('word-stack', context('word-stack', 'hard'));
    run(game, 400, 1 / 30);
    expect(game.over).toBe(true);
  });

  it('High Wire moves with correct letters and falls after repeated errors', () => {
    const ctx = context('high-wire', 'normal');
    const game = createGame('high-wire', ctx);
    for (let index = 0; index < 30; index++) game.type(game.demoKey()!, index * 150);
    expect(game.score).toBeGreaterThan(0);
    for (let index = 0; index < 8; index++) { game.type('#', 5000 + index * 50); run(game, 0.05); }
    run(game, 3);
    expect(game.over).toBe(true);
  });

  it('High Wire recovers from a single slip', () => {
    const ctx = context('high-wire', 'normal');
    const game = createGame('high-wire', ctx);
    game.type(game.demoKey()!, 0);
    game.type('#', 100);
    for (let index = 0; index < 40; index++) { game.type(game.demoKey()!, 200 + index * 150); run(game, 0.15); }
    expect(game.over).toBe(false);
  });

  it('Ghost Sprint waits for the first key, runs its clock and records a timeline', () => {
    const ctx = context('ghost-sprint', '30');
    const game = createGame('ghost-sprint', ctx);
    run(game, 2);
    expect(game.hud(0).items[0].value).toBe('30 s');
    let now = 0;
    for (let step = 0; step < 31 * 5 && !game.over; step++) {
      const key = game.demoKey();
      if (key) game.type(key, now);
      game.update(0.2, now);
      now += 200;
    }
    run(game, 2);
    expect(game.over).toBe(true);
    expect(game.finalWpm?.()).toBeGreaterThan(40);
    expect(game.timeline?.().length).toBeGreaterThanOrEqual(120);
  });

  it('Ghost Sprint replays the best timeline as the ghost', () => {
    const timeline = Array.from({ length: 120 }, (_, index) => (index + 1) * 2);
    const game = createGame('ghost-sprint', context('ghost-sprint', '30', { best: { score: 100, wpm: 96, timeline } }));
    game.type(game.demoKey()!, 0);
    run(game, 5);
    const versus = game.hud(0).items[1];
    expect(versus.label).toBe('vs best');
    expect(versus.value).toMatch(/^-\d+ chars$/);
  });
});

describe('GameRunner clock', () => {
  it('keeps game time real at a slow frame rate, so a 30 s Ghost Sprint ends on time', async () => {
    const { GameRunner } = await import('../core/runner');
    const canvas = { getContext: () => null, getBoundingClientRect: () => ({ width: 800, height: 600 }), width: 0, height: 0 } as unknown as HTMLCanvasElement;
    let now = 1000;
    let pending: FrameRequestCallback | null = null;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pending = callback; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const runner = new GameRunner(canvas, { id: 'ghost-sprint', variant: '30', seed: 1, focus: [], best: null, reduced: true });
    runner.start();
    runner.paused = false;
    runner.game.type(runner.game.demoKey() ?? 'a', runner.clock());
    // 8 frames per second for 32 seconds of real time (30 s round + 1.2 s finish).
    for (let frame = 0; frame < 32 * 8 && !runner.game.over; frame++) {
      now += 125;
      pending!(now);
    }
    expect(runner.game.over).toBe(true);
    runner.stop();
    nowSpy.mockRestore();
    vi.unstubAllGlobals();
  });
  it('excludes paused time from game time', async () => {
    const { GameRunner } = await import('../core/runner');
    const canvas = { getContext: () => null, getBoundingClientRect: () => ({ width: 800, height: 600 }), width: 0, height: 0 } as unknown as HTMLCanvasElement;
    let now = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const runner = new GameRunner(canvas, { id: 'high-wire', variant: 'standard', seed: 1, focus: [], best: null, reduced: true });
    runner.paused = false;
    now = 2000;
    runner.paused = true;
    now = 62_000;
    expect(runner.clock()).toBe(2000);
    runner.paused = false;
    now = 63_000;
    expect(runner.clock()).toBe(3000);
    spy.mockRestore();
  });
});
