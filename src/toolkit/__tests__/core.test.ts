import { describe, expect, it } from 'vitest';
import {
  createTypingSession, editFromText, graphemes, replaySession, sessionStatistics, splitPendingCluster,
  type SessionResult, type TypingSessionOptions,
} from '../core';

/** Types into a session the way a text field does: one new value at a time. */
function typist(options: Omit<TypingSessionOptions, 'clock'>) {
  let time = 1000;
  const session = createTypingSession({ ...options, clock: { now: () => time, wallNow: () => 1_700_000_000_000 + time } });
  let field = '';
  const set = (value: string, compositionId?: string) => {
    time += 200;
    field = value;
    const { committed, pending } = splitPendingCluster(value, options.text, session.configuration.scoringPolicy);
    const edit = editFromText(session.currentText, committed, { compositionId });
    if (edit) session.input(edit);
    return pending;
  };
  return {
    session,
    set,
    /** One key for each code point, as InScript and other direct layouts send them. */
    keys: (text: string) => { for (const point of text) set(field + point); },
    wait: (ms: number) => { time += ms; },
    result: (): SessionResult => session.result ?? session.finish('manual'),
  };
}

describe('createTypingSession', () => {
  it('ends when the text is typed and reports the usual numbers', () => {
    const { session, keys, result } = typist({ text: 'cat dog' });
    expect(session.status).toBe('ready');
    keys('cat dog');
    expect(session.status).toBe('finished');
    const statistics = sessionStatistics(result());
    // 7 characters in 1.2 s: (7 / 5) / (1.2 / 60)
    expect(statistics.wpm).toBeCloseTo(70, 5);
    expect(statistics).toMatchObject({ accuracy: 100, durationMs: 1200, mistakes: { typed: 0, corrected: 0, uncorrected: 0 }, keystrokesPerCharacter: 1 });
  });
  it('separates corrected mistakes from those left in the text', () => {
    const { set, result } = typist({ text: 'cat dog' });
    for (const value of ['c', 'cx', 'c', 'ca', 'cat', 'cat ', 'cat d', 'cat do', 'cat dx']) set(value);
    const statistics = sessionStatistics(result());
    expect(statistics.mistakes).toEqual({ typed: 2, corrected: 1, uncorrected: 2 });
    // "dx" against "dog" leaves two differences: a wrong letter and a missing one.
    const left = typist({ text: 'cat dog' });
    left.keys('cat dxg');
    expect(sessionStatistics(left.result()).mistakes).toEqual({ typed: 1, corrected: 0, uncorrected: 1 });
  });
  it('is timed when a duration is given and stops at the deadline', () => {
    const { session, keys, wait } = typist({ text: 'cat dog', durationMs: 5000 });
    keys('cat');
    wait(10_000);
    expect(session.tick().status).toBe('finished');
    expect(session.result).toMatchObject({ finishReason: 'timeout', elapsedMs: 5000 });
  });
  it('leaves paused time out', () => {
    const { session, keys, wait, result } = typist({ text: 'cat dog' });
    keys('cat');
    session.pause();
    wait(60_000);
    session.resume();
    keys(' dog');
    expect(result().elapsedMs).toBeLessThan(2000);
    expect(result().eligibility.eligible).toBe(false);
  });
  it('replays a stored result to the same score', () => {
    const { keys, result } = typist({ text: 'cat dog' });
    keys('cat dog');
    const stored = JSON.parse(JSON.stringify(result())) as SessionResult;
    const replayed = replaySession(stored.configuration, stored.events, stored.elapsedMs, { finiteFinal: true });
    expect(replayed.metrics).toEqual(stored.metrics);
  });
  it('accepts the options of the engine itself', () => {
    expect(() => createTypingSession({ text: 'x', durationMs: -1 })).toThrow('Duration');
    expect(createTypingSession({ text: 'a\n  b', scoringPolicy: 'code' }).configuration.initialTarget).toBe('a\n  b');
  });
});

describe('Indian languages', () => {
  // Conjuncts, matras, nukta, anusvara, chandrabindu, reph and candra vowels.
  const passages = {
    hindi: 'विद्यार्थी क्षमा ज्ञान श्रीमती हिन्दी ज़मीन चाँद डॉक्टर',
    gujarati: 'વિદ્યાર્થી ક્ષમા જ્ઞાન શ્રીમતી ગુજરાતી ચાંદ ડૉક્ટર',
    mixed: 'मेरा computer नया છે 123',
  };
  for (const [name, text] of Object.entries(passages)) {
    it(`scores correct ${name} typing as 100% on a direct layout`, () => {
      const { session, keys, result } = typist({ text });
      keys(text);
      expect(session.status).toBe('finished');
      expect(result().finalText).toBe(text.normalize('NFC'));
      expect(sessionStatistics(result())).toMatchObject({ accuracy: 100, mistakes: { typed: 0, corrected: 0, uncorrected: 0 } });
    });
    it(`scores correct ${name} typing as 100% through an input method editor`, () => {
      const { session, set, result } = typist({ text });
      let typed = '';
      text.split(' ').forEach((word, index) => {
        typed += (index ? ' ' : '') + word;
        set(typed, `word-${index}`);
      });
      expect(session.status).toBe('finished');
      expect(sessionStatistics(result()).accuracy).toBe(100);
    });
  }
  it('still counts a wrong letter, a wrong vowel sign and a skipped vowel sign', () => {
    for (const wrong of ['पि', 'की', 'क']) {
      const { keys, result } = typist({ text: 'कि ' + 'नल' });
      keys(`${wrong} नल`);
      expect(sessionStatistics(result()).mistakes.uncorrected, wrong).toBe(1);
    }
  });
  it('does not charge for Backspace removing only the vowel sign', () => {
    const { keys, set, result } = typist({ text: 'कि नल' });
    keys('कि');
    expect(set('क')).toBe('क');
    keys('ि नल');
    expect(result().finalText).toBe('कि नल');
    expect(sessionStatistics(result()).accuracy).toBe(100);
  });
  it('treats composed and decomposed input as the same text', () => {
    const { keys, result } = typist({ text: '\u0958लम' });
    keys('\u0915\u093cलम');
    expect(sessionStatistics(result()).accuracy).toBe(100);
    expect(graphemes('ज़मीन')).toHaveLength(3);
  });
  it('documents that scoring every partial value, without holding it, counts mistakes', () => {
    // The engine compares whole characters. This is why adapters use splitPendingCluster.
    const session = createTypingSession({ text: 'कि नल', clock: { now: () => 0, wallNow: () => 0 } });
    session.input(editFromText('', 'क')!);
    session.input(editFromText('क', 'कि')!);
    expect(session.snapshot().metrics.inputAccuracy).toBe(50);
  });
  it('never holds back English, free writing or finished characters', () => {
    expect(splitPendingCluster('ca', 'cat')).toEqual({ committed: 'ca', pending: '' });
    expect(splitPendingCluster('क', 'कि', 'free').pending).toBe('');
    expect(splitPendingCluster('कि', 'कि').pending).toBe('');
    expect(splitPendingCluster('', 'कि').pending).toBe('');
  });
});
