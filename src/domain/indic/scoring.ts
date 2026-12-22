/**
 * Exam-style scoring for Indic typing tests.
 *
 * Follows the structure of the Staff Selection Commission's "Revised guidelines for evaluation of
 * typing test / DEST scripts (English/Hindi)": full mistakes (omission, substitution, addition,
 * repetition, incomplete word) and half mistakes (spacing, punctuation), at most one full mistake
 * per passage word. Capitalisation does not apply to Indic scripts.
 *
 * This module is new and separate from the English typing-core contract; it never changes English
 * WPM or accuracy.
 */

export type MistakeKind = 'omission' | 'substitution' | 'addition' | 'repetition' | 'incomplete' | 'spacing' | 'punctuation';

export interface WordDiff {
  kind: 'match' | MistakeKind;
  /** Passage word(s) this entry covers, joined with a space for merges. */
  expected: string;
  /** What was typed for it, joined with a space for splits. */
  typed: string;
  /** 0 for a match, 0.5 for a half mistake, 1 for a full mistake. */
  weight: 0 | 0.5 | 1;
}

export interface RuleSet {
  id: string;
  name: string;
  source: string;
  /** Punctuation-only differences count as half mistakes (otherwise full). */
  punctuationIsHalf: boolean;
  /** Missing or extra spaces inside a word count as half mistakes (otherwise full). */
  spacingIsHalf: boolean;
  /** A half-typed last word (cut off by the timer) counts as an incomplete word. */
  scoreTrailingPartialWord: boolean;
}

export const SSC_RULES: RuleSet = {
  id: 'ssc-2022',
  name: 'SSC typing / DEST evaluation',
  source: 'Staff Selection Commission, Revised guidelines for evaluation of typing test/DEST scripts (English/Hindi), 2022.',
  punctuationIsHalf: true,
  spacingIsHalf: true,
  scoreTrailingPartialWord: true,
};

/** Practice scoring: forgiving with a word the timer cut off. */
export const PRACTICE_RULES: RuleSet = {
  ...SSC_RULES,
  id: 'practice',
  name: 'SparowType practice',
  source: 'SSC categories; a word cut off by the timer is not counted.',
  scoreTrailingPartialWord: false,
};

const PUNCTUATION = /[\p{P}\u0964\u0965]/gu;

export function tokenize(text: string): string[] {
  return text.normalize('NFC').split(/\s+/u).filter(Boolean);
}

function stripPunctuation(word: string): string {
  return word.replace(PUNCTUATION, '');
}

interface Step {
  di: number;
  dj: number;
  cost: number;
  kind: WordDiff['kind'];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface ScoreInput {
  passage: string;
  typed: string;
  elapsedMs: number;
  keyDepressions: number;
  rules?: RuleSet;
}

export interface ScoreResult {
  diffs: WordDiff[];
  fullMistakes: number;
  halfMistakes: number;
  /** Full mistakes + half mistakes ÷ 2. */
  mistakes: number;
  typedWords: number;
  attemptedPassageWords: number;
  minutes: number;
  /** Words typed per minute, mistakes included. */
  grossWpm: number;
  /** (Words typed − mistakes) per minute. */
  netWpm: number;
  /** Physical key presses (backspace included) ÷ 5 per minute. */
  keystrokeWpm: number;
  /**
   * Key depressions per hour counted from the submitted text (characters, one space between words),
   * the way an examiner counts a typed script. Typing and deleting does not raise it. Used for pass rules.
   */
  kdph: number;
  /** Every physical key press per hour, backspace included. Shown for practice; never used to pass. */
  keyPressesPerHour: number;
  /** (Words typed − mistakes) ÷ words typed × 100. */
  accuracy: number;
  /** Mistakes × 100 ÷ passage words attempted. */
  errorPercent: number;
}

/** Aligns typed words with the passage and classifies every difference. */
export function alignWords(
  passageWords: readonly string[],
  typedWords: readonly string[],
  rules: RuleSet = SSC_RULES,
  /** False when the typed text ends in a space: the last word is finished, so it cannot be "incomplete". */
  lastWordOpen = true,
): { diffs: WordDiff[]; attempted: number } {
  const m = typedWords.length;
  // Passage words far past what was typed can only be the untyped tail, which is never scored.
  // The slack lets a candidate skip up to 200 words (a whole line or paragraph) and still align.
  const n = Math.min(passageWords.length, m + 200);
  const P = passageWords.slice(0, n);
  const T = typedWords;
  const width = m + 1;
  const cost = new Float64Array((n + 1) * width).fill(Number.POSITIVE_INFINITY);
  const back = new Int32Array((n + 1) * width).fill(-1);
  const stepAt: Step[] = [];
  const at = (i: number, j: number) => i * width + j;
  cost[at(0, 0)] = 0;
  const halfSpacing = rules.spacingIsHalf ? 0.5 : 1;
  const halfPunct = rules.punctuationIsHalf ? 0.5 : 1;

  const relax = (i: number, j: number, step: Step) => {
    const ni = i + step.di;
    const nj = j + step.dj;
    if (ni > n || nj > m) return;
    const candidate = cost[at(i, j)] + step.cost;
    const index = at(ni, nj);
    // Prefer lower cost; on a tie keep the first (diagonal steps are tried first).
    if (candidate < cost[index] - 1e-9) {
      cost[index] = candidate;
      stepAt.push(step);
      back[index] = stepAt.length - 1;
    }
  };

  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      if (!Number.isFinite(cost[at(i, j)])) continue;
      if (i < n && j < m) {
        const expected = P[i];
        const typed = T[j];
        if (expected === typed) relax(i, j, { di: 1, dj: 1, cost: 0, kind: 'match' });
        else if (stripPunctuation(expected) === stripPunctuation(typed) && stripPunctuation(expected) !== '') relax(i, j, { di: 1, dj: 1, cost: halfPunct, kind: 'punctuation' });
        else if (lastWordOpen && j === m - 1 && expected.startsWith(typed)) relax(i, j, { di: 1, dj: 1, cost: 1, kind: 'incomplete' });
        else relax(i, j, { di: 1, dj: 1, cost: 1, kind: 'substitution' });
      }
      if (i + 1 < n + 1 && j < m && i + 2 <= n && T[j] === P[i] + P[i + 1]) relax(i, j, { di: 2, dj: 1, cost: halfSpacing, kind: 'spacing' });
      if (i < n && j + 2 <= m && T[j] + T[j + 1] === P[i]) relax(i, j, { di: 1, dj: 2, cost: halfSpacing, kind: 'spacing' });
      if (i < n) relax(i, j, { di: 1, dj: 0, cost: 1, kind: 'omission' });
      if (j < m) relax(i, j, { di: 0, dj: 1, cost: 1, kind: (j > 0 && T[j] === T[j - 1]) || (j + 1 < m && T[j] === T[j + 1]) ? 'repetition' : 'addition' });
    }
  }

  // The untyped tail is free: end at the passage word that gives the lowest cost (latest on a tie).
  let endI = 0;
  for (let i = 0; i <= n; i += 1) {
    if (cost[at(i, m)] <= cost[at(endI, m)] + 1e-9) endI = i;
  }

  const diffs: WordDiff[] = [];
  let i = endI;
  let j = m;
  while (i > 0 || j > 0) {
    const stepIndex = back[at(i, j)];
    if (stepIndex < 0) break;
    const step = stepAt[stepIndex];
    const pi = i - step.di;
    const pj = j - step.dj;
    const expected = P.slice(pi, i).join(' ');
    const typed = T.slice(pj, j).join(' ');
    const weight = (step.cost === 0 ? 0 : step.cost === 0.5 ? 0.5 : 1) as WordDiff['weight'];
    diffs.push({ kind: step.kind, expected, typed, weight });
    i = pi;
    j = pj;
  }
  diffs.reverse();

  if (!rules.scoreTrailingPartialWord) {
    const last = diffs[diffs.length - 1];
    if (last && last.kind === 'incomplete') {
      diffs.pop();
      return { diffs, attempted: endI - 1 };
    }
  }
  return { diffs, attempted: endI };
}

/** Characters in the submitted text, with runs of whitespace counted as one space. */
function textKeyDepressions(typed: string): number {
  return [...typed.normalize('NFC').replace(/\s+/gu, ' ').trim()].length;
}

export function scoreTyping({ passage, typed, elapsedMs, keyDepressions, rules = SSC_RULES }: ScoreInput): ScoreResult {
  const passageWords = tokenize(passage);
  const allTyped = tokenize(typed);
  const { diffs, attempted } = alignWords(passageWords, allTyped, rules, !/\s$/u.test(typed));
  // Count words from the alignment, so a last word dropped by practice rules is not counted either.
  const typedWords = diffs.reduce((sum, diff) => sum + (diff.typed ? diff.typed.split(' ').length : 0), 0);
  const fullMistakes = diffs.filter((diff) => diff.weight === 1).length;
  const halfMistakes = diffs.filter((diff) => diff.weight === 0.5).length;
  const mistakes = fullMistakes + halfMistakes / 2;
  const minutes = Math.max(elapsedMs, 1000) / 60000;
  const grossWpm = typedWords / minutes;
  const netWpm = Math.max(0, (typedWords - mistakes) / minutes);
  return {
    diffs,
    fullMistakes,
    halfMistakes,
    mistakes: round2(mistakes),
    typedWords,
    attemptedPassageWords: attempted,
    minutes: round2(minutes),
    grossWpm: round2(grossWpm),
    netWpm: round2(netWpm),
    keystrokeWpm: round2(keyDepressions / 5 / minutes),
    kdph: Math.round((textKeyDepressions(typed) / minutes) * 60),
    keyPressesPerHour: Math.round((keyDepressions / minutes) * 60),
    accuracy: typedWords ? round2(Math.max(0, ((typedWords - mistakes) / typedWords) * 100)) : 0,
    errorPercent: attempted ? round2((mistakes * 100) / attempted) : 0,
  };
}
