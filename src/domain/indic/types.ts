/**
 * Indic typing: shared types. This module is separate from the English typing-core
 * session contract (src/lib/typing-core). Nothing here changes English WPM or accuracy.
 */

/** BCP 47 language tags for the languages SparowType can test. */
export type IndicLanguageId =
  | 'hi'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'bn'
  | 'or'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml';

export type IndicScript =
  | 'Devanagari'
  | 'Gujarati'
  | 'Gurmukhi'
  | 'Bengali'
  | 'Oriya'
  | 'Tamil'
  | 'Telugu'
  | 'Kannada'
  | 'Malayalam';

export type LayoutFamily = 'inscript' | 'remington';

/** Physical key, as KeyboardEvent.code, with the modifier layer that was active. */
export interface KeyStroke {
  code: string;
  shift?: boolean;
  /** AltGr (right Alt, or Ctrl+Alt on Windows). */
  altGraph?: boolean;
}

/**
 * Replace `context` at the end of the text with `output` when `key` is pressed.
 * Mirrors Keyman's `context + [key] > output` rules.
 */
export interface ContextRule {
  context: string;
  key: string;
  output: string;
}

export interface TypewriterRules {
  /**
   * The short-i matra (ि) is typed before its consonant or conjunct and moved after it.
   * Microsoft Indic Input 3 documents this for Remington (GAIL).
   */
  preBaseShortI: boolean;
  /**
   * The reph (र् written above the next consonant) is typed after its consonant or conjunct
   * and moved before it. Microsoft Indic Input 3 documents this for Remington (GAIL) and (CBI).
   */
  postTypedReph: boolean;
  /** Key whose output is the reph, e.g. "Shift+KeyZ". */
  rephKey: string;
}

export interface IndicLayout {
  id: string;
  family: LayoutFamily;
  language: IndicLanguageId;
  script: IndicScript;
  /** English name shown in menus. */
  name: string;
  /** Native-script name shown beside the English name. */
  nativeName: string;
  /** Short note on where the layout is used. */
  usedFor: string;
  /** Key -> output. Keys look like "KeyA", "Shift+KeyA", "AltGr+KeyA", "Shift+AltGr+KeyA". */
  keymap: Readonly<Record<string, string>>;
  contextRules: readonly ContextRule[];
  typewriter?: TypewriterRules;
  /** Where the key map comes from, for the layout notes and attribution. */
  source: string;
  /** Shown when the layout is new or not yet checked against exam software by native typists. */
  beta?: boolean;
}

export interface IndicLanguage {
  id: IndicLanguageId;
  script: IndicScript;
  name: string;
  nativeName: string;
  /** Layout ids in the order they are offered. */
  layouts: readonly string[];
  /** CSS font stack for passages in this script. */
  fontStack: string;
  /** Sentence-ending mark used by this script's passages (danda or full stop). */
  fullStop: string;
  /** Languages whose passages have not yet been reviewed by a native editor. */
  beta?: boolean;
}
