import type { IndicLanguage, IndicLanguageId, IndicLayout, IndicScript } from '../types';
import { INSCRIPT_KEYMAPS, type InscriptLayoutId } from './inscript-data';
import { REMINGTON_CBI, REMINGTON_GAIL } from './remington-gail';
import { DEVLYS, KRUTI_DEV } from './legacy-layouts';

const INSCRIPT_SOURCE = 'Keyman basic keyboards imported from Windows InScript (MIT, SIL International).';

/**
 * Windows Bengali InScript has no danda key (Shift+Period types "{"). Bengali prose ends sentences
 * with the danda, so SparowTyping puts it on Shift+Period, where every other InScript layout has it.
 */
const KEYMAP_ADDITIONS: Partial<Record<InscriptLayoutId, Record<string, string>>> = {
  'inscript-bengali': { 'Shift+Period': '।' },
};

function inscript(
  id: InscriptLayoutId,
  language: IndicLanguageId,
  script: IndicScript,
  name: string,
  nativeName: string,
  usedFor: string,
  beta = false,
): IndicLayout {
  return { id, family: 'inscript', language, script, name, nativeName, usedFor, keymap: { ...INSCRIPT_KEYMAPS[id], ...KEYMAP_ADDITIONS[id] }, contextRules: [], source: INSCRIPT_SOURCE, beta, altCodes: true, backspace: 'codepoint' };
}

export const INDIC_LAYOUTS: readonly IndicLayout[] = [
  REMINGTON_GAIL,
  inscript('inscript-hindi', 'hi', 'Devanagari', 'InScript (Mangal)', 'इनस्क्रिप्ट', 'Government of India standard layout; accepted by SSC, CPCT and many central exams.'),
  REMINGTON_CBI,
  KRUTI_DEV,
  DEVLYS,
  inscript('inscript-marathi', 'mr', 'Devanagari', 'InScript Marathi', 'इनस्क्रिप्ट मराठी', 'Standard Marathi layout used by Maharashtra government typing tests.'),
  inscript('inscript-gujarati', 'gu', 'Gujarati', 'InScript Gujarati', 'ઇનસ્ક્રિપ્ટ ગુજરાતી', 'Standard Gujarati layout (Windows "Gujarati" keyboard).'),
  inscript('inscript-punjabi', 'pa', 'Gurmukhi', 'InScript Punjabi', 'ਇਨਸਕ੍ਰਿਪਟ ਪੰਜਾਬੀ', 'Standard Gurmukhi layout.', true),
  inscript('inscript-bengali', 'bn', 'Bengali', 'InScript Bengali', 'ইনস্ক্রিপ্ট বাংলা', 'Standard Bengali layout; SparowTyping adds the danda on Shift+Period.', true),
  inscript('inscript-odia', 'or', 'Oriya', 'InScript Odia', 'ଇନସ୍କ୍ରିପ୍ଟ ଓଡ଼ିଆ', 'Standard Odia layout.', true),
  inscript('inscript-tamil', 'ta', 'Tamil', 'InScript Tamil', 'இன்ஸ்கிரிப்ட் தமிழ்', 'Standard Tamil InScript layout.', true),
  inscript('inscript-telugu', 'te', 'Telugu', 'InScript Telugu', 'ఇన్‌స్క్రిప్ట్ తెలుగు', 'Standard Telugu layout.', true),
  inscript('inscript-kannada', 'kn', 'Kannada', 'InScript Kannada', 'ಇನ್‌ಸ್ಕ್ರಿಪ್ಟ್ ಕನ್ನಡ', 'Standard Kannada layout.', true),
  inscript('inscript-malayalam', 'ml', 'Malayalam', 'InScript Malayalam', 'ഇൻസ്ക്രിപ്റ്റ് മലയാളം', 'Standard Malayalam layout.', true),
];

const fonts = (family: string) => `"${family}", "Nirmala UI", "Noto Sans", sans-serif`;

export const INDIC_LANGUAGES: readonly IndicLanguage[] = [
  { id: 'hi', script: 'Devanagari', name: 'Hindi', nativeName: 'हिन्दी', layouts: ['remington-gail', 'inscript-hindi', 'krutidev', 'remington-cbi', 'devlys'], fontStack: '"Noto Sans Devanagari Variable", "Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif', fullStop: '।' },
  { id: 'gu', script: 'Gujarati', name: 'Gujarati', nativeName: 'ગુજરાતી', layouts: ['inscript-gujarati'], fontStack: fonts('Noto Sans Gujarati'), fullStop: '.' },
  { id: 'mr', script: 'Devanagari', name: 'Marathi', nativeName: 'मराठी', layouts: ['inscript-marathi'], fontStack: '"Noto Sans Devanagari Variable", "Noto Sans Devanagari", "Nirmala UI", "Mangal", sans-serif', fullStop: '.' },
  { id: 'pa', script: 'Gurmukhi', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', layouts: ['inscript-punjabi'], fontStack: fonts('Noto Sans Gurmukhi'), fullStop: '।', beta: true },
  { id: 'bn', script: 'Bengali', name: 'Bengali', nativeName: 'বাংলা', layouts: ['inscript-bengali'], fontStack: fonts('Noto Sans Bengali'), fullStop: '।', beta: true },
  { id: 'or', script: 'Oriya', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', layouts: ['inscript-odia'], fontStack: fonts('Noto Sans Oriya'), fullStop: '।', beta: true },
  { id: 'ta', script: 'Tamil', name: 'Tamil', nativeName: 'தமிழ்', layouts: ['inscript-tamil'], fontStack: fonts('Noto Sans Tamil'), fullStop: '.', beta: true },
  { id: 'te', script: 'Telugu', name: 'Telugu', nativeName: 'తెలుగు', layouts: ['inscript-telugu'], fontStack: fonts('Noto Sans Telugu'), fullStop: '.', beta: true },
  { id: 'kn', script: 'Kannada', name: 'Kannada', nativeName: 'ಕನ್ನಡ', layouts: ['inscript-kannada'], fontStack: fonts('Noto Sans Kannada'), fullStop: '.', beta: true },
  { id: 'ml', script: 'Malayalam', name: 'Malayalam', nativeName: 'മലയാളം', layouts: ['inscript-malayalam'], fontStack: fonts('Noto Sans Malayalam'), fullStop: '.', beta: true },
];

export function getLayout(id: string): IndicLayout {
  const layout = INDIC_LAYOUTS.find((candidate) => candidate.id === id);
  if (!layout) throw new Error(`Unknown Indic layout: ${id}`);
  return layout;
}

export function getLanguage(id: IndicLanguageId): IndicLanguage {
  const language = INDIC_LANGUAGES.find((candidate) => candidate.id === id);
  if (!language) throw new Error(`Unknown Indic language: ${id}`);
  return language;
}

export function layoutsFor(language: IndicLanguageId): IndicLayout[] {
  return getLanguage(language).layouts.map(getLayout);
}

/** Unicode block per script, used by layout and passage integrity tests. */
export const SCRIPT_RANGES: Readonly<Record<IndicScript, readonly [number, number]>> = {
  Devanagari: [0x0900, 0x097f],
  Bengali: [0x0980, 0x09ff],
  Gurmukhi: [0x0a00, 0x0a7f],
  Gujarati: [0x0a80, 0x0aff],
  Oriya: [0x0b00, 0x0b7f],
  Tamil: [0x0b80, 0x0bff],
  Telugu: [0x0c00, 0x0c7f],
  Kannada: [0x0c80, 0x0cff],
  Malayalam: [0x0d00, 0x0d7f],
};
