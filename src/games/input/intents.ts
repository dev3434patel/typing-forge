/** Mode ids that still carry an input policy (legacy arcade ids are kept for the typing simulator). */
type GameId = 'word-invaders' | 'ghost-gp' | 'daily-gauntlet' | 'rhythm-typing' | 'key-tower' | 'snake-words' | 'lava-rise' | 'boss-duel';

export type InputSource = 'key' | 'ime' | 'soft';
export type SpecialAction = 'pause' | 'emp' | 'release-lock' | 'retry' | 'menu';
export type RejectionReason = 'repeat' | 'composing' | 'shortcut' | 'paused' | 'paste' | 'blurred';

export type InputIntent =
  | { kind: 'char'; char: string; code: string | null; t: number; source: InputSource }
  | { kind: 'backspace'; t: number }
  | { kind: 'commit'; t: number }
  | { kind: 'special'; action: SpecialAction; t: number }
  | { kind: 'rejected'; reason: RejectionReason; raw: string; t: number };

export type BackspacePolicy = 'release-lock' | 'edit-buffer' | 'disabled' | 'boss-adaptive';
export type ModeTargetId = GameId | 'signal-run' | 'accuracy-challenge';

export interface ModeInputPolicy {
  modeId: ModeTargetId;
  backspace: BackspacePolicy;
  commitOnEnter: boolean;
  commitOnSpace: boolean;
  enterAction: SpecialAction | null;
  caseSensitiveDefault: boolean;
}

export const MODE_INPUT_POLICIES: Readonly<Record<ModeTargetId, ModeInputPolicy>> = {
  'word-invaders': {
    modeId: 'word-invaders',
    backspace: 'release-lock',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: 'emp',
    caseSensitiveDefault: false,
  },
  'key-tower': {
    modeId: 'key-tower',
    backspace: 'release-lock',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'lava-rise': {
    modeId: 'lava-rise',
    backspace: 'release-lock',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'snake-words': {
    modeId: 'snake-words',
    backspace: 'release-lock',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'ghost-gp': {
    modeId: 'ghost-gp',
    backspace: 'edit-buffer',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'daily-gauntlet': {
    modeId: 'daily-gauntlet',
    backspace: 'edit-buffer',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'rhythm-typing': {
    modeId: 'rhythm-typing',
    backspace: 'disabled',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'boss-duel': {
    modeId: 'boss-duel',
    backspace: 'boss-adaptive',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'signal-run': {
    modeId: 'signal-run',
    backspace: 'edit-buffer',
    commitOnEnter: true,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: false,
  },
  'accuracy-challenge': {
    modeId: 'accuracy-challenge',
    backspace: 'edit-buffer',
    commitOnEnter: false,
    commitOnSpace: false,
    enterAction: null,
    caseSensitiveDefault: true,
  },
};

const CURLY_SINGLE_QUOTES = /[\u2018\u2019\u201B\u2032\u02BC]/gu;
const CURLY_DOUBLE_QUOTES = /[\u201C\u201D\u201F\u2033]/gu;

/**
 * Normalize text to Unicode NFC and optionally fold typographic curly quotes
 * and apostrophes to ASCII equivalents (§4.2 rule 11).
 */
export function normalizeInputText(value: string, strictQuotes = false): string {
  const nfc = value.normalize('NFC');
  if (strictQuotes) return nfc;
  return nfc.replace(CURLY_SINGLE_QUOTES, "'").replace(CURLY_DOUBLE_QUOTES, '"');
}

export interface MatchOptions {
  caseSensitive?: boolean;
  strictQuotes?: boolean;
}

/**
 * Compare a typed grapheme against an expected target grapheme using NFC,
 * optional smart-quote folding, and case-insensitivity by default (§4.2 rules 10–11).
 * Returns the canonical target grapheme when matched so downstream scorers
 * record the exact expected character without false case/quote mismatches.
 */
export function resolveMatchedGrapheme(
  typed: string,
  expected: string | undefined,
  options: MatchOptions = {},
): { matched: boolean; normalizedTyped: string; effectiveChar: string } {
  const normalizedTyped = normalizeInputText(typed, options.strictQuotes ?? false);
  if (!expected) {
    return { matched: false, normalizedTyped, effectiveChar: normalizedTyped };
  }
  const normalizedExpected = normalizeInputText(expected, options.strictQuotes ?? false);
  if (normalizedTyped === normalizedExpected) {
    return { matched: true, normalizedTyped, effectiveChar: expected };
  }
  if (!options.caseSensitive && normalizedTyped.toLocaleLowerCase() === normalizedExpected.toLocaleLowerCase()) {
    return { matched: true, normalizedTyped, effectiveChar: expected };
  }
  return { matched: false, normalizedTyped, effectiveChar: normalizedTyped };
}

export function isInputDebugEnabled(
  search = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  try {
    return new URLSearchParams(search).get('debug') === 'input';
  } catch {
    return false;
  }
}
