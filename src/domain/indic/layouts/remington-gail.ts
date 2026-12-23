import type { ContextRule, IndicLayout } from '../types';

/**
 * Remington (GAIL) Hindi typewriter layout with Unicode (Mangal) output.
 *
 * Key map: ported from the Keyman keyboard "Remington GAIL (SIL)" 1.1.2,
 * https://github.com/keymanapp/keyboards/tree/master/release/r/remington_gail (MIT, (c) SIL Global).
 *
 * Typing order: Microsoft's Hindi Indic Input 3 guide says that in Remington (GAIL) the short-i
 * matra is typed ahead of the consonant or conjunct and the reph is typed after it. Keyman's port
 * types both in Unicode order, so the typewriter order is applied by the engine (see TypewriterRules).
 *
 * Kruti Dev 010 has its own key map (the number row and several symbols differ), see legacy-layouts.ts.
 */

/** US QWERTY: printable character -> KeyboardEvent.code key spec. */
const US_QWERTY: Readonly<Record<string, string>> = (() => {
  const map: Record<string, string> = {};
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    map[letter] = `Key${letter.toUpperCase()}`;
    map[letter.toUpperCase()] = `Shift+Key${letter.toUpperCase()}`;
  }
  const digitsShifted = ')!@#$%^&*(';
  for (let digit = 0; digit <= 9; digit += 1) {
    map[String(digit)] = `Digit${digit}`;
    map[digitsShifted[digit]] = `Shift+Digit${digit}`;
  }
  const pairs: [string, string, string][] = [
    ['`', '~', 'Backquote'], ['-', '_', 'Minus'], ['=', '+', 'Equal'], ['[', '{', 'BracketLeft'],
    [']', '}', 'BracketRight'], ['\\', '|', 'Backslash'], [';', ':', 'Semicolon'], ["'", '"', 'Quote'],
    [',', '<', 'Comma'], ['.', '>', 'Period'], ['/', '?', 'Slash'],
  ];
  for (const [plain, shifted, code] of pairs) {
    map[plain] = code;
    map[shifted] = `Shift+${code}`;
  }
  map[' '] = 'Space';
  return map;
})();

const key = (typed: string): string => {
  const spec = US_QWERTY[typed];
  if (!spec) throw new Error(`No US key for ${JSON.stringify(typed)}`);
  return spec;
};

const HALANT = '\u094D';

/** Full consonants and independent vowels (Keyman store consK -> consU). */
const FULL: [string, string][] = [
  ['v', 'अ'], ['b', 'इ'], ['m', 'उ'], [')', 'ऋ'], [',', 'ए'],
  ['d', 'क'], ['x', 'ग'], ['p', 'च'], ['N', 'छ'], ['t', 'ज'], ['>', 'झ'], ['V', 'ट'],
  ['B', 'ठ'], ['M', 'ड'], ['<', 'ढ'], ['r', 'त'], ['n', 'द'], ['u', 'न'], ['i', 'प'], ['Q', 'फ'], ['c', 'ब'], ['e', 'म'], [';', 'य'],
  ['j', 'र'], ['y', 'ल'], ['G', 'ळ'], ['o', 'व'], ['l', 'स'], ['g', 'ह'],
];

/** Half forms: consonant + halant (Keyman store halfK -> halfU + U+094D). */
const HALF: [string, string][] = [
  ['D', 'क'], ['[', 'ख'], ['X', 'ग'], ['?', 'घ'], ['P', 'च'], ['T', 'ज'], ['.', 'ण'], ['R', 'त'], ['F', 'थ'], ['/', 'ध'],
  ['U', 'न'], ['I', 'प'], ['C', 'ब'], ['H', 'भ'], ['E', 'म'], ['Y', 'ल'], ['O', 'व'], ["'", 'श'], ['"', 'ष'], ['L', 'स'],
];

/** Signs and matras (Keyman store diaK -> diaU). */
const SIGNS: [string, string][] = [
  ['a', 'ं'], ['`', '़'], ['A', 'ा'], ['k', 'ा'], ['f', 'ि'], ['h', 'ी'], ['q', 'ु'], ['w', 'ू'], ['=', 'ृ'],
  ['W', 'ॅ'], ['s', 'े'], ['S', 'ै'], ['+', HALANT], ['-', ';'],
];

/** Punctuation (Keyman store punctK -> punctU). */
const PUNCTUATION: [string, string][] = [
  ['!', '।'], ['&', '’'], ['^', '‘'], ['\\', '('], ['|', ')'], ['$', '*'], [']', ','], ['%', '-'], ['_', '.'], ['@', '/'],
];

/** Single-key conjuncts and other direct outputs. */
const DIRECT: [string, string][] = [
  ['(', 'त्र'], ['*', 'द्ध'], ['~', 'द्य'], ['z', '्र'], ['#', 'ः'], ['J', 'श्र'], ['K', 'ज्ञ'], ['Z', 'र्'],
  ['}', 'द्व'], ['{', 'क्ष्'], [':', 'रू'], [' ', ' '],
];

/** AltGr layer (Keyman RALT rules), used for rarer conjuncts and Devanagari digits. */
const ALTGR: [string, string][] = [
  ['Shift+AltGr+Digit7', '÷'], ['Shift+AltGr+Digit8', '×'], ['Shift+AltGr+Digit1', 'ङ'], ['Shift+AltGr+Digit5', '%'],
  ['Shift+AltGr+KeyA', 'ख़'], ['Shift+AltGr+KeyX', 'ग़'], ['Shift+AltGr+KeyC', 'ज़'], ['Shift+AltGr+KeyP', 'ढ़'],
  ['AltGr+Minus', 'ञ'], ['AltGr+Equal', '+'], ['AltGr+KeyB', 'ई'], ['AltGr+KeyE', 'ें'], ['AltGr+KeyR', 'त्त'],
  ['AltGr+KeyT', 'ज्र'], ['AltGr+KeyY', 'द्द'], ['AltGr+KeyI', 'फ'], ['AltGr+KeyO', 'व्न'], ['AltGr+KeyP', 'श'],
  ['AltGr+BracketLeft', 'ख'], ['AltGr+BracketRight', 'द्ध'], ['AltGr+Backslash', 'ऽ'], ['AltGr+KeyA', 'ह्ण'],
  ['AltGr+KeyH', 'ीं'], ['AltGr+KeyK', '्य'], ['AltGr+KeyL', 'स्त्र'], ['AltGr+Semicolon', ';'], ['AltGr+Quote', 'श'],
  ['AltGr+KeyX', 'द्र'], ['AltGr+KeyM', 'ऊ'], ['AltGr+Comma', 'ँ'], ['AltGr+Period', '.'], ['AltGr+Slash', '/'],
  ['Shift+AltGr+Digit2', 'घ'], ['Shift+AltGr+Digit6', 'ह्म'], ['Shift+AltGr+Minus', 'ञ्'], ['Shift+AltGr+Equal', '='],
  ['Shift+AltGr+KeyE', 'ैं'], ['Shift+AltGr+KeyI', 'प्र'], ['Shift+AltGr+KeyO', 'व्र'], ['Shift+AltGr+BracketLeft', 'क्ष'],
  ['Shift+AltGr+BracketRight', 'द्ब'], ['Shift+AltGr+Backslash', 'ॐ'], ['Shift+AltGr+KeyF', 'थ'], ['Shift+AltGr+KeyH', 'ञ्च'],
  ['Shift+AltGr+KeyJ', 'श्'], ['Shift+AltGr+KeyK', 'ज्ञ्'], ['Shift+AltGr+KeyL', 'स्र'], ['Shift+AltGr+KeyR', 'त्त्'],
  ['Shift+AltGr+Semicolon', 'ञ्ज'], ['Shift+AltGr+Quote', 'ष'], ['Shift+AltGr+KeyN', 'द्म'], ['Shift+AltGr+Digit3', 'ह्न'],
  ['Shift+AltGr+Digit4', 'ह्य'], ['Shift+AltGr+Digit9', 'द्ग'], ['Shift+AltGr+Digit0', '!'], ['Shift+AltGr+KeyB', 'ईं'],
  ['AltGr+KeyC', 'ड़'], ['AltGr+KeyD', 'ध'], ['Shift+AltGr+KeyD', 'ष्ठ'], ['AltGr+KeyF', 'य्'], ['AltGr+KeyG', 'घ'],
  ['Shift+AltGr+KeyG', 'ग्र'], ['Shift+AltGr+KeyM', 'ड्ड'], ['AltGr+KeyN', 'ण'], ['AltGr+KeyQ', 'फ्'], ['Shift+AltGr+KeyQ', 'झ्र'],
  ['AltGr+KeyS', 'भ'], ['Shift+AltGr+KeyS', 'ष्ट'], ['Shift+AltGr+KeyT', 'त्र्'], ['AltGr+KeyU', 'फ़'], ['Shift+AltGr+KeyU', 'न्न'],
  ['AltGr+KeyV', 'ट्'], ['Shift+AltGr+KeyV', 'ट्ट'], ['AltGr+KeyW', 'ॄ'], ['Shift+AltGr+KeyW', 'ॠ'], ['Shift+AltGr+KeyY', 'द्भ'],
  ['AltGr+KeyZ', 'ो'], ['Shift+AltGr+KeyZ', 'ौ'], ['Shift+AltGr+Comma', 'ढ्ढ'], ['Shift+AltGr+Period', 'झ्'], ['Shift+AltGr+Slash', '?'],
  ['AltGr+KeyJ', 'र्‍'],
  ['AltGr+Digit0', '०'], ['AltGr+Digit1', '१'], ['AltGr+Digit2', '२'], ['AltGr+Digit3', '३'], ['AltGr+Digit4', '४'],
  ['AltGr+Digit5', '५'], ['AltGr+Digit6', '६'], ['AltGr+Digit7', '७'], ['AltGr+Digit8', '८'], ['AltGr+Digit9', '९'],
];

function buildKeymap(): Record<string, string> {
  const map: Record<string, string> = {};
  const set = (spec: string, output: string) => {
    if (spec in map && map[spec] !== output) throw new Error(`Remington GAIL: ${spec} defined twice`);
    map[spec] = output;
  };
  for (let digit = 0; digit <= 9; digit += 1) set(`Digit${digit}`, String(digit));
  for (const [typed, output] of FULL) set(key(typed), output);
  for (const [typed, consonant] of HALF) set(key(typed), consonant + HALANT);
  for (const [typed, output] of SIGNS) set(key(typed), output);
  for (const [typed, output] of PUNCTUATION) set(key(typed), output);
  for (const [typed, output] of DIRECT) set(key(typed), output);
  for (const [spec, output] of ALTGR) set(spec, output);
  return map;
}

/** Nukta: consonant + ` gives the precomposed nukta letter (Keyman nukta1 -> nukta2). */
const NUKTA_PAIRS: [string, string][] = [
  ['न', 'ऩ'], ['र', 'ऱ'], ['ळ', 'ऴ'], ['क', 'क़'], ['ख', 'ख़'], ['ग', 'ग़'], ['ज', 'ज़'], ['ड', 'ड़'], ['ढ', 'ढ़'], ['फ', 'फ़'], ['य', 'य़'],
];

/** Every Devanagari letter U+0904..U+0939, for the "half form + ा = full form" rule. */
const DEVANAGARI_LETTERS = Array.from({ length: 0x0939 - 0x0904 + 1 }, (_, index) => String.fromCodePoint(0x0904 + index));

function buildContextRules(): ContextRule[] {
  const rules: ContextRule[] = [];
  const add = (context: string, typed: string, output: string) => rules.push({ context, key: key(typed), output });
  // A half form followed by the vertical bar (ा) completes the consonant, as on a typewriter.
  for (const letter of DEVANAGARI_LETTERS) {
    add(letter + HALANT, 'k', letter);
    add(letter + HALANT, 'A', letter);
    add(letter + HALANT + '\u200D', 'k', letter);
    add(letter + HALANT + '\u200D', 'A', letter);
  }
  for (const [plain, nukta] of NUKTA_PAIRS) add(plain, '`', nukta);
  add('अ', 'k', 'आ');
  add('अ', 'A', 'आ');
  add('आ', 'W', 'ऑ');
  add('आ', 's', 'ओ');
  add('आ', 'S', 'औ');
  add('इ', 'Z', 'ई');
  add('उ', 'q', 'ऊ');
  add('ए', 'W', 'ऍ');
  add('ए', 's', 'ऐ');
  add('ा', 'W', 'ॉ');
  add('ा', 's', 'ो');
  add('ा', 'S', 'ौ');
  add('ॅ', 'a', 'ँ');
  add('।', '!', '॥');
  add('ृ', '=', 'ॄ');
  add('ॉ', 'a', 'ाँ');
  add('ं', 'W', 'ँ');
  add('ॅ', 'A', 'ँ');
  add('‘', '^', '“');
  add('’', '&', '”');
  // After digits, punctuation or a space, Shift+3 types a colon instead of the visarga.
  for (const before of '1234567890;,()/*-‘’“”÷×! ') add(before, '#', before + ':');
  return rules;
}

export const REMINGTON_GAIL_KEYMAP: Readonly<Record<string, string>> = buildKeymap();
export const REMINGTON_GAIL_CONTEXT: readonly ContextRule[] = buildContextRules();

export const REMINGTON_GAIL: IndicLayout = {
  id: 'remington-gail',
  family: 'remington',
  language: 'hi',
  script: 'Devanagari',
  name: 'Remington GAIL (Mangal)',
  nativeName: 'रेमिंगटन गेल',
  usedFor: 'Typewriter layout used by CPCT, SSC, court and most Hindi-belt state exams.',
  keymap: REMINGTON_GAIL_KEYMAP,
  contextRules: REMINGTON_GAIL_CONTEXT,
  typewriter: { preBaseShortI: true, postTypedReph: true, rephKey: 'Shift+KeyZ' },
  altCodes: true,
  backspace: 'codepoint',
  source: 'Keyman "Remington GAIL (SIL)" 1.1.2 (MIT, SIL Global); typing order per Microsoft Hindi Indic Input 3 guide.',
};

/**
 * Remington (CBI): Microsoft's second Remington layout. It uses the same keys as Remington (GAIL); the
 * difference documented by typing-exam trainers is that the short-i matra (ि) is typed after its
 * consonant, in Unicode order (क + ि), instead of before it. The reph is still typed after its syllable.
 * Not yet checked against Microsoft Indic Input 3 by a human: see layouts/NOTES.md.
 */
export const REMINGTON_CBI: IndicLayout = {
  ...REMINGTON_GAIL,
  id: 'remington-cbi',
  name: 'Remington CBI (Mangal)',
  nativeName: 'रेमिंगटन सीबीआई',
  usedFor: 'Microsoft Remington (CBI): GAIL keys, with ि typed after its consonant.',
  typewriter: { preBaseShortI: false, postTypedReph: true, rephKey: 'Shift+KeyZ' },
  source: `${REMINGTON_GAIL.source} CBI difference (short-i typed after the consonant) per typingwale.com Remington CBI guide; unverified against Microsoft Indic Input 3.`,
  beta: true,
};

/** Exposed for tests and the keyboard chart. */
export const US_QWERTY_KEYS = US_QWERTY;
