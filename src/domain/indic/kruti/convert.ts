import {
  buildKrutiToUnicodeTable,
  KRUTI_HAS_NO_GLYPH,
  LOSSY_UNICODE,
  MARK_REPH,
  MARK_SHORT_I,
  MARK_VISARGA,
  NUKTA,
  ROUND_CONSONANTS,
  SHORT_I,
  UNICODE_DIGITS,
  UNICODE_FULL,
  UNICODE_HALF,
  UNICODE_LIGATURES,
  UNICODE_PUNCTUATION,
  UNICODE_SIGNS,
  UNICODE_VOWELS,
  VIRAMA,
} from './tables';

/** Any Devanagari consonant, including precomposed nukta letters. */
const CONSONANT = '[\\u0915-\\u0939\\u0958-\\u095F\\u0978-\\u097F]';
const CONSONANT_N = `${CONSONANT}\\u093C?`;
/** Zero or more half consonants followed by a full one. */
const CLUSTER = `(?:${CONSONANT_N}\\u094D)*${CONSONANT_N}`;
/** Vowel signs and the marks that sit on a syllable. */
const MARKS = '[\\u0900-\\u0903\\u093A\\u093B\\u093E-\\u094C\\u094E\\u094F\\u0955-\\u0957\\u0962\\u0963]';

const RE_SHORT_I = new RegExp(`${MARK_SHORT_I}(\\u0902?)(${CLUSTER})`, 'gu');
const RE_REPH = new RegExp(`(${CLUSTER}${MARKS}*)${MARK_REPH}`, 'gu');
const RE_SYLLABLE = new RegExp(`(\\u0930\\u094D(?=${CONSONANT_N}))?(${CLUSTER})(${MARKS}*)`, 'gu');
const RE_DEVANAGARI = /[\u0900-\u097F]/u;

const KRUTI_TO_UNICODE = buildKrutiToUnicodeTable();
const KRUTI_MAX_KEY = Math.max(...[...KRUTI_TO_UNICODE.keys()].map((key) => key.length));
const UNICODE_TO_KRUTI = buildUnicodeToKrutiTable();
const UNICODE_MAX_KEY = Math.max(...[...UNICODE_TO_KRUTI.keys()].map((key) => key.length));

function buildUnicodeToKrutiTable(): Map<string, string> {
  const table = new Map<string, string>();
  const put = (unicode: string, kruti: string) => {
    if (!table.has(unicode)) table.set(unicode, kruti);
  };
  put(MARK_SHORT_I, 'f');
  put(MARK_REPH, 'Z');
  for (const [unicode, kruti] of Object.entries(UNICODE_LIGATURES)) put(unicode, kruti);
  for (const [consonant, full] of Object.entries(UNICODE_FULL)) {
    const half = UNICODE_HALF[consonant];
    // Nukta letters: on half+bar letters the nukta goes before the bar (ख़ = [+k).
    put(consonant + NUKTA, half && full === `${half}k` ? `${half}+k` : `${full}+`);
    const ra = consonant + VIRAMA + 'र';
    put(ra, full + (ROUND_CONSONANTS.has(consonant) ? '\u00AA' : 'z'));
    if (ROUND_CONSONANTS.has(consonant)) put(consonant + VIRAMA + 'य', `${full}\u00EE`);
  }
  for (const [consonant, half] of Object.entries(UNICODE_HALF)) {
    put(consonant + VIRAMA, half);
    put(consonant + NUKTA + VIRAMA, `${half}+`);
  }
  for (const [consonant, full] of Object.entries(UNICODE_FULL)) put(consonant, full);
  for (const [unicode, kruti] of Object.entries(UNICODE_VOWELS)) put(unicode, kruti);
  for (const [unicode, kruti] of Object.entries(UNICODE_SIGNS)) put(unicode, kruti);
  for (const [unicode, kruti] of Object.entries(UNICODE_DIGITS)) put(unicode, kruti);
  for (const [unicode, kruti] of Object.entries(UNICODE_PUNCTUATION)) put(unicode, kruti);
  return table;
}

function mapLongestMatch(text: string, table: ReadonlyMap<string, string>, maxKey: number): string {
  const out: string[] = [];
  let index = 0;
  while (index < text.length) {
    let matched = false;
    for (let length = Math.min(maxKey, text.length - index); length > 0; length -= 1) {
      const mapped = table.get(text.slice(index, index + length));
      if (mapped !== undefined) {
        out.push(mapped);
        index += length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out.push(text[index]);
      index += 1;
    }
  }
  return out.join('');
}

/** Convert Kruti Dev 010 encoded text to Unicode Devanagari (NFC). */
export function krutiToUnicode(input: string): string {
  if (!input) return '';
  let text = mapLongestMatch(input.replace(/\r\n?/g, '\n'), KRUTI_TO_UNICODE, KRUTI_MAX_KEY);
  // A half glyph followed by a rakar or virama key gives a doubled virama (ºz = ह््र); keep one.
  text = text.replace(/\u094D\u094D/gu, '\u094D');
  // A nukta typed after a half glyph belongs before the virama ([+ = ख़्).
  text = text.replace(/\u094D\u093C/gu, '\u093C\u094D');
  // Half glyph + the bar (k) completes the consonant.
  text = text.replace(/\u094D\u093E/gu, '');
  // Short i is typed before its whole consonant cluster; Unicode puts it after.
  text = text.replace(RE_SHORT_I, (_match, nasal: string, cluster: string) => cluster + SHORT_I + nasal);
  text = text.split(MARK_SHORT_I).join(SHORT_I);
  // Reph is typed after its syllable; Unicode puts र् before the cluster.
  text = text.split(VIRAMA + MARK_REPH).join(MARK_REPH);
  text = text.replace(RE_REPH, 'र्$1');
  text = text.split(MARK_REPH).join('र्');
  // "%" is the visarga after a Devanagari letter and a colon anywhere else.
  text = text.replace(/\uE002/gu, (_match, offset: number, whole: string) =>
    offset > 0 && RE_DEVANAGARI.test(whole[offset - 1]) ? 'ः' : ':',
  );
  text = text.replace(/\u0902\u0902/gu, '\u0902');
  return text.normalize('NFC');
}

function reorderForKruti(text: string): string {
  return text.replace(RE_SYLLABLE, (_match, reph: string | undefined, cluster: string, marks: string) => {
    const hasShortI = marks.includes(SHORT_I);
    let signs = hasShortI ? marks.replace(SHORT_I, '') : marks;
    // Nasal marks are typed after the reph.
    const nasal = signs.replace(/[^\u0901\u0902]/gu, '');
    signs = signs.replace(/[\u0901\u0902]/gu, '');
    return (hasShortI ? MARK_SHORT_I : '') + cluster + signs + (reph ? MARK_REPH : '') + nasal;
  });
}

/** Convert Unicode Devanagari (Hindi) text to Kruti Dev 010. */
export function unicodeToKruti(input: string): string {
  if (!input) return '';
  let text = input.normalize('NFC').replace(/\r\n?/g, '\n');
  // Kruti Dev has no zero-width joiners or private-use characters.
  text = text.replace(/[\u200B-\u200D\uFEFF\uE000-\uE002]/gu, '');
  text = reorderForKruti(text);
  return mapLongestMatch(text, UNICODE_TO_KRUTI, UNICODE_MAX_KEY);
}

export type Direction = 'kruti-to-unicode' | 'unicode-to-kruti';

export function convert(input: string, direction: Direction): string {
  return direction === 'kruti-to-unicode' ? krutiToUnicode(input) : unicodeToKruti(input);
}

export interface UnicodeInputReport {
  /** Characters Kruti Dev 010 has no glyph for (English letters, some symbols). Kept unchanged. */
  unsupported: string[];
  /** Characters that convert to the closest Kruti Dev glyph and come back slightly different. */
  lossy: string[];
}

/** Lists the characters in Unicode input that Kruti Dev 010 cannot show exactly. */
export function inspectUnicodeInput(input: string): UnicodeInputReport {
  const unsupported = new Set<string>();
  const lossy = new Set<string>();
  const characters = [...input];
  characters.forEach((character, index) => {
    const previous = characters[index - 1];
    if (LOSSY_UNICODE.has(character)) lossy.add(character);
    // A colon straight after a Hindi letter reads back as a visarga (राम: → रामः).
    else if (character === ':' && previous !== undefined && RE_DEVANAGARI.test(previous)) lossy.add(character);
    // The eyelash reph (र्‍) loses its joiner; Kruti Dev has no glyph for ऩ ऱ ऴ.
    else if (character === '\u200D' && previous === '\u094D' && characters[index - 2] === 'र') lossy.add('र्‍');
    else if (character === 'ऩ' || character === 'ऱ' || character === 'ऴ') unsupported.add(character);
    else if (KRUTI_HAS_NO_GLYPH.test(character)) unsupported.add(character);
    else if (/\p{L}/u.test(character) && !RE_DEVANAGARI.test(character)) unsupported.add(character);
  });
  return { unsupported: [...unsupported], lossy: [...lossy] };
}

export type DetectedEncoding = 'empty' | 'unicode' | 'kruti';

/**
 * Guesses which side the text came from: any Devanagari means Unicode; Latin letters with no
 * Devanagari mean Kruti Dev (or plain English).
 */
export function detectEncoding(input: string): DetectedEncoding {
  if (!input.trim()) return 'empty';
  let devanagari = 0;
  let latin = 0;
  for (const character of input) {
    if (RE_DEVANAGARI.test(character)) devanagari += 1;
    else if (/[A-Za-z]/u.test(character)) latin += 1;
  }
  if (devanagari > 0 && devanagari >= latin / 4) return 'unicode';
  return latin > 0 ? 'kruti' : 'unicode';
}

export interface TextCounts {
  characters: number;
  words: number;
}

export function countText(text: string): TextCounts {
  const trimmed = text.trim();
  return {
    characters: [...text].length,
    words: trimmed ? trimmed.split(/\s+/u).length : 0,
  };
}
