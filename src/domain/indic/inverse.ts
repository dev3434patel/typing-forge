import { committedText, parseSpec, replay, type EngineState } from './engine';
import { textToKeystrokes as directPlan } from './keystrokes';
import { altCodeFor, LEGACY_ENCODINGS } from './legacy';
import { US_QWERTY_KEYS } from './layouts/remington-gail';
import type { IndicLayout, KeyStroke } from './types';

/**
 * textToKeystrokes for every layout family: the shortest key sequence that types `text` on `layout`.
 *
 * - InScript: one key per character, in Unicode order.
 * - Remington (typewriter): the text is put into typewriter order first (ि before its cluster on GAIL,
 *   reph after its syllable), then split into key outputs with the fewest presses.
 * - Kruti Dev / DevLys: the text is converted to the legacy encoding and each legacy character becomes
 *   its US key, or an Alt code when no key types it.
 *
 * Every plan is replayed through the forward engine before it is returned; words whose replay does not
 * give back the exact text are reported in `untypeable` instead of being guessed.
 */
export interface KeyPlan {
  /** Key specs, e.g. "KeyF", "Shift+KeyZ", "Alt+0161", "Space". */
  keys: string[];
  /** Characters (or words) that this layout cannot type. */
  untypeable: string[];
  /** Key depressions as an examiner counts them: one per key spec (an Alt code counts as one). */
  keyDepressions: number;
  /** Physical presses: Shift and AltGr add one each, an Alt code is Alt plus its digits. */
  physicalPresses: number;
}

const NFC = (value: string) => value.normalize('NFC');
const HALANT = '\u094D';
const SHORT_I = '\u093F';
const CONSONANT = '[\\u0915-\\u0939\\u0958-\\u095F]';
const CN = `${CONSONANT}\\u093C?`;
const CLUSTER = `(?:${CN}\\u094D)*${CN}`;
const MARKS = '[\\u0900-\\u0903\\u093E-\\u094C\\u0962\\u0963]';
/** An optional reph, a consonant cluster, then its signs. */
const SYLLABLE = new RegExp(`(\\u0930\\u094D(?=${CN}))?(${CLUSTER})(${MARKS}*)`, 'gu');

function physical(spec: string): number {
  if (spec.startsWith('Alt+')) return 1 + spec.length - 4;
  return 1 + (spec.includes('Shift+') ? 1 : 0) + (spec.includes('AltGr+') ? 1 : 0);
}

function finish(keys: string[], untypeable: string[]): KeyPlan {
  return { keys, untypeable, keyDepressions: keys.length, physicalPresses: keys.reduce((sum, spec) => sum + physical(spec), 0) };
}

/* ------------------------------------------------------------------ legacy */

const US_SPEC: ReadonlyMap<string, string> = new Map(Object.entries(US_QWERTY_KEYS));

function legacyPlan(layout: IndicLayout, text: string): KeyPlan {
  const encoding = LEGACY_ENCODINGS[layout.legacy!.encoding];
  const keys: string[] = [];
  const untypeable: string[] = [];
  for (const word of splitWords(text)) {
    if (word === ' ') {
      keys.push('Space');
      continue;
    }
    const legacy = encoding.fromUnicode(word);
    const wordKeys: string[] = [];
    let ok = true;
    for (const char of legacy) {
      const spec = US_SPEC.get(char);
      const alt = spec ? null : altCodeFor(char);
      if (spec) wordKeys.push(spec);
      else if (alt) wordKeys.push(`Alt+${alt}`);
      else ok = false;
    }
    if (ok && NFC(committedText(replay(layout, wordKeys.map(parseSpec)))) === NFC(word)) keys.push(...wordKeys);
    else untypeable.push(word);
  }
  return finish(keys, untypeable);
}

/* --------------------------------------------------------------- typewriter */

/** Split into words and single spaces, keeping other whitespace out (tests use single spaces). */
function splitWords(text: string): string[] {
  const parts: string[] = [];
  for (const piece of NFC(text).split(/( )/u)) if (piece) parts.push(piece);
  return parts;
}

const REPH_TOKEN = '\uE101';
const SHORT_I_TOKEN = '\uE100';

/** Puts a word in typewriter order with marker tokens for the reordering keys. */
export function typewriterOrder(word: string, preBaseShortI: boolean): string {
  return NFC(word).replace(SYLLABLE, (_match, reph: string | undefined, cluster: string, marks: string) => {
    const hasShortI = preBaseShortI && marks.includes(SHORT_I);
    let signs = hasShortI ? marks.replace(SHORT_I, '') : marks;
    const nasal = signs.replace(/[^\u0901\u0902]/gu, '');
    signs = signs.replace(/[\u0901\u0902]/gu, '');
    return (hasShortI ? SHORT_I_TOKEN : '') + cluster + signs + (reph ? REPH_TOKEN : '') + nasal;
  });
}

interface Candidate {
  output: string;
  keys: string[];
  cost: number;
}

/**
 * The AltGr signs of the typewriter layouts are on no chart, and many exam keyboards do not have them.
 * They are suggested only where no other keys type the letter.
 */
const OFF_CHART = 20;
const VARIANTS = [0, 1, 2, 3, 4, 5] as const;
type Variant = (typeof VARIANTS)[number];

const candidateCache = VARIANTS.map(() => new WeakMap<IndicLayout, Map<string, Candidate[]>>());

/**
 * Every output the layout can type in one go (a key, or a key sequence joined by a context rule).
 * `variant` 1 makes multi-key sequences expensive, for words where a sequence would trip another
 * context rule (आ + W makes ऑ, so आँ needs the single chandrabindu key).
 * From 2 on that key may be AltGr, from 4 on any key may.
 */
function candidates(layout: IndicLayout, variant: Variant): Map<string, Candidate[]> {
  const cached = candidateCache[variant].get(layout);
  if (cached) return cached;
  const best = new Map<string, Candidate>();
  const offer = (output: string, keys: string[]) => {
    const normal = NFC(output);
    if (!normal) return;
    const altGr = variant > 3 || (variant > 1 && normal === '\u0901') ? 1.5 : OFF_CHART;
    const cost = keys.reduce((sum, spec) => sum + 1 + (spec.includes('AltGr') ? altGr : 0) + (spec.includes('Shift') ? 0.01 : 0), 0) + (variant % 2 === 1 && keys.length > 1 ? 4 : 0);
    const known = best.get(normal);
    if (!known || cost < known.cost) best.set(normal, { output: normal, keys, cost });
  };
  const rephKey = layout.typewriter?.rephKey;
  for (const [spec, output] of Object.entries(layout.keymap)) {
    if (spec === rephKey || (output === SHORT_I && layout.typewriter?.preBaseShortI)) continue;
    offer(output, [spec]);
  }
  // Context rules (half form + bar = full letter, अ + ा = आ, nukta letters ...), applied until stable.
  for (let round = 0; round < 3; round += 1) {
    for (const rule of layout.contextRules) {
      const base = best.get(NFC(rule.context));
      if (base) offer(rule.output, [...base.keys, rule.key]);
    }
  }
  // A half conjunct on a key of its own (क्ष्) becomes whole in the same way.
  const bar = layout.contextRules.find((rule) => rule.context === `\u0915${HALANT}` && rule.output === '\u0915')?.key;
  if (bar) for (const base of [...best.values()]) if (base.keys.length === 1 && base.output.length > 2 && base.output.endsWith(HALANT)) offer(base.output.slice(0, -1), [...base.keys, bar]);
  const byFirst = new Map<string, Candidate[]>();
  for (const candidate of best.values()) {
    const first = candidate.output[0];
    const list = byFirst.get(first) ?? [];
    list.push(candidate);
    byFirst.set(first, list);
  }
  candidateCache[variant].set(layout, byFirst);
  return byFirst;
}

/** Fewest-press split of a typewriter-order string into key outputs (dynamic programming). */
function splitIntoKeys(layout: IndicLayout, visual: string, variant: Variant): string[] | null {
  const table = candidates(layout, variant);
  const n = visual.length;
  const cost = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
  const choice = new Array<string[] | null>(n + 1).fill(null);
  const from = new Array<number>(n + 1).fill(-1);
  cost[0] = 0;
  for (let i = 0; i < n; i += 1) {
    if (!Number.isFinite(cost[i])) continue;
    const char = visual[i];
    if (char === SHORT_I_TOKEN || char === REPH_TOKEN) {
      const spec = char === SHORT_I_TOKEN ? shortIKey(layout) : layout.typewriter!.rephKey;
      if (spec && cost[i] + 1 < cost[i + 1]) {
        cost[i + 1] = cost[i] + 1;
        choice[i + 1] = [spec];
        from[i + 1] = i;
      }
      continue;
    }
    for (const candidate of table.get(char) ?? []) {
      if (!visual.startsWith(candidate.output, i)) continue;
      const end = i + candidate.output.length;
      if (cost[i] + candidate.cost < cost[end] - 1e-9) {
        cost[end] = cost[i] + candidate.cost;
        choice[end] = candidate.keys;
        from[end] = i;
      }
    }
  }
  if (!Number.isFinite(cost[n])) return null;
  const keys: string[][] = [];
  for (let at = n; at > 0; at = from[at]) keys.push(choice[at]!);
  return keys.reverse().flat();
}

function shortIKey(layout: IndicLayout): string | undefined {
  return Object.entries(layout.keymap).find(([spec, output]) => output === SHORT_I && !spec.includes('AltGr'))?.[0];
}

function typewriterPlan(layout: IndicLayout, text: string): KeyPlan {
  const keys: string[] = [];
  const untypeable: string[] = [];
  const preBase = layout.typewriter!.preBaseShortI;
  for (const word of splitWords(text)) {
    if (word === ' ') {
      keys.push('Space');
      continue;
    }
    const tryOrders = [typewriterOrder(word, preBase)];
    // A word the reorder cannot express (stray signs) may still type in plain order.
    tryOrders.push(NFC(word));
    let placed = false;
    // Every way without AltGr first.
    for (const [variant, visual] of VARIANTS.flatMap((one) => tryOrders.map((order) => [one, order] as const))) {
      const wordKeys = splitIntoKeys(layout, visual, variant);
      if (!wordKeys || NFC(committedText(replay(layout, wordKeys.map(parseSpec)))) !== NFC(word)) continue;
      keys.push(...wordKeys);
      placed = true;
      break;
    }
    if (!placed) untypeable.push(word);
  }
  return finish(keys, untypeable);
}

/* ------------------------------------------------------------------ public */

export function planKeystrokes(layout: IndicLayout, text: string): KeyPlan {
  if (layout.legacy) return legacyPlan(layout, text);
  if (layout.typewriter) return typewriterPlan(layout, text);
  const plan = directPlan(layout, text);
  return finish(plan.keys, plan.untypeable);
}

/**
 * Keys the submitted text took on this layout. Without Backspace these are the keys that were pressed, the number the
 * counter shows. After Backspace the text is counted again: legacy fonts hold one character for each key, other layouts
 * take the plan above, never more than was pressed. Doubled spaces, and spaces before the first word, count for nothing.
 */
export function submittedKeys(layout: IndicLayout, state: EngineState): number {
  const typed = committedText(state);
  const tidy = (text: string) => text.replace(/\s+/gu, ' ').trimStart();
  const idle = (text: string) => [...text].length - [...tidy(text)].length;
  if (!state.deleted) return Math.max(0, state.keyDepressions - idle(typed));
  if (layout.legacy) return [...(state.legacy ?? '')].length - idle(state.legacy ?? '');
  const plan = planKeystrokes(layout, tidy(NFC(typed)));
  // Every deletion took back at least one press besides its own, so a sign that one key types (ज्ञ) is not counted as three.
  const most = Math.max(typed ? 1 : 0, state.keyDepressions - 2 * state.deleted);
  return Math.min(most, plan.keyDepressions + plan.untypeable.reduce((sum, word) => sum + [...word].length, 0));
}

/** Strokes for a plan, ready for `replay`. */
export function planStrokes(plan: KeyPlan): KeyStroke[] {
  return plan.keys.map(parseSpec);
}

/** Exposed for tests. */
export const __private = { HALANT };
