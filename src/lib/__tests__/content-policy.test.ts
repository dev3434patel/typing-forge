import { describe, expect, it } from 'vitest';
import { CONTENT_PACKS, graphemes } from '../content-packs';
import { quotes } from '../quotes';
import { hardWords } from '../hard-words';
import { SessionController } from '../typing-core';
import { classicWords, generateClassicText, generateConfiguredWords, HARD_CONTENT_VERSION, isSafeGeneratedWord, loadHardWords, passageDifficulty, sanitizeCustomPassage, typeablePunctuation } from '../content-policy';
describe('original content inventory QA', () => {
  it.each(CONTENT_PACKS)('$id has unique normalized bounded safe words and original attribution', pack => {
    expect(new Set(pack.words).size).toBe(pack.words.length);
    expect(pack.provenance.license).toBe('CC0-1.0');
    for (const word of pack.words) {
      expect(word).toBe(word.normalize('NFC').trim()); expect(word).not.toMatch(/\s/u);
      expect(graphemes(word).join('')).toBe(word); expect(isSafeGeneratedWord(word)).toBe(true);
    }
  });
  it('ships200 unique original classic words without claiming a frequency rank', () => {
    expect(classicWords).toHaveLength(200); expect(new Set(classicWords).size).toBe(200);
    expect(generateClassicText(120, 'seed')).toBe(generateClassicText(120, 'seed'));
    expect(generateClassicText(120, 'seed').split(' ').every(word => classicWords.includes(word))).toBe(true);
    expect(generateClassicText(120, 'seed')).not.toBe(generateClassicText(120, 'different'));
  });
  it.each(CONTENT_PACKS)('$id has a hard level with longer, normalized, safe words', async pack => {
    await loadHardWords();
    const hard = hardWords[pack.id], average = (words: readonly string[]) => words.reduce((sum, word) => sum + graphemes(word, pack.id).length, 0) / words.length;
    expect(hard.length).toBeGreaterThanOrEqual(90);
    expect(average(hard)).toBeGreaterThan(average(pack.words) * 1.4);
    for (const word of hard) { expect(word).toBe(word.normalize('NFC')); expect(isSafeGeneratedWord(word)).toBe(true); }
    const text = generateConfiguredWords(pack.id, 120, 'seed', { hard: true }).split(' ');
    expect(text).toHaveLength(120); expect(text.every(word => hard.includes(word))).toBe(true);
    expect(text.some((word, index) => word === text[index - 1])).toBe(false);
  });
  it('compares hard results only with other hard results', () => {
    const key = (contentRevision: string) => new SessionController({ clientSessionId: 'a', mode: 'words', wordCount: 10, initialTarget: 'word', scoringPolicy: 'prose', contentRevision }, { now: () => 0, wallNow: () => 0 }).finish('abandoned').comparisonKey;
    expect(key(HARD_CONTENT_VERSION)).not.toBe(key(CONTENT_PACKS[0].revision));
  });
  it('keeps passages original and attributed', () => {
    expect(new Set(quotes.map(quote => quote.text)).size).toBe(quotes.length);
    for (const quote of quotes) expect(quote).toMatchObject({ author: 'SparowTyping', license: 'CC0-1.0' });
  });
  it('normalizes custom text without interpreting HTML or destroying code', () => {
    expect(sanitizeCustomPassage(' e\u0301\r\n<T>\u0000 ').text).toBe('é\n<T>');
    expect(sanitizeCustomPassage('a\u0000b').removedControls).toBe(1);
    expect(() => sanitizeCustomPassage(' ')).toThrow(); expect(() => sanitizeCustomPassage('x'.repeat(10001))).toThrow();
  });
  it('reports named difficulty descriptors and finite empty values', () => {
    expect(passageDifficulty('quiz, box!')).toMatchObject({ words: 2, graphemes: 10 });
    for (const value of Object.values(passageDifficulty(''))) if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
  });
  it('gives a passage pasted from Word the signs that a keyboard can type', () => {
    expect(typeablePunctuation('It’s Ravi’s “best” shop — 10–12…')).toEqual({ text: 'It\'s Ravi\'s "best" shop - 10-12...', changed: true });
    // Cells copied from Excel, a page from the web: every sign left over has a key that types it.
    expect(typeablePunctuation('Rice\t5 kg\nDal \t 2 kg\t\n\t\tif x\u200B\u2028end').text).toBe('Rice 5 kg\nDal 2 kg\nif x\nend');
    expect(typeablePunctuation('मेरा नाम "राजू" है।')).toEqual({ text: 'मेरा नाम "राजू" है।', changed: false });
  });
});
