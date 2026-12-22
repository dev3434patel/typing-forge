import { describe, expect, it } from 'vitest';
import { committedText, replay } from '../engine';
import { planKeystrokes, planStrokes } from '../inverse';
import { getLayout } from '../layouts';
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
