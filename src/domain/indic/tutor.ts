import { planKeystrokes } from './inverse';
import type { IndicLayout } from './types';
import frequency from './words/frequency.json';
import conjuncts from './words/conjuncts.json';
import administrative from './words/administrative.json';

/**
 * Lesson path for the Hindi tutor. Lessons are defined by physical keys, so the same path works for
 * every layout: each lesson adds a group of keys, and its drill uses real words that need only the keys
 * learnt so far (planned with planKeystrokes for the chosen layout).
 */
export type LessonId =
  | 'home'
  | 'top'
  | 'bottom'
  | 'home-shift'
  | 'top-shift'
  | 'bottom-shift'
  | 'numbers'
  | 'common'
  | 'conjuncts'
  | 'office';

export interface Lesson {
  id: LessonId;
  en: string;
  hi: string;
  /** Key codes this lesson adds (normal layer unless shift is set). */
  codes: readonly string[];
  shift?: boolean;
  /** Word-list lessons draw from a list instead of adding keys. */
  list?: 'frequency' | 'conjuncts' | 'administrative';
}

const HOME = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];
const TOP = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'];
const BOTTOM = ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'];
const NUMBERS = ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];

export const LESSONS: readonly Lesson[] = [
  { id: 'home', en: 'Home row', hi: 'मध्य पंक्ति', codes: HOME },
  { id: 'top', en: 'Top row', hi: 'ऊपरी पंक्ति', codes: TOP },
  { id: 'bottom', en: 'Bottom row', hi: 'निचली पंक्ति', codes: BOTTOM },
  { id: 'home-shift', en: 'Home row with Shift', hi: 'शिफ़्ट के साथ मध्य पंक्ति', codes: HOME, shift: true },
  { id: 'top-shift', en: 'Top row with Shift', hi: 'शिफ़्ट के साथ ऊपरी पंक्ति', codes: TOP, shift: true },
  { id: 'bottom-shift', en: 'Bottom row with Shift', hi: 'शिफ़्ट के साथ निचली पंक्ति', codes: BOTTOM, shift: true },
  { id: 'numbers', en: 'Number row', hi: 'संख्या पंक्ति', codes: NUMBERS },
  { id: 'common', en: 'The 300 most common words', hi: '300 सबसे आम शब्द', codes: [], list: 'frequency' },
  { id: 'conjuncts', en: 'Conjunct letters', hi: 'संयुक्त अक्षर', codes: [], list: 'conjuncts' },
  { id: 'office', en: 'Office and exam words', hi: 'कार्यालय और परीक्षा के शब्द', codes: [], list: 'administrative' },
];

const LISTS: Record<NonNullable<Lesson['list']>, readonly string[]> = {
  frequency: (frequency as { words: string[] }).words,
  conjuncts: (conjuncts as { words: string[] }).words,
  administrative: (administrative as { words: string[] }).words,
};

/** Key specs ("KeyF", "Shift+KeyF") a learner knows after finishing lessons up to and including `index`. */
export function keysUpTo(index: number): Set<string> {
  const keys = new Set<string>(['Space']);
  for (const lesson of LESSONS.slice(0, index + 1)) {
    for (const code of lesson.codes) keys.add(lesson.shift ? `Shift+${code}` : code);
  }
  return keys;
}

/** The characters a lesson introduces on this layout, for the lesson card. */
export function lessonCharacters(layout: IndicLayout, lesson: Lesson): string[] {
  return lesson.codes.map((code) => layout.keymap[lesson.shift ? `Shift+${code}` : code]).filter((char): char is string => Boolean(char));
}

const planCache = new WeakMap<IndicLayout, Map<string, readonly string[] | null>>();
function keysFor(layout: IndicLayout, word: string): readonly string[] | null {
  let cache = planCache.get(layout);
  if (!cache) planCache.set(layout, (cache = new Map()));
  if (!cache.has(word)) {
    const plan = planKeystrokes(layout, word);
    cache.set(word, plan.untypeable.length ? null : plan.keys);
  }
  return cache.get(word) ?? null;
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
 * Drill words for a lesson: real words typeable with the keys learnt so far that use at least one of
 * the lesson's new keys. When too few real words exist (early lessons on some layouts), the drill adds
 * short groups of the new characters so the keys are still practised.
 */
export function lessonDrill(layout: IndicLayout, lessonIndex: number, count = 24, seed = 1): string[] {
  const lesson = LESSONS[lessonIndex];
  const random = mulberry(seed);
  if (lesson.list) {
    const source = lesson.list === 'frequency' ? LISTS.frequency.slice(0, 300) : LISTS[lesson.list];
    const typeable = source.filter((word) => keysFor(layout, word));
    return Array.from({ length: Math.min(count, typeable.length) }, () => typeable[Math.floor(random() * typeable.length)]);
  }
  const known = keysUpTo(lessonIndex);
  const fresh = new Set(lesson.codes.map((code) => (lesson.shift ? `Shift+${code}` : code)));
  const words = [...LISTS.frequency, ...LISTS.administrative].filter((word) => {
    const keys = keysFor(layout, word);
    return keys !== null && keys.every((key) => known.has(key)) && keys.some((key) => fresh.has(key));
  });
  const unique = [...new Set(words)];
  const drill: string[] = [];
  for (let i = 0; i < count && unique.length; i += 1) drill.push(unique[Math.floor(random() * unique.length)]);
  if (drill.length < count) {
    const chars = lessonCharacters(layout, lesson).filter((char) => !/^\s$/u.test(char));
    while (drill.length < count && chars.length) {
      const size = 2 + Math.floor(random() * 2);
      drill.push(Array.from({ length: size }, () => chars[Math.floor(random() * chars.length)]).join(''));
    }
  }
  return drill;
}

/* ---------- Spaced repetition (Leitner boxes) ---------- */

export interface ReviewCard {
  word: string;
  /** Box 0..4; a word in a higher box comes back later. */
  box: number;
  due: number;
}

const BOX_DAYS = [0, 1, 3, 7, 16];
const DAY = 86_400_000;

export function scheduleReview(cards: readonly ReviewCard[], word: string, correct: boolean, now = Date.now()): ReviewCard[] {
  const existing = cards.find((card) => card.word === word);
  const box = correct ? Math.min(BOX_DAYS.length - 1, (existing?.box ?? -1) + 1) : 0;
  const next: ReviewCard = { word, box, due: now + BOX_DAYS[box] * DAY };
  return [next, ...cards.filter((card) => card.word !== word)];
}

export function addReviewWords(cards: readonly ReviewCard[], words: readonly string[], now = Date.now()): ReviewCard[] {
  const known = new Set(cards.map((card) => card.word));
  return [...[...new Set(words)].filter((word) => !known.has(word)).map((word) => ({ word, box: 0, due: now })), ...cards];
}

export function dueWords(cards: readonly ReviewCard[], now = Date.now(), limit = 24): string[] {
  const due = cards.filter((card) => card.due <= now).sort((a, b) => a.box - b.box || a.due - b.due);
  return [...new Set(due.map((card) => card.word))].slice(0, limit);
}

/** Adaptive drill: words that need the learner's weakest keys, most-missed key first. */
export function weakKeyDrill(layout: IndicLayout, keyErrors: Readonly<Record<string, number>>, count = 24, seed = 1): string[] {
  const weak = Object.entries(keyErrors)
    .filter(([, errors]) => errors > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([key]) => key);
  if (!weak.length) return [];
  const random = mulberry(seed);
  const pool = [...new Set([...LISTS.frequency, ...LISTS.administrative])].filter((word) => {
    const keys = keysFor(layout, word);
    return keys !== null && keys.some((key) => weak.includes(key));
  });
  return Array.from({ length: Math.min(count, pool.length) }, () => pool[Math.floor(random() * pool.length)]);
}
