import { alignWords, PRACTICE_RULES, type RuleSet } from './scoring';

/**
 * Where the typist is while typing. A word left out or typed twice must not make every later word wrong, so
 * each slip is aligned as on the result page, over a few words only: this runs after every typed word.
 * Only for the colours on the passage; the score is never taken from here.
 */
export interface Followed {
  /** One entry for each passage word passed so far. */
  states: ('ok' | 'bad')[];
  /** Passage index of the word to type now. */
  at: number;
}

/** Words that must match in a row before a slip counts as over. */
const SURE = 3;
/** Typed words looked at together, and how far ahead a skipped line or paragraph may reach. */
const WINDOW = 10;
const AHEAD = 230;

export function followPassage(passage: readonly string[], typed: readonly string[], rules: RuleSet = PRACTICE_RULES): Followed {
  const states: Followed['states'] = [];
  let next = 0;
  /** Typed words that fit further on in the passage: a longer part was left out. */
  const jump = (): boolean => {
    for (let to = states.length; to < Math.min(passage.length, states.length + AHEAD); to += 1) {
      for (let k = 0; k < WINDOW - SURE && next + k + SURE <= typed.length; k += 1) {
        if (typed[next + k] !== passage[to] || typed[next + k + 1] !== passage[to + 1] || typed[next + k + 2] !== passage[to + 2]) continue;
        while (states.length < to) states.push('bad');
        next += k;
        return true;
      }
    }
    return false;
  };
  while (next < typed.length && states.length < passage.length) {
    if (typed[next] === passage[states.length]) {
      states.push('ok');
      next += 1;
      continue;
    }
    // One wrong word with the right ones behind it is the usual slip, and needs no closer look.
    const here = states.length;
    if (next + SURE < typed.length && [1, 2, 3].every((k) => typed[next + k] === passage[here + k])) {
      states.push('bad');
      next += 1;
      continue;
    }
    const words = typed.slice(next, next + WINDOW);
    const { diffs } = alignWords(passage.slice(states.length, states.length + WINDOW * 3), words, rules, false);
    const sure = diffs.findIndex((_, index) => index > 0 && index + SURE <= diffs.length && diffs.slice(index, index + SURE).every((diff) => diff.kind === 'match'));
    if (sure < 0 && jump()) continue;
    // Without a sure place only the first half is settled: the words after it can still change the picture.
    const settled = sure > 0 ? sure : next + words.length >= typed.length ? diffs.length : Math.ceil(diffs.length / 2);
    for (const diff of diffs.slice(0, settled)) {
      if (diff.expected) for (const _ of diff.expected.split(' ')) states.push(diff.kind === 'match' ? 'ok' : 'bad');
      if (diff.typed) next += diff.typed.split(' ').length;
    }
  }
  return { states, at: states.length };
}
