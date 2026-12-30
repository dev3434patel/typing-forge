import { describe, expect, it } from 'vitest';
import { backspace, committedText, parseSpec, press, replay } from '../engine';
import { planKeystrokes, planStrokes, submittedKeys } from '../inverse';
import { getLayout, INDIC_LAYOUTS } from '../layouts';
import { HINDI_PASSAGE_BANK } from '../passages/bank';

/**
 * Round trip on 50 full exam-style passages per layout (10 from each style):
 * text → textToKeystrokes → keys → engine → text → textToKeystrokes → the same keys.
 */
const sample = ['administrative', 'legal', 'general', 'banking', 'current-affairs'].flatMap((style) =>
  HINDI_PASSAGE_BANK.filter((passage) => passage.style === style).filter((_, index) => index % 6 === 0).slice(0, 10),
);

describe('passage round trip', () => {
  it('uses 50 passages', () => expect(sample).toHaveLength(50));
  for (const id of ['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys']) {
    it(`${id}: every passage types back exactly`, () => {
      const layout = getLayout(id);
      for (const passage of sample) {
        const plan = planKeystrokes(layout, passage.text);
        expect(plan.untypeable, passage.id).toEqual([]);
        const typed = committedText(replay(layout, planStrokes(plan))).normalize('NFC');
        expect(typed, passage.id).toBe(passage.text.normalize('NFC'));
        expect(planKeystrokes(layout, typed).keys, passage.id).toEqual(plan.keys);
      }
    });
  }
  it.each(['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys'])('%s: key depressions are the keys pressed, and deleting adds none', (id) => {
    const layout = getLayout(id);
    const space = { code: 'Space', shift: false, altGraph: false };
    for (const passage of sample.slice(0, 20)) {
      const strokes = planStrokes(planKeystrokes(layout, passage.text));
      const state = replay(layout, strokes);
      expect(state.keyDepressions, passage.id).toBe(strokes.length);
      expect(submittedKeys(layout, state), passage.id).toBe(strokes.length);
      const spaced = press(layout, press(layout, state, space).state, space).state;
      expect(submittedKeys(layout, spaced), passage.id).toBe(strokes.length + 1);
      const deleted = backspace(press(layout, state, space).state, layout);
      expect(deleted.keyDepressions, passage.id).toBe(strokes.length + 2);
      expect(submittedKeys(layout, deleted), passage.id).toBe(strokes.length);
    }
  }, 20_000);
  // One test per layout: planning all 300 passages takes over a second per layout on CI runners.
  it.each(['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys'])(
    'every passage in the bank is typeable on %s',
    (id) => {
      const layout = getLayout(id);
      const bad = HINDI_PASSAGE_BANK.filter((passage) => planKeystrokes(layout, passage.text).untypeable.length).map((passage) => passage.id);
      expect(bad, id).toEqual([]);
    },
    20_000,
  );
});

describe('passage bank loading', () => {
  it('PASSAGE_COUNT matches the bank files', async () => {
    const { PASSAGE_COUNT } = await import('../passages/bank/model');
    expect(HINDI_PASSAGE_BANK.length).toBe(PASSAGE_COUNT);
  });

  it('loads one style lazily and gives the same passage for a seed', async () => {
    const { loadBankPassage, styleForChoice } = await import('../passages/bank/lazy');
    const choice = { style: 'any' as const, difficulty: 0 as const, durationMinutes: 10, seed: 42 };
    const first = await loadBankPassage(choice);
    const second = await loadBankPassage(choice);
    expect(first).toEqual(second);
    const style = styleForChoice(choice);
    for (const id of first.id.split('+')) expect(HINDI_PASSAGE_BANK.find((passage) => passage.id === id)?.style).toBe(style);
    expect(first.words).toBeGreaterThanOrEqual(450);
  });
});

it('counts a sign of three code points as the one key it took, also after a deletion', () => {
  const layout = INDIC_LAYOUTS.find((l) => l.keymap['Shift+Digit5'] === 'ज्ञ');
  expect(layout).toBeDefined();
  const type = (specs: string[]) => submittedKeys(layout!, replay(layout!, specs.map(parseSpec)));
  expect(type(['Shift+Digit5'])).toBe(1);
  expect(type(['Shift+Digit5', 'Space', 'Backspace'])).toBe(1);
});
