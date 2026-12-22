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
  it('every passage in the bank is typeable on every Hindi layout', () => {
    for (const id of ['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys']) {
      const layout = getLayout(id);
      const bad = HINDI_PASSAGE_BANK.filter((passage) => planKeystrokes(layout, passage.text).untypeable.length).map((passage) => passage.id);
      expect(bad, id).toEqual([]);
    }
  });
});
