import type { IndicLayout } from './types';

/**
 * Inverse of a direct (InScript) layout: the key presses that type a text. Used to check that every
 * passage is typeable, to show "how do I type this?" hints, and to count key depressions.
 * Typewriter layouts reorder input, so they are not supported here.
 */
export interface KeystrokePlan {
  keys: string[];
  /** Characters that no key on this layout produces. */
  untypeable: string[];
}

function keyIndex(layout: IndicLayout): Map<string, string> {
  // Prefer unshifted keys, then shifted, then AltGr, so the plan is the easiest one.
  const rank = (spec: string) => (spec.includes('AltGr') ? 2 : spec.startsWith('Shift+') ? 1 : 0);
  const byOutput = new Map<string, string>();
  for (const [spec, output] of Object.entries(layout.keymap)) {
    const known = byOutput.get(output);
    if (!known || rank(spec) < rank(known)) byOutput.set(output, spec);
  }
  return byOutput;
}

export function textToKeystrokes(layout: IndicLayout, text: string): KeystrokePlan {
  if (layout.typewriter) throw new Error('textToKeystrokes supports direct layouts only');
  const byOutput = keyIndex(layout);
  const keys: string[] = [];
  const untypeable: string[] = [];
  for (const char of text.normalize('NFC')) {
    const spec = byOutput.get(char);
    if (spec) {
      keys.push(spec);
      continue;
    }
    // A precomposed letter (nukta forms, two-part vowel signs) can be typed as its parts.
    const parts = [...char.normalize('NFD')];
    if (parts.length > 1 && parts.every((part) => byOutput.has(part))) {
      for (const part of parts) keys.push(byOutput.get(part) as string);
      continue;
    }
    // Unicode layouts accept Alt + the decimal code point (Alt+2406 types ०), as Windows rich-text boxes do.
    const point = char.codePointAt(0) ?? 0;
    if (layout.altCodes && point >= 0x0900 && point <= 0x097f) {
      keys.push(`Alt+${point}`);
      continue;
    }
    untypeable.push(char);
  }
  return { keys, untypeable };
}
