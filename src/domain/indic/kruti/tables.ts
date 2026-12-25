/**
 * Kruti Dev 010 <-> Unicode Devanagari character tables.
 *
 * Kruti Dev 010 is a legacy "font encoding": Hindi glyphs sit in the slots of Latin-1 /
 * Windows-1252 characters and are typed with the Remington typewriter layout. Converting
 * means mapping those characters to Unicode and moving two marks into Unicode order:
 * the short i (typed before its consonant cluster) and the reph (typed after its syllable).
 *
 * Sources (all MIT licensed, cross-checked against each other):
 * - legacy-fonts-to-unicode 1.0.0, src/krutidev (c) 2026 Osama Mumtaz,
 *   https://github.com/osamamumtaz01/legacy-fonts-to-unicode
 * - @bharattype/hindi-transliteration 1.0.1, krutidevToUnicode (c) 2026 BharatType,
 *   https://github.com/bharattype/bharattype-hindi-transliteration
 * - @kovapdf/krutidev-unicode 1.0.1 (c) 2026 KovaPDF, https://github.com/KovaPDF/krutidev-unicode
 * Where the sources disagree, SparowTyping keeps the glyph that two sources agree on and marks
 * single-source glyphs with "one source". Notices: LICENSES/ATTRIBUTION.md.
 *
 * Non-ASCII Kruti Dev characters are written as \u escapes; the comment shows the character.
 */

export const VIRAMA = '\u094D';
export const NUKTA = '\u093C';
export const SHORT_I = '\u093F';

/** Private-use markers used while reordering; never present in finished output. */
export const MARK_SHORT_I = '\uE000';
export const MARK_REPH = '\uE001';
export const MARK_VISARGA = '\uE002';

/** Kruti Dev glyph for a full consonant (one keystroke, no half form needed). */
export const KD_FULL_CONSONANTS: ReadonlyArray<readonly [string, string]> = [
  ['d', 'क'], ['x', 'ग'], ['p', 'च'], ['N', 'छ'], ['t', 'ज'], ['>', 'झ'], ['V', 'ट'], ['B', 'ठ'],
  ['M', 'ड'], ['<', 'ढ'], ['r', 'त'], ['n', 'द'], ['u', 'न'], ['i', 'प'], ['Q', 'फ'], ['c', 'ब'],
  ['e', 'म'], [';', 'य'], ['j', 'र'], ['y', 'ल'], ['G', 'ळ'], ['o', 'व'], ['l', 'स'], ['g', 'ह'],
  ['\u00C4', 'घ'], // Ä
  ['\u00B3', 'ङ'], // ³
  ['\u00A5', 'ञ'], // ¥
  ['\u00D2', 'भ'], // Ò (one source)
];

/** Kruti Dev glyph for a half consonant (consonant + virama). Followed by "k" it is the full consonant. */
export const KD_HALF_CONSONANTS: ReadonlyArray<readonly [string, string]> = [
  ['D', 'क'], ['[', 'ख'], ['X', 'ग'], ['?', 'घ'], ['P', 'च'], ['T', 'ज'], ['.', 'ण'], ['R', 'त'],
  ['F', 'थ'], ['/', 'ध'], ['U', 'न'], ['I', 'प'], ['C', 'ब'], ['H', 'भ'], ['E', 'म'], ['Y', 'ल'],
  ['O', 'व'], ["'", 'श'], ['"', 'ष'], ['L', 'स'],
  ['\u00F7', 'झ'], // ÷
  ['\u00D6', 'झ'], // Ö
  ['\u00E8', 'ध'], // è
  ['\u00CB', 'ध'], // Ë
  ['\u00B6', 'फ'], // ¶
  ['\u00B8', 'य'], // ¸
  ['\u00DC', 'श'], // Ü
  ['\u00BA', 'ह'], // º
  // Word's AutoCorrect turns ' and " into curly quotes; the Kruti Dev font draws them as the same half letters.
  ['\u2018', 'ष'], // ‘
  ['\u2019', 'ष'], // ’
  ['\u201C', 'श'], // “
  ['\u201D', 'श'], // ”
];

/** Half conjunct glyphs. Followed by "k" they become the full conjunct. */
export const KD_HALF_CONJUNCTS: ReadonlyArray<readonly [string, string]> = [
  ['{', 'क्ष'],
  ['\u00D9', 'त्त'], // Ù
  ['\u0178', 'त्त'], // Ÿ (one source)
  ['\u00AB', 'त्र'], // «
  ['\u2122', 'न्न'], // ™
];

/** Full conjunct and ligature glyphs. */
export const KD_LIGATURES: ReadonlyArray<readonly [string, string]> = [
  ['K', 'ज्ञ'], ['J', 'श्र'], ['=', 'त्र'], [')', 'द्ध'], ['|', 'द्य'], ['}', 'द्व'],
  ['#', 'रु'], [':', 'रू'],
  ['\u00F4', 'क्क'], // ô
  ['\u00E4', 'क्त'], // ä
  ['\u00D8', 'क्र'], // Ø
  ['\u00E7', 'प्र'], // ç
  ['\u00C1', 'प्र'], // Á (one source)
  ['\u00DD', 'फ्र'], // Ý
  ['\u00E6', 'द्र'], // æ
  ['\u00ED', 'द्द'], // í
  ['\u00CC', 'द्द'], // Ì
  ['\u00EA', 'ट्ट'], // ê
  ['\u00CD', 'ट्ट'], // Í
  ['\u00EB', 'ट्ठ'], // ë
  ['\u00CE', 'ट्ठ'], // Î
  ['\u00EC', 'ड्ड'], // ì
  ['\u00CF', 'ड्ड'], // Ï
  ['\u00EF', 'ड्ढ'], // ï
  ['\u00D4', 'ड्ढ'], // Ô
  ['\u00E9', 'न्न'], // é
  ['\u00E0', 'ह्न'], // à
  ['\u00E1', 'ह्य'], // á
  ['\u00E3', 'ह्म'], // ã
  ['\u00E2', 'हृ'], // â
  ['\u00D1', 'कृ'], // Ñ
  ['\u2014', 'कृ'], // —
  ['\u2013', 'दृ'], // –
  // Second halves that join the previous consonant.
  ['z', '्र'],
  ['\u00AA', '्र'], // ª, ra under round letters (ट ठ ड ढ छ)
  ['\u00EE', '्य'], // î, ya under round letters (one source agrees on each use)
  ['\u00D3', '्य'], // Ó
];

export const KD_VOWELS: ReadonlyArray<readonly [string, string]> = [
  ['v', 'अ'], ['vk', 'आ'], ['b', 'इ'], ['bZ', 'ई'], ['m', 'उ'], ['_', 'ऋ'], [',', 'ए'], [',s', 'ऐ'],
  ['vks', 'ओ'], ['vkS', 'औ'], ['vkW', 'ऑ'], [',W', 'ऍ'],
  ['\u00C3', 'ई'], // Ã
  ['b\u00B1', 'ईं'], // b±
  ['\u00C5', 'ऊ'], // Å
  ['v\u201A', 'ऑ'], // v‚
];

/** Vowel signs and marks. Short i, reph and visarga become markers resolved after mapping. */
export const KD_SIGNS: ReadonlyArray<readonly [string, string]> = [
  ['k', 'ा'], ['f', MARK_SHORT_I], ['h', 'ी'], ['q', 'ु'], ['w', 'ू'], ['`', 'ृ'], ['s', 'े'], ['S', 'ै'],
  ['ks', 'ो'], ['kS', 'ौ'], ['W', 'ॅ'], ['a', 'ं'], ['Z', MARK_REPH], ['~', VIRAMA], ['+', NUKTA],
  ['%', MARK_VISARGA],
  ['\u201A', 'ॉ'], // ‚
  ['\u00A1', 'ँ'], // ¡
  ['\u00C6', 'र्' + MARK_SHORT_I], // Æ: reph and short i on the following cluster
  ['\u00C9', 'र्' + MARK_SHORT_I + 'ं'], // É
  ['\u00C7', MARK_SHORT_I + 'ं'], // Ç: short i with anusvara
  ['\u00AF', MARK_SHORT_I + 'ं'], // ¯
  ['\u00C8', 'ीं'], // È
  ['\u00B1', MARK_REPH + 'ं'], // ±: reph with anusvara
  ['\u00CA', 'ी' + MARK_REPH], // Ê
  ['\u00AE', 'ैं'], // ®
];

export const KD_OTHER: ReadonlyArray<readonly [string, string]> = [
  ['A', '।'], ['AA', '॥'], ['-', '.'], ['&', '-'], [']', ','], ['\\', '?'], ['(', ';'], ['@', '/'],
  ['^', '‘'], ['*', '’'],
  ['\u00BC', '('], // ¼
  ['\u00BD', ')'], // ½
  ['\u00BF', '{'], // ¿
  ['\u00C0', '}'], // À
  ['\u00BE', '='], // ¾
  ['\u00DE', '“'], // Þ
  ['\u00DF', '”'], // ß
  ['\u00B7', 'ऽ'], // ·
  ['\u2022', 'ऽ'], // •
  ['\u2219', 'ऽ'], // ∙
  ['\u0152', '॰'], // Œ
  ['\u00F1', '॰'], // ñ
  // Devanagari digits live in high slots; ASCII 0-9 stay Western digits.
  ['\u00E5', '०'], // å
  ['\u0192', '१'], // ƒ
  ['\u201E', '२'], // „
  ['\u2026', '३'], // …
  ['\u2020', '४'], // †
  ['\u2021', '५'], // ‡
  ['\u02C6', '६'], // ˆ
  ['\u2030', '७'], // ‰
  ['\u0160', '८'], // Š
  ['\u2039', '९'], // ‹
];

/** Kruti Dev -> Unicode, longest match first. */
export function buildKrutiToUnicodeTable(): Map<string, string> {
  const table = new Map<string, string>();
  const put = (kruti: string, unicode: string) => {
    if (!table.has(kruti)) table.set(kruti, unicode);
  };
  for (const [kruti, unicode] of KD_FULL_CONSONANTS) put(kruti, unicode);
  for (const [kruti, consonant] of KD_HALF_CONSONANTS) {
    put(kruti, consonant + VIRAMA);
    put(kruti + 'k', consonant);
    // Half glyph + nukta + bar is the nukta letter. Listed whole so the bar is not taken by a
    // longer sign key such as "ks" (ो) in "[+ks" (ख़े).
    put(kruti + '+k', consonant + NUKTA);
  }
  for (const [kruti, conjunct] of KD_HALF_CONJUNCTS) {
    put(kruti, conjunct + VIRAMA);
    put(kruti + 'k', conjunct);
  }
  for (const [kruti, unicode] of KD_LIGATURES) put(kruti, unicode);
  for (const [kruti, unicode] of KD_VOWELS) put(kruti, unicode);
  for (const [kruti, unicode] of KD_SIGNS) put(kruti, unicode);
  for (const [kruti, unicode] of KD_OTHER) put(kruti, unicode);
  return table;
}

/** Unicode full consonant -> Kruti Dev (preferred glyph). */
export const UNICODE_FULL: Readonly<Record<string, string>> = {
  'क': 'd', 'ख': '[k', 'ग': 'x', 'घ': '?k', 'ङ': '\u00B3', 'च': 'p', 'छ': 'N', 'ज': 't', 'झ': '>',
  'ञ': '\u00A5', 'ट': 'V', 'ठ': 'B', 'ड': 'M', 'ढ': '<', 'ण': '.k', 'त': 'r', 'थ': 'Fk', 'द': 'n',
  'ध': '/k', 'न': 'u', 'प': 'i', 'फ': 'Q', 'ब': 'c', 'भ': 'Hk', 'म': 'e', 'य': ';', 'र': 'j', 'ल': 'y',
  'ळ': 'G', 'व': 'o', 'श': "'k", 'ष': '"k', 'स': 'l', 'ह': 'g',
};

/** Unicode half consonant (consonant + virama) -> Kruti Dev half glyph. */
export const UNICODE_HALF: Readonly<Record<string, string>> = {
  'क': 'D', 'ख': '[', 'ग': 'X', 'घ': '?', 'च': 'P', 'ज': 'T', 'झ': '\u00F7', 'ण': '.', 'त': 'R',
  'थ': 'F', 'ध': '/', 'न': 'U', 'प': 'I', 'फ': '\u00B6', 'ब': 'C', 'भ': 'H', 'म': 'E', 'य': '\u00B8',
  'ल': 'Y', 'व': 'O', 'श': "'", 'ष': '"', 'स': 'L', 'ह': '\u00BA',
};

/** Consonants without a vertical bar: their ra and ya forms hang below. */
export const ROUND_CONSONANTS: ReadonlySet<string> = new Set(['ट', 'ठ', 'ड', 'ढ', 'छ']);

/** Unicode sequences with their own Kruti Dev glyph (matched before single letters). */
export const UNICODE_LIGATURES: Readonly<Record<string, string>> = {
  'क्ष': '{k', 'क्ष्': '{', 'त्र': '=', 'त्र्': '\u00AB', 'ज्ञ': 'K', 'श्र': 'J', 'द्ध': ')', 'द्व': '}',
  'द्य': '|', 'द्द': '\u00ED', 'ट्ट': '\u00EA', 'ट्ठ': '\u00EB', 'ड्ड': '\u00EC', 'ड्ढ': '\u00EF',
  'न्न': '\u00E9', 'न्न्': '\u2122', 'त्त': '\u00D9k', 'त्त्': '\u00D9', 'क्त': '\u00E4', 'क्क': '\u00F4',
  'ह्न': '\u00E0', 'ह्य': '\u00E1', 'ह्म': '\u00E3', 'हृ': '\u00E2', 'ह्र': 'gz',
  'क्र': '\u00D8', 'प्र': 'iz', 'फ्र': '\u00DD', 'द्र': '\u00E6', 'ग्र': 'xz',
  'रु': '#', 'रू': ':',
};

export const UNICODE_VOWELS: Readonly<Record<string, string>> = {
  'अ': 'v', 'आ': 'vk', 'इ': 'b', 'ई': 'bZ', 'उ': 'm', 'ऊ': '\u00C5', 'ऋ': '_', 'ए': ',', 'ऐ': ',s',
  'ओ': 'vks', 'औ': 'vkS', 'ऑ': 'v\u201A', 'ऍ': ',W',
};

export const UNICODE_SIGNS: Readonly<Record<string, string>> = {
  'ा': 'k', 'ि': 'f', 'ी': 'h', 'ु': 'q', 'ू': 'w', 'ृ': '`', 'े': 's', 'ै': 'S', 'ो': 'ks', 'ौ': 'kS',
  'ॉ': '\u201A', 'ॅ': 'W', 'ं': 'a', 'ँ': '\u00A1', 'ः': '%', [VIRAMA]: '~', [NUKTA]: '+',
  'ऽ': '\u00B7', '॰': '\u0152',
};

export const UNICODE_DIGITS: Readonly<Record<string, string>> = {
  '०': '\u00E5', '१': '\u0192', '२': '\u201E', '३': '\u2026', '४': '\u2020',
  '५': '\u2021', '६': '\u02C6', '७': '\u2030', '८': '\u0160', '९': '\u2039',
};

/**
 * Punctuation. ASCII characters that are Hindi letters in Kruti Dev must be re-encoded, or they
 * would turn into letters. Where Kruti Dev has no glyph the closest one is used (see LOSSY).
 */
export const UNICODE_PUNCTUATION: Readonly<Record<string, string>> = {
  '।': 'A', '॥': 'AA', '.': '-', ',': ']', '-': '&', '/': '@', ';': '(', ':': '%', '?': '\\',
  '(': '\u00BC', ')': '\u00BD', '{': '\u00BF', '}': '\u00C0', '=': '\u00BE',
  '‘': '^', '’': '*', '“': '\u00DE', '”': '\u00DF',
  // Lossy: no exact Kruti Dev glyph.
  "'": '*', '"': '\u00DF', '–': '&', '—': '&', '[': '\u00BC', ']': '\u00BD',
};

/** Characters Kruti Dev 010 cannot show; they pass through unchanged and the UI warns about them. */
export const KRUTI_HAS_NO_GLYPH = /[A-Za-z<>|~`_^#$%+&*@\\]/u;

/** Unicode characters that change form in Kruti Dev (they come back slightly different). */
export const LOSSY_UNICODE = new Set(["'", '"', '–', '—', '[', ']']);
