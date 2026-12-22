import type { IndicLayout } from '../types';
import { LEGACY_ENCODINGS, type LegacyEncodingId } from '../legacy';
import { US_QWERTY_KEYS } from './remington-gail';

/**
 * Kruti Dev 010 and DevLys 010 typing. Every key types the US-keyboard character the font draws as a
 * Devanagari glyph; the engine keeps the legacy text and shows it in Unicode (see ../legacy.ts).
 *
 * The key map below is only for charts and the on-screen keyboard: each key's glyph converted to
 * Unicode. The conversion table comes from SparowType's Kruti Dev converter (src/domain/krutidev),
 * which is cross-checked against two MIT-licensed reference converters.
 */
function glyphKeymap(encoding: LegacyEncodingId): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [char, spec] of Object.entries(US_QWERTY_KEYS)) {
    const glyph = LEGACY_ENCODINGS[encoding].toUnicode(char);
    if (glyph) map[spec] = glyph;
  }
  return map;
}

const COMMON = {
  family: 'legacy' as const,
  language: 'hi' as const,
  script: 'Devanagari' as const,
  contextRules: [],
  altCodes: true,
  backspace: 'legacy-char' as const,
};

export const KRUTI_DEV: IndicLayout = {
  ...COMMON,
  id: 'krutidev',
  name: 'Kruti Dev 010',
  nativeName: 'कृतिदेव 010',
  usedFor: 'Remington typewriter keys in the Kruti Dev font (UPSSSC, Rajasthan, Bihar and court exams). Alt codes work.',
  keymap: glyphKeymap('krutidev-010'),
  legacy: { encoding: 'krutidev-010' },
  source: 'Kruti Dev 010 character chart as encoded in SparowType’s converter, cross-checked with @kovapdf/krutidev-unicode and legacy-fonts-to-unicode (both MIT).',
  exams: ['upsssc-hindi', 'rrb-ntpc-hindi', 'high-court-hindi'],
};

export const DEVLYS: IndicLayout = {
  ...COMMON,
  id: 'devlys',
  name: 'DevLys 010',
  nativeName: 'देवलिस 010',
  usedFor: 'Remington typewriter keys in the DevLys font. Same keys as Kruti Dev 010. Alt codes work.',
  keymap: glyphKeymap('devlys-010'),
  legacy: { encoding: 'devlys-010' },
  source: 'Treated as identical to Kruti Dev 010 key for key; DevLys-specific glyph slots not yet checked by a human (layouts/NOTES.md).',
  exams: ['high-court-hindi'],
  beta: true,
};
