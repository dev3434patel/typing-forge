import administrative from './administrative.json';
import banking from './banking.json';
import currentAffairs from './current-affairs.json';
import general from './general.json';
import legal from './legal.json';

/**
 * SparowType's original Hindi passage bank: 300 passages written for SparowType (CC0), 60 in each style,
 * short (130–170 words), medium (220–280) and long (330–400), difficulty 1 (simple) to 3 (dense conjuncts).
 * See docs/content.md for how to add passages.
 */
export type PassageStyle = 'administrative' | 'legal' | 'general' | 'banking' | 'current-affairs';
export type PassageLength = 'short' | 'medium' | 'long';
export interface BankPassage {
  id: string;
  style: PassageStyle;
  difficulty: 1 | 2 | 3;
  length: PassageLength;
  title: string;
  text: string;
}

export const HINDI_PASSAGE_BANK: readonly BankPassage[] = [administrative, legal, general, banking, currentAffairs].flat() as BankPassage[];

export const PASSAGE_STYLES: readonly { id: PassageStyle; en: string; hi: string }[] = [
  { id: 'administrative', en: 'Administrative', hi: 'प्रशासनिक' },
  { id: 'legal', en: 'Legal and court', hi: 'विधि एवं न्यायालय' },
  { id: 'general', en: 'General', hi: 'सामान्य' },
  { id: 'banking', en: 'Banking', hi: 'बैंकिंग' },
  { id: 'current-affairs', en: 'Current affairs', hi: 'समसामयिक' },
];

export function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

export interface PassageChoice {
  style?: PassageStyle | 'any';
  difficulty?: 1 | 2 | 3 | 0;
  durationMinutes: number;
  seed: number;
}

export interface BuiltPassage {
  /** Ids of the bank passages used, joined with "+". */
  id: string;
  title: string;
  text: string;
  words: number;
}

/** Words a test needs so that even a fast typist (45 WPM) does not run out before the timer. */
export function wordsNeeded(durationMinutes: number): number {
  return Math.max(120, Math.round(durationMinutes * 45));
}

function mulberry(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks bank passages for a test: the preferred length for the duration (short for 5 minutes, medium for
 * 10, long for 15), filtered by style and difficulty, then more passages of the same style until the
 * test has enough words. Deterministic for a seed.
 */
export function buildBankPassage({ style = 'any', difficulty = 0, durationMinutes, seed }: PassageChoice): BuiltPassage {
  const random = mulberry(seed);
  const preferred: PassageLength = durationMinutes <= 5 ? 'short' : durationMinutes <= 10 ? 'medium' : 'long';
  let pool = HINDI_PASSAGE_BANK.filter((passage) => (style === 'any' || passage.style === style) && (!difficulty || passage.difficulty === difficulty));
  if (!pool.length) pool = [...HINDI_PASSAGE_BANK];
  const ranked = [...pool].sort((a, b) => Number(b.length === preferred) - Number(a.length === preferred) || random() - 0.5);
  const first = ranked.filter((passage) => passage.length === preferred);
  const start = (first.length ? first : ranked)[Math.floor(random() * (first.length || ranked.length))];
  const chosen = [start];
  const rest = pool.filter((passage) => passage !== start).sort(() => random() - 0.5);
  let words = wordCount(start.text);
  for (const passage of rest) {
    if (words >= wordsNeeded(durationMinutes)) break;
    chosen.push(passage);
    words += wordCount(passage.text);
  }
  return { id: chosen.map((passage) => passage.id).join('+'), title: start.title, text: chosen.map((passage) => passage.text).join(' '), words };
}
