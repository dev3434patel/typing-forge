import { describe, expect, it } from 'vitest';
import { followPassage } from '../follow';
import { alignWords, PRACTICE_RULES } from '../scoring';

const passage = 'भारत एक विशाल देश है और यहाँ अनेक भाषाएँ बोली जाती हैं जिनमें हिंदी सबसे अधिक लोग समझते हैं इसलिए सरकार का बहुत काम हिंदी में होता है'.split(' ');
const bad = (typed: string[]) => followPassage(passage, typed).states.flatMap((state, index) => (state === 'bad' ? [index] : []));
const without = (...left: number[]) => passage.filter((_, index) => !left.includes(index));

describe('followPassage', () => {
  it('marks only the word that was left out, and finds the place again at once', () => {
    expect(bad(without(5))).toEqual([5]);
    expect(followPassage(passage, passage.slice(0, 5).concat(passage[6]))).toEqual({ states: ['ok', 'ok', 'ok', 'ok', 'ok', 'bad', 'ok'], at: 7 });
  });
  it('follows over several left out words, extra words, repeated words and split words', () => {
    expect(bad(without(5, 6, 7, 15))).toEqual([5, 6, 7, 15]);
    expect(bad([...passage.slice(0, 4), 'और', 'भी', ...passage.slice(4)])).toEqual([]);
    expect(bad([...passage.slice(0, 4), passage[3], ...passage.slice(4)])).toEqual([]);
    expect(bad([...passage.slice(0, 2), 'वि', 'शाल', ...passage.slice(3)])).toEqual([2]);
    expect(followPassage(passage, [...passage.slice(0, 2), 'विशालदेश', passage[4]])).toEqual({ states: ['ok', 'ok', 'bad', 'bad', 'ok'], at: 5 });
  });
  it('keeps a wrong word in its place', () => {
    expect(followPassage(passage, ['भारत', 'ऐक'])).toEqual({ states: ['ok', 'bad'], at: 2 });
    expect(bad(passage.map((word, index) => (index % 4 === 1 ? `${word}क` : word)))).toEqual([1, 5, 9, 13, 17, 21, 25]);
  });
  it('stays close to the result page on a long text with 60 words left out in one go', () => {
    const long = Array.from({ length: 600 }, (_, index) => `${passage[index % passage.length]}${index}`);
    const typed = long.filter((_, index) => (index < 100 || index >= 160) && index % 37 !== 5).map((word, index) => (index % 23 === 7 ? 'गलत' : word));
    const { diffs } = alignWords(long, typed, PRACTICE_RULES, false);
    const wrong = diffs.filter((diff) => diff.kind !== 'match' && diff.expected).length;
    const live = followPassage(long, typed);
    // A slip right beside the gap may be placed one word differently.
    expect(Math.abs(live.states.filter((state) => state === 'bad').length - wrong)).toBeLessThanOrEqual(2);
    expect(live.at).toBe(600);
  });
  it('is quick enough to run after every word, also when nothing fits', () => {
    const long = Array.from({ length: 700 }, (_, index) => `शब्द${index}`);
    const start = performance.now();
    for (let i = 0; i < 10; i += 1) followPassage(long, long.map((word, index) => (index % 5 ? word : 'गलत')));
    expect((performance.now() - start) / 10).toBeLessThan(60);
    expect(followPassage(long, long.slice(0, 300).map(() => 'और')).at).toBeGreaterThan(100);
    expect(followPassage(passage, []).at).toBe(0);
    expect(followPassage(passage, [...passage, 'और', 'भी']).at).toBe(passage.length);
  });
});
