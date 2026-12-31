import { describe, expect, it } from 'vitest';
import { getLayout } from '../layouts';
import { planKeystrokes } from '../inverse';
import { addReviewWords, dueWords, keysUpTo, LESSONS, lessonDrill, scheduleReview } from '../tutor';

const HINDI = ['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys'];

describe('tutor lesson path', () => {
  it.each(HINDI)('every lesson on %s has a full drill that only uses learnt keys', (id) => {
    const layout = getLayout(id);
    LESSONS.forEach((lesson, index) => {
      const drill = lessonDrill(layout, index, 20, 7);
      expect(drill.length, lesson.id).toBe(20);
      if (lesson.list) return;
      const known = keysUpTo(index);
      for (const word of drill) {
        const plan = planKeystrokes(layout, word);
        expect(plan.untypeable, word).toEqual([]);
        for (const key of plan.keys) expect(known.has(key), `${lesson.id}: ${word} needs ${key}`).toBe(true);
      }
    });
  });

  it('is deterministic for a seed', () => {
    const layout = getLayout('remington-gail');
    expect(lessonDrill(layout, 1, 10, 3)).toEqual(lessonDrill(layout, 1, 10, 3));
  });
});

describe('spaced repetition', () => {
  it('moves a correct word up a box and resets a wrong one', () => {
    const now = 1_000_000;
    let cards = addReviewWords([], ['सरकार', 'योजना'], now);
    expect(dueWords(cards, now)).toEqual(['सरकार', 'योजना']);
    cards = scheduleReview(cards, 'सरकार', true, now);
    expect(dueWords(cards, now)).toEqual(['योजना']);
    expect(dueWords(cards, now + 86_400_000)).toContain('सरकार');
    cards = scheduleReview(cards, 'सरकार', false, now);
    expect(cards.find((card) => card.word === 'सरकार')?.box).toBe(0);
  });
  it('keeps a word that was missed twice in one drill only once', () => {
    const cards = addReviewWords([], ['शोर', 'का', 'शोर'], 1);
    expect(cards.map((card) => card.word)).toEqual(['शोर', 'का']);
    expect(dueWords([...cards, cards[0]], 1)).toEqual(['शोर', 'का']);
  });
});
