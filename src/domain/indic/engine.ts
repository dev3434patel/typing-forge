import type { IndicLayout, KeyStroke } from './types';
import { altCodeCharacter, LEGACY_ENCODINGS, legacyBufferToUnicode } from './legacy';
import { US_QWERTY_KEYS } from './layouts/remington-gail';

/**
 * Indic input engine: turns physical keystrokes (KeyboardEvent.code) into Unicode text for one
 * layout, independent of the operating system's keyboard settings.
 *
 * Pure and deterministic: every method returns a new state, so tests can replay keystrokes.
 */

const HALANT = '\u094D';
const SHORT_I = '\u093F';
const REPH = '\u0930\u094D';
const RAKAR = '\u094D\u0930';
const NUKTA = '\u093C';
const ZWJ = '\u200D';

/** Devanagari consonants, including precomposed nukta letters. */
export function isDevanagariConsonant(char: string | undefined): boolean {
  if (!char) return false;
  const point = char.codePointAt(0) ?? 0;
  return (point >= 0x0915 && point <= 0x0939) || (point >= 0x0958 && point <= 0x095f);
}

/** Dependent signs that sit on a syllable: nukta, matras, candrabindu, anusvara, visarga. */
function isSyllableSign(char: string | undefined): boolean {
  if (!char) return false;
  const point = char.codePointAt(0) ?? 0;
  return point === 0x093c || (point >= 0x093e && point <= 0x094c) || (point >= 0x0901 && point <= 0x0903) || point === 0x0962 || point === 0x0963;
}

export interface EngineState {
  /** Finished text, in Unicode logical order. */
  text: string;
  /**
   * Typewriter layouts: a short-i typed before its consonant waits here, and the consonant or
   * conjunct being typed after it collects in `cluster` until it is complete.
   */
  pendingShortI: boolean;
  cluster: string;
  /** True right after a waiting short-i was placed, so a following rakar or nukta can slot in before it. */
  shortIJustPlaced: boolean;
  /** Physical key presses that produced or changed text (backspace included). */
  keyDepressions: number;
  /** How often Backspace took something away. `keyDepressions` then holds more than the text on the page took. */
  deleted?: number;
  /** Legacy-font layouts: the typed text in the font's own encoding (Kruti Dev / DevLys). */
  legacy?: string;
}

export const emptyState = (): EngineState => ({ text: '', pendingShortI: false, cluster: '', shortIJustPlaced: false, keyDepressions: 0 });

/** Key spec used in layout maps: "Shift+AltGr+KeyA"; an Alt code is "Alt+0161". */
export function keySpec(stroke: KeyStroke): string {
  if (stroke.code === 'AltCode') return `Alt+${stroke.altCode ?? ''}`;
  return `${stroke.shift ? 'Shift+' : ''}${stroke.altGraph ? 'AltGr+' : ''}${stroke.code}`;
}

/** US-keyboard character for a key spec ("Shift+Digit1" -> "!"), used by legacy-font layouts. */
const US_CHAR_BY_SPEC: ReadonlyMap<string, string> = new Map(Object.entries(US_QWERTY_KEYS).map(([char, spec]) => [spec, char]));

function pressLegacy(layout: IndicLayout, state: EngineState, stroke: KeyStroke): PressResult {
  const encoding = LEGACY_ENCODINGS[layout.legacy!.encoding];
  const char = stroke.code === 'AltCode' ? altCodeCharacter(stroke.altCode ?? '') : stroke.altGraph ? undefined : US_CHAR_BY_SPEC.get(keySpec(stroke));
  if (!char) return { state, accepted: false };
  const legacy = (state.legacy ?? '') + char;
  return { state: { ...state, legacy, text: legacyBufferToUnicode(encoding, legacy), keyDepressions: state.keyDepressions + 1 }, accepted: true };
}

/** Text as it should look on screen while typing (a waiting short-i shows before its cluster). */
export function displayText(state: EngineState): string {
  return state.pendingShortI ? state.text + SHORT_I + state.cluster : state.text;
}

/**
 * Text in Unicode logical order, used for scoring. A waiting short-i is placed after its cluster
 * when the cluster is complete; otherwise it stays where it was typed (never after a halant).
 */
export function committedText(state: EngineState): string {
  if (!state.pendingShortI) return state.text;
  return clusterComplete(state.cluster) ? state.text + state.cluster + SHORT_I : state.text + SHORT_I + state.cluster;
}

function applyContext(layout: IndicLayout, text: string, spec: string): string | null {
  // Longest context first, so "क्‍" + ा wins over a shorter match.
  let best: { context: string; output: string } | null = null;
  for (const rule of layout.contextRules) {
    if (rule.key !== spec || !text.endsWith(rule.context)) continue;
    if (!best || rule.context.length > best.context.length) best = rule;
  }
  return best ? text.slice(0, text.length - best.context.length) + best.output : null;
}

/** Index where the syllable at the end of `text` starts (its first consonant), or -1. */
function syllableStart(text: string): number {
  const chars = [...text];
  let index = chars.length - 1;
  while (index >= 0 && isSyllableSign(chars[index])) index -= 1;
  if (index < 0 || !isDevanagariConsonant(chars[index])) return -1;
  // Walk back over conjunct members: consonant + halant + consonant ...
  while (index >= 2 && chars[index - 1] === HALANT && isDevanagariConsonant(chars[index - 2])) index -= 2;
  return chars.slice(0, index).join('').length;
}

/** True when `cluster` holds a consonant and does not end in a halant (the conjunct is complete). */
function clusterComplete(cluster: string): boolean {
  const chars = [...cluster];
  const last = chars[chars.length - 1];
  if (!chars.some(isDevanagariConsonant)) return false;
  if (last === HALANT || last === ZWJ) return false;
  return isDevanagariConsonant(last) || last === NUKTA;
}

/** Output starts a consonant cluster (a consonant or a half form). */
function startsCluster(output: string): boolean {
  return isDevanagariConsonant([...output][0]);
}

/** Output can extend a cluster that is still being typed: a consonant, half form, halant, rakar, nukta or ZWJ. */
function growsCluster(cluster: string, output: string): boolean {
  if (startsCluster(output)) return true;
  if (cluster === '') return false;
  return output.startsWith(HALANT) || output === NUKTA || output === ZWJ;
}

export interface PressResult {
  state: EngineState;
  /** False when the key has no meaning in this layout (the press is ignored). */
  accepted: boolean;
}

/** Applies one key press. Unknown keys are ignored and leave the state unchanged. */
export function press(layout: IndicLayout, state: EngineState, stroke: KeyStroke): PressResult {
  if (layout.legacy) return pressLegacy(layout, state, stroke);
  const spec = keySpec(stroke);
  // Unicode layouts: an Alt code of 256 or more inserts that code point, as Windows rich-text boxes do.
  const altChar = stroke.code === 'AltCode' && layout.altCodes ? altCodeCharacter(stroke.altCode ?? '') : null;
  const output = altChar && (altChar.codePointAt(0) ?? 0) >= 0x0900 ? altChar : layout.keymap[spec];
  const typewriter = layout.typewriter;
  if (output === undefined) return { state, accepted: false };
  const next: EngineState = { ...state, keyDepressions: state.keyDepressions + 1 };

  if (!typewriter) {
    next.text = applyContext(layout, state.text, spec) ?? state.text + output;
    next.shortIJustPlaced = false;
    return { state: next, accepted: true };
  }

  // Typewriter layouts (Remington GAIL, Kruti Dev keystrokes).
  if (state.pendingShortI) {
    if (output === SHORT_I) {
      // A second short-i: give up on the first, keep it where it was typed.
      next.text = state.text + SHORT_I + state.cluster;
      next.cluster = '';
      return { state: next, accepted: true };
    }
    const contextual = applyContext(layout, state.cluster, spec);
    const grown = contextual ?? (growsCluster(state.cluster, output) ? state.cluster + output : null);
    if (grown === null) {
      // Nothing that can finish the cluster (a space, sign or punctuation): the short-i stays where it
      // was typed (a stray matra), and whatever was typed after it follows in order.
      next.text = state.text + SHORT_I + state.cluster + output;
      next.pendingShortI = false;
      next.cluster = '';
      next.shortIJustPlaced = false;
      return { state: next, accepted: true };
    }
    if (clusterComplete(grown)) {
      next.text = state.text + grown + SHORT_I;
      next.pendingShortI = false;
      next.cluster = '';
      next.shortIJustPlaced = true;
      return { state: next, accepted: true };
    }
    next.cluster = grown;
    return { state: next, accepted: true };
  }

  if (typewriter.preBaseShortI && output === SHORT_I) {
    next.pendingShortI = true;
    next.cluster = '';
    next.shortIJustPlaced = false;
    return { state: next, accepted: true };
  }

  // Typed right after a consonant whose short-i was just placed: a rakar or nukta slots in before the
  // matra, and a halant reopens the cluster (ि द ् ध → द्धि), so the short-i waits for the whole conjunct.
  if (state.shortIJustPlaced && state.text.endsWith(SHORT_I)) {
    const base = state.text.slice(0, -SHORT_I.length);
    if (output === RAKAR && !base.endsWith(RAKAR)) {
      next.text = base + RAKAR + SHORT_I;
      next.shortIJustPlaced = true;
      return { state: next, accepted: true };
    }
    if (output === NUKTA && !base.endsWith(NUKTA)) {
      next.text = (applyContext(layout, base, spec) ?? base + NUKTA) + SHORT_I;
      next.shortIJustPlaced = true;
      return { state: next, accepted: true };
    }
    if (output === HALANT) {
      const start = syllableStart(base);
      if (start >= 0) {
        next.text = base.slice(0, start);
        next.cluster = base.slice(start) + HALANT;
        next.pendingShortI = true;
        next.shortIJustPlaced = false;
        return { state: next, accepted: true };
      }
    }
  }

  const contextual = applyContext(layout, state.text, spec);
  if (contextual !== null) {
    next.text = contextual;
    next.shortIJustPlaced = false;
    return { state: next, accepted: true };
  }

  if (typewriter.postTypedReph && spec === typewriter.rephKey && output === REPH) {
    const start = syllableStart(state.text);
    next.text = start >= 0 ? state.text.slice(0, start) + REPH + state.text.slice(start) : state.text + REPH;
    next.shortIJustPlaced = false;
    return { state: next, accepted: true };
  }

  next.text = state.text + output;
  next.shortIJustPlaced = false;
  return { state: next, accepted: true };
}

/**
 * Backspace. Unicode layouts remove one Unicode code point, as Windows Indic input does. Legacy-font
 * layouts remove one legacy character (one glyph), as a Kruti Dev text box does; pass the layout.
 */
export function backspace(state: EngineState, layout?: IndicLayout): EngineState {
  if (layout?.legacy) {
    const encoding = LEGACY_ENCODINGS[layout.legacy.encoding];
    const legacy = (state.legacy ?? '').slice(0, -1);
    return { ...state, legacy, text: legacyBufferToUnicode(encoding, legacy), keyDepressions: state.keyDepressions + 1, deleted: (state.deleted ?? 0) + 1 };
  }
  const next: EngineState = { ...state, keyDepressions: state.keyDepressions + 1, shortIJustPlaced: false, deleted: (state.deleted ?? 0) + 1 };
  if (state.pendingShortI) {
    if (state.cluster) {
      const chars = [...state.cluster];
      chars.pop();
      next.cluster = chars.join('');
      // Deleting a halant can leave a complete consonant: the short-i goes after it, as on typing.
      if (clusterComplete(next.cluster)) {
        next.text = state.text + next.cluster + SHORT_I;
        next.cluster = '';
        next.pendingShortI = false;
        next.shortIJustPlaced = true;
      }
    } else {
      next.pendingShortI = false;
    }
    return next;
  }
  const chars = [...state.text];
  chars.pop();
  next.text = chars.join('');
  // Back on a placed short-i (कि after deleting a space): a rakar, nukta or halant can slot in again.
  const before = chars[chars.length - 2];
  next.shortIJustPlaced = chars[chars.length - 1] === SHORT_I && (isDevanagariConsonant(before) || before === NUKTA);
  return next;
}

/** Replays a list of strokes; "Backspace" codes delete. Handy for tests and replays. */
export function replay(layout: IndicLayout, strokes: readonly KeyStroke[], from: EngineState = emptyState()): EngineState {
  let state = from;
  for (const stroke of strokes) {
    state = stroke.code === 'Backspace' ? backspace(state, layout) : press(layout, state, stroke).state;
  }
  return state;
}

/** Parses a key-spec string such as "Shift+KeyA" back into a stroke. */
export function parseSpec(spec: string): KeyStroke {
  if (spec.startsWith('Alt+')) return { code: 'AltCode', altCode: spec.slice(4) };
  const parts = spec.split('+');
  const code = parts[parts.length - 1];
  return { code, shift: parts.includes('Shift'), altGraph: parts.includes('AltGr') };
}
