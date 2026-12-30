import { getContentPack, generatePackText, graphemes, seededRandom } from './content-packs';

export const CLASSIC_CONTENT_VERSION = 'sparow-classic-curated200-v1';
export const HARD_CONTENT_VERSION = 'sparow-hard-words-v1';
let hardWords: Readonly<Record<string, readonly string[]>> | null = null;
/** Fetches the hard lists. Await it before generating hard text. */
export async function loadHardWords(): Promise<void> { hardWords ??= (await import('./hard-words')).hardWords; }
/** An original editorial pool, not a measured frequency ranking. */
export const classicWords = Object.freeze(getContentPack('en').words.slice(0, 200));
const blocked = new Set(['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot']);
export function isSafeGeneratedWord(word: string): boolean { return !blocked.has(word.normalize('NFKC').toLocaleLowerCase('en')); }
export function generateClassicText(count: number, seed: string): string { return pickWords(classicWords, count, seed); }
/** Longer and more awkward words of the same language, for people who are already fast. */
export function generateHardText(language: string, count: number, seed: string): string {
  if (!hardWords) throw new Error('Load the hard words before generating a hard passage.');
  return pickWords(hardWords[getContentPack(language).id], count, seed);
}
function pickWords(pool: readonly string[], count: number, seed: string): string {
  const random = seededRandom(seed), words: string[] = [];
  const safe = pool.filter(isSafeGeneratedWord);
  for (let index = 0; index < Math.max(1, Math.min(1000, Math.floor(count))); index++) {
    let next = safe[Math.floor(random() * safe.length)];
    if (next === words.at(-1)) next = safe[(safe.indexOf(next) + 1) % safe.length];
    words.push(next);
  }
  return words.join(' ');
}
export function generateConfiguredWords(language: string, count: number, seed: string, options: { classic?: boolean; hard?: boolean; numbers?: boolean; punctuation?: boolean } = {}): string {
  const random = seededRandom(seed);
  const text = options.hard ? generateHardText(language, count, seed)
    : options.classic && language === 'en' ? generateClassicText(count, seed) : generatePackText(language, count, seed);
  return text.split(' ').map(word => options.numbers && random() < .1 ? String(Math.floor(random() * 1000)) : word + (options.punctuation && random() < .15 ? ['.', ',', '!', '?'][Math.floor(random() * 4)] : '')).join(' ');
}
export function sanitizeCustomPassage(source: string): { text: string; removedControls: number } {
  if (source.length > 10000) throw new Error('Custom passages must be10,000 characters or shorter.');
  const normalized = source.replace(/\r\n?/g, '\n').normalize('NFC');
  let removedControls = 0;
  const text = [...normalized].filter(character => {
    const code = character.codePointAt(0)!;
    if (code < 32 && code !== 9 && code !== 10 || code === 127) { removedControls++; return false; }
    return true;
  }).join('').trim();
  if (!text) throw new Error('Add a nonempty practice passage.');
  // HTML/code is retained as literal text. Rendering never uses innerHTML.
  return { text, removedControls };
}
/**
 * Word and phones write curly quotes, long dashes and one-character dots, which no keyboard has a key for.
 * A Tab (cells copied from Excel) would leave the text box instead of typing, so it becomes a space.
 * A passage of one's own gets the signs that can be typed. Scoring stays as it is: only the text to type changes.
 */
export function typeablePunctuation(text: string): { text: string; changed: boolean } {
  const plain = text
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/[\uFEFF\u200B\u2060\u00AD]/g, '')
    .replace(/ *\t[ \t]*/g, '\t')
    .replace(/^\t|\t$/gm, '')
    .replace(/\t/g, ' ');
  return { text: plain, changed: plain !== text };
}
export function passageDifficulty(text: string) {
  const words = text.trim().split(/\s+/u).filter(Boolean), units = graphemes(text);
  const letters = units.filter(unit => /\p{L}/u.test(unit));
  const rare = letters.filter(unit => /^[jqxz]$/i.test(unit)).length;
  const punctuation = units.filter(unit => /\p{P}/u.test(unit)).length;
  return { version: 'content-difficulty-v1' as const, words: words.length, graphemes: units.length, averageWordLength: words.length ? words.reduce((sum, word) => sum + graphemes(word).length, 0) / words.length : 0, englishRareLetterRatio: letters.length ? rare / letters.length : 0, punctuationDensity: units.length ? punctuation / units.length : 0 };
}
