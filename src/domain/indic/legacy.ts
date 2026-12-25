import { krutiToUnicode, unicodeToKruti } from './kruti';

/**
 * Legacy-font typing (Kruti Dev 010, DevLys 010).
 *
 * In a real Kruti Dev exam the candidate types plain US-keyboard characters into a text box set in the
 * Kruti Dev font: the stored text is ASCII and Windows-1252 bytes, and the font draws them as Devanagari
 * glyphs in typewriter (visual) order. SparowTyping reproduces exactly that: each key press appends one
 * legacy character to a buffer, Alt + numpad codes append the Windows-1252 (Alt+0nnn) or OEM 437
 * (Alt+nnn) character, Backspace removes one legacy character (one glyph, as in the exam), and the
 * buffer is converted to Unicode for display and scoring. Kruti Dev and DevLys font files are never
 * shipped (their licences do not allow redistribution).
 */

/** Windows-1252 code points 0x80-0x9F that differ from Latin-1. Undefined slots stay undefined. */
const CP1252_HIGH: Readonly<Record<number, number>> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021,
  0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018,
  0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc,
  0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

/** OEM code page 437, bytes 0x80-0xFF, used by Alt+nnn without a leading zero. */
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀' +
  'αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00A0';

/**
 * The character Windows inserts for an Alt + numpad code.
 * "0161" (leading zero) uses Windows-1252; "161" uses OEM 437; values 256+ are Unicode code points.
 * Returns null for codes Windows would not insert (controls, undefined slots, out of range).
 */
export function altCodeCharacter(digits: string): string | null {
  if (!/^\d{1,5}$/u.test(digits)) return null;
  const value = Number.parseInt(digits, 10);
  if (value < 32 || value > 0xffff || (value >= 0xd800 && value <= 0xdfff)) return null;
  if (value === 127) return null;
  if (value >= 256) return String.fromCodePoint(value);
  if (value < 128) return String.fromCharCode(value);
  if (digits.startsWith('0')) {
    if (value >= 0x80 && value <= 0x9f) {
      const mapped = CP1252_HIGH[value];
      return mapped ? String.fromCodePoint(mapped) : null;
    }
    return String.fromCharCode(value);
  }
  return CP437_HIGH[value - 128] ?? null;
}

/** Windows-1252 Alt code (with leading zero) for a character, or null when it has none. */
export function altCodeFor(char: string): string | null {
  const point = char.codePointAt(0) ?? 0;
  if (point >= 0xa0 && point <= 0xff) return `0${point}`;
  for (const [byte, mapped] of Object.entries(CP1252_HIGH)) if (mapped === point) return `0${byte}`;
  return null;
}

export type LegacyEncodingId = 'krutidev-010' | 'devlys-010';

export interface LegacyEncoding {
  id: LegacyEncodingId;
  /** Font family name used only with local(), when the user has the font installed. */
  localFontFamily: string;
  toUnicode(legacy: string): string;
  fromUnicode(text: string): string;
}

/**
 * DevLys 010 is a Remington typewriter font with the same keyboard and the same character slots as
 * Kruti Dev 010 for every key and every Alt code in common exam use, so it shares the converter.
 * See layouts/NOTES.md: the DevLys-specific slots have not been checked against the font by a human.
 */
export const LEGACY_ENCODINGS: Readonly<Record<LegacyEncodingId, LegacyEncoding>> = {
  'krutidev-010': { id: 'krutidev-010', localFontFamily: 'Kruti Dev 010', toUnicode: krutiToUnicode, fromUnicode: unicodeToKruti },
  'devlys-010': { id: 'devlys-010', localFontFamily: 'DevLys 010', toUnicode: krutiToUnicode, fromUnicode: unicodeToKruti },
};

/**
 * Unicode for a legacy buffer. Reordering never crosses a space, so everything before the last
 * space is converted once and reused while the current word is typed.
 */
const headCache = new Map<LegacyEncodingId, { head: string; unicode: string }>();
export function legacyBufferToUnicode(encoding: LegacyEncoding, buffer: string): string {
  const cut = buffer.lastIndexOf(' ') + 1;
  const head = buffer.slice(0, cut);
  const cached = headCache.get(encoding.id);
  let unicodeHead: string;
  if (cached && cached.head === head) unicodeHead = cached.unicode;
  else {
    unicodeHead = encoding.toUnicode(head);
    headCache.set(encoding.id, { head, unicode: unicodeHead });
  }
  return unicodeHead + encoding.toUnicode(buffer.slice(cut));
}
