import { describe, expect, it } from 'vitest';
import { product, togetherRecords, togetherResults, togetherTutor } from './account-items';

const text = JSON.stringify;

describe('work of two devices in one account', () => {
  it('keeps every Hindi result once, newest first', () => {
    const both = JSON.parse(togetherRecords(text([{ id: 'a', at: 3 }, { id: 'b', at: 1 }]), text([{ id: 'b', at: 1 }, { id: 'c', at: 2 }])));
    expect(both.map((record: { id: string }) => record.id)).toEqual(['a', 'c', 'b']);
  });
  it('puts the chosen results in the place of those on the device', async () => {
    const results = product.items[0]!;
    await results.write!(text([{ id: 'of another account', at: 1 }]));
    await results.write!(text([{ id: 'mine', at: 2 }]));
    expect(JSON.parse(await results.read!() ?? '')).toEqual([{ id: 'mine', at: 2 }]);
    await results.write!(null);
    expect(await results.read!()).toBeNull();
  });
  it('keeps the newest 50 results of the other languages', () => {
    const side = (from: number) => text(Array.from({ length: 40 }, (_, i) => ({ at: from + i, preset: 'x' })));
    const both = JSON.parse(togetherResults(side(100), side(120)));
    expect(both).toHaveLength(50);
    expect([both[0].at, both[49].at]).toEqual([159, 110]);
  });
  it('keeps the better lesson mark, all keys and the later review of a word', () => {
    const here = { lessons: { gail: { one: 90, two: 70 } }, keyErrors: { gail: { k: 2 } }, review: [{ word: 'क', box: 2, due: 9 }] };
    const there = { lessons: { gail: { two: 95 }, inscript: { one: 50 } }, keyErrors: { gail: { k: 1, j: 4 } }, review: [{ word: 'क', box: 1, due: 5 }, { word: 'ख', box: 0, due: 1 }] };
    expect(JSON.parse(togetherTutor(text(here), text(there)))).toEqual({
      lessons: { gail: { one: 90, two: 95 }, inscript: { one: 50 } }, keyErrors: { gail: { k: 2, j: 4 } },
      review: [{ word: 'क', box: 2, due: 9 }, { word: 'ख', box: 0, due: 1 }],
    });
  });
  it('gives the same answer from both sides, so two devices settle', () => {
    const a = text({ lessons: { g: { x: 1 } }, keyErrors: {}, review: [] }), b = text({ lessons: { g: { x: 3 } }, keyErrors: {}, review: [] });
    expect(JSON.parse(togetherTutor(a, b))).toEqual(JSON.parse(togetherTutor(b, a)));
  });
});
