import { describe, expect, it } from 'vitest';
import {
  BOLT_POOL_CAPACITY,
  BOLT_TRAVEL_MS,
  BOLT_TRAVEL_MS_LOW,
  BURN_LIFE_MS,
  BURN_POOL_CAPACITY,
  GameFeelLayer,
  HEAT_RAMP,
  LetterShotTracker,
  boltProgress,
  heatColorAt,
  type LockedWordGeometry,
} from '../game-feel';

const shot = { originX: 400, originY: 300, targetX: 200, targetY: 80, glyph: 'k', glyphSizePx: 20, colorHex: '#FF8A2A' };

describe('GameFeelLayer bolts', () => {
  it('fires one bolt per call and lands it after the travel time', () => {
    const feel = new GameFeelLayer();
    expect(feel.fireBolt(shot)).toBe(true);
    expect(feel.activeBoltCount).toBe(1);
    feel.update(BOLT_TRAVEL_MS - 1);
    expect(feel.activeBoltCount).toBe(1);
    expect(feel.activeBurnCount).toBe(0);
    feel.update(1);
    expect(feel.activeBoltCount).toBe(0);
    expect(feel.landedCount).toBe(1);
    expect(feel.activeBurnCount).toBe(1);
    const burn = feel.burns.find((slot) => slot.active)!;
    expect(burn.glyph).toBe('k');
    expect(burn.x).toBe(200);
    expect(burn.y).toBe(80);
  });

  it('spawns nothing under reduced motion or with effects off', () => {
    for (const config of [{ reducedMotion: true }, { effectsIntensity: 'off' as const }]) {
      const feel = new GameFeelLayer(config);
      expect(feel.enabled).toBe(false);
      expect(feel.fireBolt(shot)).toBe(false);
      feel.update(500);
      expect(feel.activeBoltCount + feel.activeBurnCount).toBe(0);
    }
  });

  it('uses shorter flights and burns on low intensity', () => {
    const feel = new GameFeelLayer({ effectsIntensity: 'low' });
    feel.fireBolt(shot);
    feel.update(BOLT_TRAVEL_MS_LOW);
    expect(feel.activeBurnCount).toBe(1);
    expect(feel.burns.find((slot) => slot.active)!.lifeMs).toBeLessThan(BURN_LIFE_MS);
  });

  it('never allocates past its pools and lands the oldest bolt when a burst overflows', () => {
    const feel = new GameFeelLayer();
    const bolts = feel.bolts;
    for (let i = 0; i < BOLT_POOL_CAPACITY + 5; i++) feel.fireBolt({ ...shot, targetX: i });
    expect(feel.bolts).toBe(bolts);
    expect(feel.bolts).toHaveLength(BOLT_POOL_CAPACITY);
    expect(feel.activeBoltCount).toBe(BOLT_POOL_CAPACITY);
    expect(feel.landedCount).toBe(5);
    for (let i = 0; i < BURN_POOL_CAPACITY * 2; i++) {
      feel.fireBolt(shot);
      feel.update(BOLT_TRAVEL_MS);
    }
    expect(feel.burns).toHaveLength(BURN_POOL_CAPACITY);
  });

  it('rejects non-finite coordinates and ignores bad frame deltas', () => {
    const feel = new GameFeelLayer();
    expect(feel.fireBolt({ ...shot, targetX: Number.NaN })).toBe(false);
    feel.fireBolt(shot);
    feel.update(Number.NaN);
    feel.update(-5);
    expect(feel.bolts.find((slot) => slot.active)!.ageMs).toBe(0);
  });

  it('burning glyphs lift, drift away from the shot, fall back and expire', () => {
    const feel = new GameFeelLayer({ random: () => 0.5 });
    feel.fireBolt(shot); // shot travels leftwards (target x < origin x)
    feel.update(BOLT_TRAVEL_MS);
    const burn = feel.burns.find((slot) => slot.active)!;
    expect(burn.vy).toBeLessThan(0);
    expect(burn.vx).toBeLessThan(0);
    feel.update(100);
    expect(burn.y).toBeLessThan(80);
    expect(burn.x).toBeLessThan(200);
    for (let i = 0; i < 10; i++) feel.update(100);
    expect(feel.activeBurnCount).toBe(0);
  });

  it('clears everything at once', () => {
    const feel = new GameFeelLayer();
    feel.fireBolt(shot);
    feel.fireBolt(shot);
    feel.update(BOLT_TRAVEL_MS);
    feel.fireBolt(shot);
    feel.clear();
    expect(feel.activeBoltCount + feel.activeBurnCount + feel.landedCount).toBe(0);
  });

  it('draws bolts additively and restores the context state', () => {
    const calls: string[] = [];
    let composite = 'source-over';
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(target, key: string) {
        if (key === 'globalCompositeOperation') return composite;
        if (key in target) return target[key];
        return (..._args: unknown[]) => { calls.push(key); };
      },
      set(target, key: string, value) {
        if (key === 'globalCompositeOperation') { composite = value; calls.push(`composite:${value}`); }
        else target[key] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    const feel = new GameFeelLayer();
    feel.fireBolt(shot);
    feel.update(20);
    feel.draw(ctx);
    expect(calls).toContain('composite:lighter');
    expect(calls.filter((call) => call === 'save').length).toBe(calls.filter((call) => call === 'restore').length);
    expect(calls).toContain('stroke');
  });
});

describe('heat ramp and easing', () => {
  it('starts white-hot and ends at ash', () => {
    expect(heatColorAt(0)).toBe(HEAT_RAMP[0]);
    expect(heatColorAt(1)).toBe(HEAT_RAMP[HEAT_RAMP.length - 1]);
    expect(heatColorAt(-3)).toBe(HEAT_RAMP[0]);
    expect(heatColorAt(7)).toBe(HEAT_RAMP[HEAT_RAMP.length - 1]);
    expect(heatColorAt(1 / 3)).toBe(HEAT_RAMP[1]);
  });
  it('eases out monotonically from 0 to 1', () => {
    let previous = -1;
    for (let age = 0; age <= 70; age += 7) {
      const value = boltProgress(age, 70);
      expect(value).toBeGreaterThan(previous);
      previous = value;
    }
    expect(boltProgress(0, 70)).toBe(0);
    expect(boltProgress(70, 70)).toBe(1);
    expect(boltProgress(35, 70)).toBeGreaterThan(0.5);
    expect(boltProgress(10, 0)).toBe(1);
  });
});

describe('LetterShotTracker', () => {
  const geometry = (typed: number, extra: Partial<LockedWordGeometry> = {}): LockedWordGeometry => ({
    id: 1, word: 'forge', typed, startX: 100, centerY: 50, advance: 10, ...extra,
  });

  it('fires one shot per newly typed letter at that letter centre', () => {
    const tracker = new LetterShotTracker();
    expect(tracker.observe(geometry(1), false)).toEqual([{ glyph: 'f', x: 105, y: 50 }]);
    expect(tracker.observe(geometry(1), false)).toEqual([]);
    expect(tracker.observe(geometry(3), false).map((s) => s.glyph)).toEqual(['o', 'r']);
  });

  it('fires the final letters of a destroyed word even though it is gone this frame', () => {
    const tracker = new LetterShotTracker();
    tracker.observe(geometry(4), false);
    expect(tracker.observe(null, true)).toEqual([{ glyph: 'e', x: 145, y: 50 }]);
  });

  it('does not fire for a word that left without being destroyed', () => {
    const tracker = new LetterShotTracker();
    tracker.observe(geometry(2), false);
    expect(tracker.observe(null, false)).toEqual([]);
  });

  it('handles a kill and a new lock in the same frame', () => {
    const tracker = new LetterShotTracker();
    tracker.observe(geometry(4), false);
    const shots = tracker.observe(geometry(1, { id: 2, word: 'ash', startX: 0 }), true);
    expect(shots.map((s) => s.glyph)).toEqual(['e', 'a']);
  });

  it('never re-fires progress saved from an earlier lock', () => {
    const tracker = new LetterShotTracker();
    expect(tracker.observe(geometry(3, { savedTyped: 2 }), false).map((s) => s.glyph)).toEqual(['r']);
  });

  it('starts over after reset', () => {
    const tracker = new LetterShotTracker();
    tracker.observe(geometry(2), false);
    tracker.reset();
    expect(tracker.observe(geometry(2), false)).toHaveLength(2);
  });
});

describe('burnLetter (games without a turret)', () => {
  it('burns a letter in place without a bolt', () => {
    const feel = new GameFeelLayer({ random: () => 0.25 });
    expect(feel.burnLetter({ x: 10, y: 20, glyph: 'q', glyphSizePx: 18 })).toBe(true);
    expect(feel.activeBoltCount).toBe(0);
    const burn = feel.burns.find((slot) => slot.active)!;
    expect(burn).toMatchObject({ glyph: 'q', x: 10, y: 20, sizePx: 18 });
  });
  it('ignores blank glyphs, bad coordinates and disabled effects', () => {
    expect(new GameFeelLayer().burnLetter({ x: 1, y: 1, glyph: ' ', glyphSizePx: 18 })).toBe(false);
    expect(new GameFeelLayer().burnLetter({ x: Number.POSITIVE_INFINITY, y: 1, glyph: 'a', glyphSizePx: 18 })).toBe(false);
    expect(new GameFeelLayer({ reducedMotion: true }).burnLetter({ x: 1, y: 1, glyph: 'a', glyphSizePx: 18 })).toBe(false);
  });
});
