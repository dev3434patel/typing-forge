import { describe, expect, it } from 'vitest';
import { layoutTargets, type TargetLabel } from '../target-layout';

describe('readable game targets', () => {
  it('separates overlapping word labels inside a phone arena', () => {
    const targets: TargetLabel[] = Array.from({ length: 7 }, (_, id) => ({ id, x: 170 + id * 2, y: 60 + id * 5, width: 110, locked: id === 3 }));
    const placed = layoutTargets(targets, 358, 294);
    expect(placed).toHaveLength(7);
    for (const item of placed) {
      expect(item.x - item.width / 2).toBeGreaterThanOrEqual(8);
      expect(item.x + item.width / 2).toBeLessThanOrEqual(350);
      expect(item.y - 21).toBeGreaterThanOrEqual(8);
      expect(item.y + 21).toBeLessThanOrEqual(286);
      for (const other of placed.filter(value => value.id !== item.id)) {
        expect(Math.abs(item.x - other.x) >= (item.width + other.width) / 2 + 6 || Math.abs(item.y - other.y) >= 48).toBe(true);
      }
    }
  });
  it('keeps the selected word visible when a small arena cannot fit every threat', () => {
    const targets: TargetLabel[] = Array.from({ length: 20 }, (_, id) => ({ id, x: 150, y: 40 + id * 2, width: 120, locked: id === 0 }));
    const placed = layoutTargets(targets, 326, 140);
    expect(placed[0].id).toBe(0);
    expect(placed.length).toBeGreaterThan(1);
    expect(placed.length).toBeLessThan(20);
    expect(new Set(placed.map(item => item.id)).size).toBe(placed.length);
  });
  it('has stable positions for a paused frame and never mutates the game entities', () => {
    const targets = Object.freeze([Object.freeze({ id: 2, x: 900, y: -30, width: 500, locked: false })]);
    expect(layoutTargets(targets, 358, 294)).toEqual(layoutTargets(targets, 358, 294));
    expect(targets[0]).toMatchObject({ x: 900, y: -30, width: 500 });
  });
});
