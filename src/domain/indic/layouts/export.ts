import type { IndicLayout } from '../types';
import { altCodeCharacter } from '../legacy';
import { getLayout } from './index';

/**
 * Versioned JSON definition of a Hindi layout, written to layouts/<id>.json. The JSON is the reviewable,
 * citable form of the layout; a test fails if it drifts from what the engine runs.
 */
export const HINDI_LAYOUT_IDS = ['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys'] as const;
export const LAYOUT_SCHEMA_VERSION = 1;

const EXAMS: Record<string, string[]> = {
  'remington-gail': ['CPCT', 'SSC CHSL / DEO (Hindi)', 'High Court clerk', 'state SSB typing tests'],
  'remington-cbi': ['Exams that name Remington (CBI) in their notice'],
  'inscript-hindi': ['SSC CHSL / DEO (Hindi)', 'CPCT', 'central government skill tests'],
  krutidev: ['UPSSSC', 'Rajasthan and Bihar state exams', 'High Court clerk (Kruti Dev)'],
  devlys: ['Courts and offices that use DevLys 010'],
};

function split(keymap: Readonly<Record<string, string>>) {
  const layers: Record<'normal' | 'shift' | 'altgr' | 'shift_altgr', Record<string, string>> = { normal: {}, shift: {}, altgr: {}, shift_altgr: {} };
  for (const [spec, output] of Object.entries(keymap).sort(([a], [b]) => a.localeCompare(b))) {
    const code = spec.split('+').at(-1)!;
    const shift = spec.includes('Shift+');
    const altgr = spec.includes('AltGr+');
    layers[shift && altgr ? 'shift_altgr' : altgr ? 'altgr' : shift ? 'shift' : 'normal'][code] = output;
  }
  return layers;
}

export function exportLayout(layout: IndicLayout, altCodes: Readonly<Record<string, string>> = {}) {
  return {
    schema: LAYOUT_SCHEMA_VERSION,
    id: layout.id,
    name: layout.name,
    native_name: layout.nativeName,
    family: layout.family,
    output: layout.legacy ? `${layout.legacy.encoding} legacy encoding, shown as Unicode (NFC)` : 'Unicode (NFC)',
    exams: EXAMS[layout.id] ?? [],
    reference_source: layout.source,
    beta: Boolean(layout.beta),
    backspace: layout.backspace ?? 'codepoint',
    rules: {
      pre_base_short_i: Boolean(layout.legacy || layout.typewriter?.preBaseShortI),
      reph_typed_after_syllable: Boolean(layout.legacy || layout.typewriter?.postTypedReph),
      reph_key: layout.typewriter?.rephKey ?? (layout.legacy ? 'Shift+KeyZ' : 'Shift+Digit4 (र्) or र + ् in Unicode order'),
      half_letter_plus_bar_makes_full_letter: layout.family !== 'inscript',
    },
    ...split(layout.keymap),
    context_rules: layout.contextRules.map((rule) => ({ after: rule.context, key: rule.key, gives: rule.output })),
    alt_codes: Object.fromEntries(Object.entries(altCodes).map(([digits, glyph]) => [digits, { inserts: altCodeCharacter(digits), shows: glyph }])),
    notes: 'See layouts/NOTES.md for source disagreements and decisions.',
  };
}

export function exportHindiLayouts(altCodes: Readonly<Record<string, string>>) {
  return HINDI_LAYOUT_IDS.map((id) => {
    const layout = getLayout(id);
    return exportLayout(layout, layout.legacy ? altCodes : {});
  });
}
