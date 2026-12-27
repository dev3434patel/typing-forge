import { describe, expect, it } from 'vitest';
import { SessionController, comparisonKey, replaySession, type SessionConfig } from '..';
import { cohortLabel } from '@/services/history-model';
import { createIssuedChallengeController, type IssuedChallengeTiming } from '@/lib/challenge-timing';

const TEXT = 'people often write short notes to friends about their plans for the coming week and share good news';
const STEP = 300;
let ids = 0;
const word = (text: string, start: number) => ({ type: 'composition' as const, start, end: start, text, provenance: 'composition' as const, compositionId: `word-${++ids}` });

function fixture(overrides: Partial<SessionConfig> = {}, target = TEXT) {
  let now = 1000;
  const session = new SessionController({ clientSessionId: 'phone', mode: 'time', durationMs: 15000, initialTarget: target, inputMethod: 'keyboard-or-composition', correctionPolicy: 'correct-words-locked', ...overrides }, { now: () => now, wallNow: () => 1700000000000 + now });
  return { session, at(value: number) { now = 1000 + value; } };
}
/** The same steady typist on a keyboard that sends letters, or one that holds words back. */
function type(holdsWords: boolean, overrides: Partial<SessionConfig> = {}) {
  const { session, at } = fixture(overrides);
  let held = '';
  let length = 0;
  for (let index = 0; index < TEXT.length && !session.result; index++) {
    at(index * STEP);
    const letter = TEXT[index];
    if (!holdsWords) session.input({ type: 'insert', text: letter });
    else if (letter === ' ') {
      session.input(word(held, length));
      session.input({ type: 'insert', text: ' ' });
      length += held.length + 1;
      held = '';
    } else session.compose(word(held += letter, length));
  }
  return session.result!;
}

describe('words a phone keyboard holds back', () => {
  it.each([15000, 20000, 25000])('score like single letters at the same speed (%i ms)', durationMs => {
    const letters = type(false, { durationMs }), words = type(true, { durationMs });
    expect(words.finalText).toBe(letters.finalText);
    expect(words.metrics.wpm).toBe(letters.metrics.wpm);
    expect(words.metrics.inputAccuracy).toBe(letters.metrics.inputAccuracy);
    expect(words.startedAtWall).toBe(letters.startedAtWall);
  });
  it('start the clock at the first letter without scoring it yet', () => {
    const { session, at } = fixture();
    session.compose(null);
    expect(session.status).toBe('ready');
    at(200);
    expect(session.compose(word('p', 0))).toMatchObject({ status: 'running', elapsedMs: 0, finalText: '', events: [] });
    at(1700);
    expect(session.input(word('people', 0))).toMatchObject({ elapsedMs: 1500, finalText: 'people' });
  });
  it('count the unfinished word at the deadline, wrong letters included', () => {
    const { session, at } = fixture();
    session.compose(word('p', 0));
    at(14000);
    session.compose(word('pexp', 0));
    at(15040);
    const result = session.tick();
    expect(result).toMatchObject({ status: 'finished', finalText: 'pexp', metrics: { insertionAttempts: 4, correctAttempts: 3 } });
    expect(session.result!.events).toMatchObject([{ text: 'pexp', offsetMs: 14000 }]);
    // A commit that arrives after the deadline neither adds nor changes anything.
    expect(session.input(word('people', 0))).toBe(session.result);
  });
  it('settle the held word when its commit is the first call after the deadline', () => {
    const { session, at } = fixture();
    session.compose(word('peo', 0));
    at(15100);
    session.input(word('people', 0));
    expect(session.result).toMatchObject({ finishReason: 'timeout', finalText: 'peo' });
  });
  it('do not count a withdrawn word or one left when the test is ended by hand', () => {
    const withdrawn = fixture();
    withdrawn.session.compose(word('peo', 0));
    withdrawn.session.compose(null);
    withdrawn.at(15000);
    expect(withdrawn.session.tick().finalText).toBe('');
    const stopped = fixture();
    stopped.session.compose(word('peo', 0));
    stopped.at(5000);
    expect(stopped.session.finish('manual').finalText).toBe('');
  });
  it('cannot change a locked word at the deadline', () => {
    const { session, at } = fixture();
    session.input({ type: 'insert', text: 'people ' });
    session.compose({ ...word('x', 0), end: 6 });
    at(15000);
    expect(session.tick().finalText).toBe('people ');
  });
  it('keep a shared start', () => {
    const { session, at } = fixture({ mode: 'race' });
    at(4000);
    session.startAt(1000);
    expect(session.compose(word('p', 0)).elapsedMs).toBe(4000);
  });
  it('cannot open an issued challenge outside its preparation window', () => {
    let now = 0;
    const base = 1700000000000;
    const challenge: IssuedChallengeTiming = {
      configuration: { mode: 'time', durationMs: 15000, contentRevision: 'forge-ranked-en-v2', settings: { timingPolicy: 'first-input-v1' } },
      starts_at: new Date(base).toISOString(), deadline_at: new Date(base + 15000).toISOString(), expires_at: new Date(base + 45000).toISOString(),
    };
    const make = () => createIssuedChallengeController({ clientSessionId: 'issued', initialTarget: TEXT, mode: 'time', ...challenge.configuration }, challenge, 0, { now: () => now, wallNow: () => base + now }).controller;
    const late = make(), inTime = make();
    now = 1000;
    expect(inTime.compose(word('p', 0)).status).toBe('running');
    now = 30001;
    expect(late.compose(word('p', 0)).status).toBe('ready');
  });
});

describe('results timed from the first letter', () => {
  it('carry their own mark and never share a personal best with earlier phone results', () => {
    const result = type(true);
    expect(result.configuration).toMatchObject({ inputMethod: 'composition', compositionTiming: 'first-letter-v1' });
    const { compositionTiming: _mark, ...earlier } = result.configuration;
    expect(result.comparisonKey).not.toBe(comparisonKey(earlier));
    expect(cohortLabel(result.comparisonKey)).toContain('timed from the first letter');
    expect(cohortLabel(comparisonKey(earlier))).not.toContain('timed from the first letter');
    expect(replaySession(result.configuration, result.events, result.elapsedMs, { targetText: result.targetText }).metrics).toEqual(result.metrics);
  });
  it('leave letter keyboards without a mark, even after an abandoned word', () => {
    expect(type(false).configuration).not.toHaveProperty('compositionTiming');
    const { session } = fixture({ compositionTiming: 'first-letter-v1' });
    session.compose(word('p', 0));
    session.compose(null);
    session.input({ type: 'insert', text: 'p' });
    expect(session.finish().configuration).not.toHaveProperty('compositionTiming');
  });
});
