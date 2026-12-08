import { describe, expect, it } from 'vitest';
import { ArcadeMachine } from '../arcade-machine';
import { fromSessionResult } from '@/domain/metrics/canonical';
import type { GameId } from '../types';

// Playtest regression: a stray first letter followed by Backspace used to abandon the
// provisional target, re-issue the same word, and collapse two submissions into one
// word boundary, so every later word lost credit (Net WPM 15 against Raw WPM 150).
const games: GameId[] = ['snake-words', 'lava-rise', 'word-invaders', 'boss-duel'];

describe.each(games)('%s: stray key + Backspace keeps word credit', (gameId) => {
  it('net WPM stays within 10% of raw WPM over a run with recovered typos', () => {
    let now = 0;
    const game = new ArcadeMachine({
      gameId, difficulty: 'normal', variant: 'mission', seed: 'typo-credit', owner: 'guest',
      sessionId: 'typo-credit', medianWpm: 35, now: () => now, wallNow: () => 1e12 + now,
    });
    game.start();
    let typed = 0;
    for (let i = 0; i < 12; i++) {
      const target = game.pool.nearest();
      if (!target) { now += 200; game.step(200); continue; }
      if (i % 3 === 1) {
        now += 60; game.handleIntent({ kind: 'char', char: 'q', code: 'KeyQ', t: now, source: 'keyboard' } as never);
        now += 60; game.handleIntent({ kind: 'backspace', t: now } as never);
      }
      for (const ch of target.word) {
        now += 80;
        game.handleIntent({ kind: 'char', char: ch, code: `Key${ch.toUpperCase()}`, t: now, source: 'keyboard' } as never);
      }
      typed++;
      now += 60; game.step(60);
    }
    expect(typed).toBeGreaterThanOrEqual(4);
    const metrics = fromSessionResult(game.finish().session);
    expect(metrics.netWpm).not.toBeNull();
    expect(metrics.netWpm!).toBeGreaterThan(metrics.rawWpm! * 0.9);
  });
});

describe('canonical word split', () => {
  it('treats two submissions at one position as two word boundaries', async () => {
    const { SessionController } = await import('@/lib/typing-core');
    const c = new SessionController({ clientSessionId: 's', ownerScope: 'guest', mode: 'zen', initialTarget: '',
      scoringPolicy: 'prose', correctionPolicy: 'current-word', rejectIncorrect: true, language: 'en', script: 'Latin',
      keyboardLayout: 'qwerty', inputMethod: 'keyboard', contentRevision: 't', generatorVersion: 't', seed: 's',
      privacy: 'public-corpus', startImmediately: false, settings: {} } as never, { now: () => 0, wallNow: () => 0 });
    c.appendTarget('one ');
    c.input({ type: 'replace', start: 0, end: 0, text: 'one', provenance: 'keyboard' });
    c.input({ type: 'submit', text: '' });
    c.appendTarget('two ');
    c.input({ type: 'submit', text: '' }); // abandoned with nothing typed
    c.appendTarget('three ');
    c.input({ type: 'replace', start: 3, end: 3, text: 'three', provenance: 'keyboard' });
    c.input({ type: 'submit', text: '' });
    const m = fromSessionResult(c.finish('manual'));
    expect(m.wordsCompleted).toBe(2);
    expect(m.wordsMissed).toBe(1);
  });
});

describe('canonical error distance with submitted targets', () => {
  it('does not count untyped submit separators as uncorrected errors', async () => {
    const { SessionController } = await import('@/lib/typing-core');
    let t = 0;
    const c = new SessionController({ clientSessionId: 's', ownerScope: 'guest', mode: 'zen', initialTarget: '',
      scoringPolicy: 'prose', correctionPolicy: 'current-word', rejectIncorrect: true, language: 'en', script: 'Latin',
      keyboardLayout: 'qwerty', inputMethod: 'keyboard', contentRevision: 't', generatorVersion: 't', seed: 's',
      privacy: 'public-corpus', startImmediately: false, settings: {} } as never, { now: () => t, wallNow: () => t });
    let at = 0;
    for (const word of ['cat', 'dog']) {
      c.appendTarget(`${word} `);
      for (const ch of word) { t += 100; c.input({ type: 'replace', start: at, end: at, text: ch, provenance: 'keyboard' }); at++; }
      t += 100; c.input({ type: 'submit', text: '' });
    }
    const m = fromSessionResult(c.finish('manual'));
    expect(m.keystrokeAccuracy).toBe(100);
    expect(m.INF).toBe(0);
    expect(m.TER).toBe(0);
    expect(m.UER).toBe(0);
  });
});
