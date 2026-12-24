import { describe, expect, it } from 'vitest';
import { committedText, parseSpec, replay } from '../engine';
import { textToKeystrokes } from '../keystrokes';
import { INDIC_LANGUAGES, INDIC_LAYOUTS, SCRIPT_RANGES, getLayout } from '../layouts';
import { buildPassage, paragraphsFor } from '../passages';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ALLOWED_ASCII = /^[\x20-\x7e]$/;
const SHARED_MARKS = new Set(['।', '॥', '₹', '‘', '’', '“', '”', '÷', '×', '\u200C', '\u200D']);

describe('layout data', () => {
  for (const layout of INDIC_LAYOUTS) {
    it(`${layout.id}: maps the letter keys and stays inside its script`, () => {
      // Windows InScript leaves Z (and in Tamil X) unused, so allow two gaps.
      const mapped = [...LETTERS].filter((letter) => layout.keymap[`Key${letter}`] !== undefined);
      expect(mapped.length).toBeGreaterThanOrEqual(24);
      const [low, high] = SCRIPT_RANGES[layout.script];
      for (const [spec, output] of Object.entries(layout.keymap)) {
        for (const char of output) {
          const point = char.codePointAt(0) ?? 0;
          const inScript = point >= low && point <= high;
          // Devanagari danda is shared by several scripts.
          expect(inScript || ALLOWED_ASCII.test(char) || SHARED_MARKS.has(char) || (point >= 0x0964 && point <= 0x096f), `${spec} -> U+${point.toString(16)}`).toBe(true);
        }
      }
    });
  }

  it('every language offers at least one known layout', () => {
    for (const language of INDIC_LANGUAGES) {
      expect(language.layouts.length).toBeGreaterThan(0);
      for (const id of language.layouts) expect(() => getLayout(id)).not.toThrow();
    }
  });
});

describe('passages', () => {
  for (const language of INDIC_LANGUAGES) {
    const inscriptId = language.layouts.find((id) => id.startsWith('inscript-'));
    it(`${language.name}: every paragraph is typeable on InScript and replays exactly`, () => {
      const paragraphs = paragraphsFor(language.id);
      expect(paragraphs.length).toBeGreaterThan(language.beta ? 1 : 7);
      expect(inscriptId).toBeDefined();
      const layout = getLayout(inscriptId as string);
      const [low, high] = SCRIPT_RANGES[language.script];
      for (const paragraph of paragraphs) {
        const plan = textToKeystrokes(layout, paragraph);
        expect(plan.untypeable, paragraph.slice(0, 40)).toEqual([]);
        const typed = committedText(replay(layout, plan.keys.map(parseSpec)));
        expect(typed.normalize('NFC')).toBe(paragraph.normalize('NFC'));
        const letters = [...paragraph].filter((char) => /\p{L}|\p{M}/u.test(char));
        expect(letters.every((char) => {
          const point = char.codePointAt(0) ?? 0;
          return point >= low && point <= high;
        }), `${language.name} paragraph uses only its own script`).toBe(true);
      }
    });
  }

  it('builds a long enough passage and repeats the same one for the same seed', () => {
    const first = buildPassage('hi', 10, 42);
    expect(first.words).toBeGreaterThanOrEqual(600);
    expect(buildPassage('hi', 10, 42).text).toBe(first.text);
    expect(buildPassage('hi', 10, 43).text).not.toBe(first.text);
  });
});
