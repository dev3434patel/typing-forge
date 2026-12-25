import type { IndicLanguageId } from '../types';
import { GUJARATI_PARAGRAPHS } from './gujarati';
import { HINDI_PARAGRAPHS } from './hindi';
import { MARATHI_PARAGRAPHS } from './marathi';
import { BETA_PARAGRAPHS } from './other';

export const PASSAGE_LICENSE = 'Original SparowTyping text, CC0-1.0.';

export function paragraphsFor(language: IndicLanguageId): readonly string[] {
  if (language === 'hi') return HINDI_PARAGRAPHS;
  if (language === 'gu') return GUJARATI_PARAGRAPHS;
  if (language === 'mr') return MARATHI_PARAGRAPHS;
  return BETA_PARAGRAPHS[language] ?? [];
}

/** Small deterministic PRNG (mulberry32) so a seed always gives the same passage. */
function random(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BuiltPassage {
  text: string;
  words: number;
  seed: number;
}

/**
 * Joins shuffled paragraphs into one passage long enough for the test: about 60 words a minute,
 * so even fast typists do not run out. Paragraphs repeat only when a language has few of them.
 */
export function buildPassage(language: IndicLanguageId, minutes: number, seed: number): BuiltPassage {
  const pool = paragraphsFor(language);
  if (pool.length === 0) return { text: '', words: 0, seed };
  const target = Math.max(60, Math.round(minutes * 60));
  const next = random(seed);
  const order = pool.map((_, index) => index);
  const parts: string[] = [];
  let words = 0;
  while (words < target) {
    for (let index = order.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(next() * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    for (const index of order) {
      const paragraph = pool[index].normalize('NFC');
      parts.push(paragraph);
      words += paragraph.split(/\s+/u).filter(Boolean).length;
      if (words >= target) break;
    }
  }
  return { text: parts.join(' '), words, seed };
}
