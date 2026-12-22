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
