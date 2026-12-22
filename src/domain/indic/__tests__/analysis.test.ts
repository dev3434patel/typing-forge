import { describe, expect, it } from 'vitest';
import { analyseResult, errorPatterns, explainDiff } from '../analysis';
import { getLayout } from '../layouts';
import { alignWords, tokenize } from '../scoring';

describe('Devanagari error patterns', () => {
  it.each([
    ['किताब', 'कीताब', ['matra']],
    ['स्थिति', 'स्थति', ['matra']],
    ['प्रिय', 'पिरय', ['letter']],
    ['कार्य', 'कारय', ['halant']],
    ['ज़रूरत', 'जरूरत', ['nukta']],
    ['माँ', 'मां', ['nasal']],
    ['धर्म', 'धम', ['reph']],
    ['कम', 'घर', ['letter']],
  ])('%s typed as %s', (expected, typed, patterns) => {
    expect(errorPatterns(expected, typed)).toEqual(expect.arrayContaining(patterns));
  });
  it('finds a misplaced short i', () => expect(errorPatterns('दिन', 'दनि')).toContain('short-i'));
});

describe('explanations', () => {
  it('names the two words for a missing space, in English and Hindi', () => {
    const [diff] = alignWords(tokenize('नई योजना'), tokenize('नईयोजना')).diffs;
    expect(explainDiff(diff, 'en')).toBe('Half mistake: space missing between “नई” and “योजना”.');
    expect(explainDiff(diff, 'hi')).toBe('आधी गलती: “नई” और “योजना” के बीच स्पेस छूट गया।');
  });
  it('explains a wrong matra', () => {
    const diff = alignWords(tokenize('नई योजना'), tokenize('नयी योजना')).diffs[0];
    expect(explainDiff(diff)).toMatch(/^Full mistake: “नयी” was typed for “नई”\./u);
  });
});

describe('key heatmap', () => {
  it('charges the key of the missing matra', () => {
    const layout = getLayout('inscript-hindi');
    const { diffs } = alignWords(tokenize('किताब पढ़ो'), tokenize('कताब पढ़ो'));
    const analysis = analyseResult(layout, diffs);
    expect(analysis.keys.KeyF.errors).toBe(1);
    expect(analysis.problemWords).toEqual(['किताब']);
    expect(analysis.patterns.matra).toBe(1);
  });
});
