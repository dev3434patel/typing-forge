import { planKeystrokes } from './inverse';
import type { WordDiff } from './scoring';
import type { IndicLayout } from './types';

/**
 * Plain-language explanations, Devanagari error patterns and the per-key error heatmap for a result.
 * Pure functions over the scored diff; nothing here changes the score.
 */

export type ErrorPattern = 'short-i' | 'matra' | 'halant' | 'nukta' | 'nasal' | 'reph' | 'letter';

const SHORT_I = '\u093F';
const MATRAS = /[\u093E-\u094C\u0962\u0963]/gu;
const HALANT = /\u094D/gu;
const NUKTA = /\u093C/gu;
const NASAL = /[\u0901\u0902]/gu;
const NFC = (value: string) => value.normalize('NFC');

/** What kind of Devanagari slip turned `expected` into `typed`. */
export function errorPatterns(expected: string, typed: string): ErrorPattern[] {
  const a = NFC(expected).normalize('NFD');
  const b = NFC(typed).normalize('NFD');
  if (a === b) return [];
  const patterns: ErrorPattern[] = [];
  const without = (text: string, pattern: RegExp) => text.replace(pattern, '');
  const count = (text: string) => text.split(SHORT_I).length - 1;
  if (count(a) && count(a) === count(b) && without(a, /\u093F/gu) === without(b, /\u093F/gu)) patterns.push('short-i');
  else if (count(a) !== count(b) && without(a, /\u093F/gu) === without(b, /\u093F/gu)) patterns.push('matra');
  if (!patterns.length && without(a, MATRAS) === without(b, MATRAS)) patterns.push('matra');
  if (a.replace('\u0930\u094D', '') === b.replace('\u0930\u094D', '') && a !== b && (a.includes('\u0930\u094D') || b.includes('\u0930\u094D'))) patterns.push('reph');
  if (without(a, HALANT) === without(b, HALANT)) patterns.push('halant');
  if (without(a, NUKTA) === without(b, NUKTA)) patterns.push('nukta');
  if (a.replace(NASAL, '\u0902') === b.replace(NASAL, '\u0902') || without(a, NASAL) === without(b, NASAL)) patterns.push('nasal');
  return patterns.length ? [...new Set(patterns)] : ['letter'];
}

export type UiLanguage = 'en' | 'hi';

const PATTERN_TEXT: Record<ErrorPattern, Record<UiLanguage, string>> = {
  'short-i': { en: 'The ि matra is in the wrong place.', hi: 'ि की मात्रा गलत स्थान पर है।' },
  matra: { en: 'A matra is wrong or missing.', hi: 'कोई मात्रा गलत है या छूट गई है।' },
  halant: { en: 'A half letter (halant) is wrong or missing.', hi: 'आधा अक्षर (हलंत) गलत है या छूट गया है।' },
  nukta: { en: 'The nukta (dot below) is wrong or missing.', hi: 'नुक्ता गलत है या छूट गया है।' },
  nasal: { en: 'Anusvara and chandrabindu are mixed up or missing.', hi: 'अनुस्वार या चंद्रबिंदु गलत है या छूट गया है।' },
  reph: { en: 'The reph (र् above the letter) is wrong or missing.', hi: 'रेफ (ऊपर का र्) गलत है या छूट गया है।' },
  letter: { en: 'A letter is different.', hi: 'कोई अक्षर अलग है।' },
};

export function patternLabel(pattern: ErrorPattern, language: UiLanguage): string {
  return PATTERN_TEXT[pattern][language];
}

/** One sentence that says what the mistake was and how much it cost. */
export function explainDiff(diff: WordDiff, language: UiLanguage = 'en'): string {
  const q = (text: string) => (language === 'hi' ? `“${text}”` : `“${text}”`);
  const en = language === 'en';
  switch (diff.kind) {
    case 'match':
      return en ? 'Correct.' : 'सही।';
    case 'omission':
      return en ? `Full mistake: ${q(diff.expected)} was left out.` : `पूर्ण गलती: ${q(diff.expected)} छूट गया।`;
    case 'addition':
      return en ? `Full mistake: ${q(diff.typed)} is not in the passage.` : `पूर्ण गलती: ${q(diff.typed)} अनुच्छेद में नहीं है।`;
    case 'repetition':
      return en ? `Full mistake: ${q(diff.typed)} was typed twice.` : `पूर्ण गलती: ${q(diff.typed)} दो बार टाइप हुआ।`;
    case 'incomplete':
      return en ? `Full mistake: ${q(diff.expected)} was left half-typed as ${q(diff.typed)}.` : `पूर्ण गलती: ${q(diff.expected)} अधूरा रह गया (${q(diff.typed)})।`;
    case 'substitution': {
      const detail = errorPatterns(diff.expected, diff.typed).map((pattern) => patternLabel(pattern, language)).join(' ');
      return en ? `Full mistake: ${q(diff.typed)} was typed for ${q(diff.expected)}. ${detail}` : `पूर्ण गलती: ${q(diff.expected)} की जगह ${q(diff.typed)} टाइप हुआ। ${detail}`;
    }
    case 'spacing': {
      const merged = diff.expected.includes(' ');
      const cost = diff.weight === 1 ? (en ? 'Full mistake' : 'पूर्ण गलती') : en ? 'Half mistake' : 'आधी गलती';
      if (merged) {
        const [first, second] = diff.expected.split(' ');
        return en ? `${cost}: space missing between ${q(first)} and ${q(second)}.` : `${cost}: ${q(first)} और ${q(second)} के बीच स्पेस छूट गया।`;
      }
      return en ? `${cost}: extra space inside ${q(diff.expected)}.` : `${cost}: ${q(diff.expected)} के बीच में अतिरिक्त स्पेस।`;
    }
    case 'punctuation': {
      const cost = diff.weight === 1 ? (en ? 'Full mistake' : 'पूर्ण गलती') : en ? 'Half mistake' : 'आधी गलती';
      return en ? `${cost}: punctuation differs, ${q(diff.typed)} for ${q(diff.expected)}.` : `${cost}: विराम चिह्न अलग है, ${q(diff.expected)} की जगह ${q(diff.typed)}।`;
    }
    case 'transposition': {
      const cost = diff.weight === 1 ? (en ? 'Full mistake' : 'पूर्ण गलती') : en ? 'Half mistake' : 'आधी गलती';
      return en ? `${cost}: words typed in swapped order (${q(diff.typed)} for ${q(diff.expected)}).` : `${cost}: शब्द उलटे क्रम में टाइप हुए (${q(diff.expected)} की जगह ${q(diff.typed)})।`;
    }
  }
}

/** Longest common subsequence of two key lists; returns the keys of `expected` that were not matched. */
function missedKeys(expected: readonly string[], typed: readonly string[]): string[] {
  const n = expected.length;
  const m = typed.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1)
    for (let j = m - 1; j >= 0; j -= 1)
      table[i][j] = expected[i] === typed[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const missed: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (expected[i] === typed[j]) {
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      missed.push(expected[i]);
      i += 1;
    } else j += 1;
  }
  while (i < n) missed.push(expected[i++]);
  return missed;
}

export interface KeyStat {
  /** Times the key was needed in the attempted passage. */
  needed: number;
  /** Times it was missed or wrong inside a mistaken word. */
  errors: number;
}

export interface ResultAnalysis {
  keys: Record<string, KeyStat>;
  patterns: Record<ErrorPattern, number>;
  /** Words to drill again (spaced repetition), most costly first. */
  problemWords: string[];
}

/** Heatmap by physical key, Devanagari error patterns and problem words for one scored test. */
export function analyseResult(layout: IndicLayout, diffs: readonly WordDiff[]): ResultAnalysis {
  const keys: Record<string, KeyStat> = {};
  const patterns: Record<ErrorPattern, number> = { 'short-i': 0, matra: 0, halant: 0, nukta: 0, nasal: 0, reph: 0, letter: 0 };
  const problemWords: string[] = [];
  const stat = (spec: string) => (keys[spec] ??= { needed: 0, errors: 0 });
  for (const diff of diffs) {
    if (!diff.expected) continue;
    for (const word of diff.expected.split(' ')) for (const spec of planKeystrokes(layout, word).keys) stat(spec).needed += 1;
    if (diff.kind === 'match') continue;
    if (diff.kind === 'substitution' || diff.kind === 'incomplete' || diff.kind === 'punctuation') {
      const expectedKeys = planKeystrokes(layout, diff.expected).keys;
      const typedKeys = planKeystrokes(layout, diff.typed).keys;
      for (const spec of missedKeys(expectedKeys, typedKeys)) stat(spec).errors += 1;
      if (diff.kind === 'substitution') for (const pattern of errorPatterns(diff.expected, diff.typed)) patterns[pattern] += 1;
    }
    if (diff.kind !== 'addition' && diff.kind !== 'repetition') for (const word of diff.expected.split(' ')) problemWords.push(word);
  }
  return { keys, patterns, problemWords: [...new Set(problemWords)] };
}

/** Every formula shown on the result screen, one click away. */
export const FORMULAS: Record<string, Record<UiLanguage, string>> = {
  grossWpm: { en: 'Gross WPM = words typed ÷ minutes. Key-depression speed = (key depressions ÷ 5) ÷ minutes.', hi: 'सकल WPM = टाइप किए गए शब्द ÷ मिनट। की-डिप्रेशन गति = (की डिप्रेशन ÷ 5) ÷ मिनट।' },
  netWpm: { en: 'Net WPM = (words typed − mistakes) ÷ minutes, where mistakes = full + half ÷ 2.', hi: 'शुद्ध WPM = (टाइप किए गए शब्द − गलतियाँ) ÷ मिनट; गलतियाँ = पूर्ण + आधी ÷ 2।' },
  accuracy: { en: 'Accuracy = (words typed − mistakes) ÷ words typed × 100.', hi: 'शुद्धता = (टाइप किए गए शब्द − गलतियाँ) ÷ टाइप किए गए शब्द × 100।' },
  errorPercent: { en: 'Error % = (full mistakes + half mistakes ÷ 2) × 100 ÷ passage words attempted.', hi: 'त्रुटि % = (पूर्ण गलतियाँ + आधी गलतियाँ ÷ 2) × 100 ÷ प्रयास किए गए अनुच्छेद शब्द।' },
  kdph: { en: 'KDPH = keys the text you submitted takes on your layout, spaces included, ÷ minutes × 60. One press is one key, with Shift or without. Text you deleted does not count.', hi: 'KDPH = आपके लेआउट पर जमा किए गए पाठ में लगी कुंजियाँ (स्पेस सहित) ÷ मिनट × 60। शिफ़्ट के साथ हो या बिना, एक बार दबाना एक ही गिना जाता है। मिटाया गया पाठ नहीं गिना जाता।' },
  rrb: { en: 'The railway notice ignores mistakes up to 5% of the words you typed. Each mistake beyond that takes off 10 words. What is left ÷ minutes is the speed that decides pass or fail.', hi: 'रेलवे की सूचना के अनुसार टाइप किए गए शब्दों के 5% तक की गलतियाँ नहीं गिनी जातीं। उसके बाद हर गलती पर 10 शब्द घटते हैं। बचे हुए शब्द ÷ मिनट ही वह गति है, जिससे उत्तीर्ण या अनुत्तीर्ण तय होता है।' },
  mistakes: { en: 'At most one full mistake per passage word. The untyped rest of the passage is not counted.', hi: 'अनुच्छेद के एक शब्द पर अधिकतम एक पूर्ण गलती। अनुच्छेद का बिना टाइप किया भाग नहीं गिना जाता।' },
};
