import { describe, expect, it } from 'vitest';
import type { KeyTiming } from '@/lib/typing-core';
import {
  MAX_IKI_MS,
  classifyTransition,
  computeKeystrokeDynamics,
  computeRobustConsistency,
  fitExGaussian,
  percentile,
} from '../keystroke-dynamics';

// Golden fixture: "the the" with exact, hand-checked timings.
// t down 0 up 90 · h 120/200 · e 230/300 · space 300/380 (pressed as e released)
// t 400/520 · h 500/560 (overlap) · e 600/700
const GOLDEN: KeyTiming[] = [
  ['KeyT', 't', 0, 90],
  ['KeyH', 'h', 120, 200],
  ['KeyE', 'e', 230, 300],
  ['Space', ' ', 300, 380],
  ['ShiftLeft', 'Shift', 350, 420],
  ['KeyT', 't', 400, 520],
  ['KeyH', 'h', 500, 560],
  ['KeyE', 'e', 600, 700],
];

describe('keystroke dynamics golden fixture', () => {
  const result = computeKeystrokeDynamics(GOLDEN)!;
  it('ignores modifiers', () => expect(result.presses).toBe(7));
  it('computes inter-key intervals between key-downs', () => {
    // 120, 110, 70, 100, 100, 100
    expect(result.iki).toMatchObject({ n: 6, median: 100 });
    expect(result.iki!.mean).toBeCloseTo(600 / 6, 10);
  });
  it('computes dwell from key-down to key-up', () => {
    // 90, 80, 70, 80, 120, 60, 100 → median 80
    expect(result.dwell).toMatchObject({ n: 7, median: 80 });
  });
  it('computes flight time with negative overlap', () => {
    // 120-90=30, 230-200=30, 300-300=0, 400-380=20, 500-520=-20, 600-560=40
    expect(result.flight!.n).toBe(6);
    expect(result.flight!.median).toBe(25);
  });
  it('counts rollover only when the next key goes down before the previous key is released', () => {
    expect(result.rollover).toEqual({ ratio: 1 / 6, overlaps: 1, transitions: 6 });
  });
  it('reports bigrams only with enough samples', () => {
    expect(result.bigrams).toEqual([]);
    expect(result.releaseCoverage).toBe(1);
  });
});

describe('keystroke dynamics edge cases', () => {
  it('returns null without timings', () => {
    expect(computeKeystrokeDynamics(undefined)).toBeNull();
    expect(computeKeystrokeDynamics([['ShiftLeft', 'Shift', 0, 10]])).toBeNull();
  });
  it('excludes long gaps and gaps across a pause', () => {
    const timings: KeyTiming[] = [['KeyA', 'a', 0, 50], ['KeyB', 'b', MAX_IKI_MS + 100, null], ['KeyC', 'c', MAX_IKI_MS + 200, null], ['KeyD', 'd', 9000, null]];
    const result = computeKeystrokeDynamics(timings, { pauseIntervals: [{ startMs: 6000, endMs: 8000 }] })!;
    expect(result.iki).toMatchObject({ n: 1, median: 100 });
    expect(result.rollover).toBeNull();
    expect(result.releaseCoverage).toBe(0.25);
  });
  it('aggregates repeated bigrams, slowest first', () => {
    const timings: KeyTiming[] = [];
    let t = 0;
    for (let i = 0; i < 4; i++) {
      timings.push(['KeyB', 'b', t, t + 60]); t += 250;
      timings.push(['KeyR', 'r', t, t + 60]); t += 100;
      timings.push(['KeyE', 'e', t, t + 60]); t += 400;
    }
    const pairs = computeKeystrokeDynamics(timings)!.bigrams.map((b) => [b.pair, b.median]);
    expect(pairs).toEqual([['eb', 400], ['br', 250], ['re', 100]]); // b→r and r→e: 4 each; e→b: 3
  });
  it('classifies finger transitions on QWERTY', () => {
    expect(classifyTransition('d', 'e')).toBe('same-finger');
    expect(classifyTransition('a', 's')).toBe('same-hand');
    expect(classifyTransition('t', 'h')).toBe('alternate-hand');
    expect(classifyTransition(' ', 'h')).toBeNull();
  });
});

describe('statistics', () => {
  it('interpolates percentiles', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2.5);
    expect(percentile([10], 90)).toBe(10);
    expect(percentile([], 50)).toBeNull();
  });
  it('recovers ex-Gaussian parameters from a known distribution', () => {
    // Deterministic sample: Gaussian(150, 20) + Exponential(60) via inverse CDFs on a grid.
    const n = 4000, values: number[] = [];
    // Box-Muller radius on a fixed lattice: deterministic, no random seed.
    const normInv = (p: number) => Math.sqrt(-2 * Math.log(p));
    for (let i = 0; i < n; i++) {
      const u1 = (i + 0.5) / n, u2 = ((i * 7919) % n + 0.5) / n, u3 = ((i * 104729) % n + 0.5) / n;
      const z = normInv(u1) * Math.cos(2 * Math.PI * u2);
      values.push(150 + 20 * z + -60 * Math.log(1 - u3));
    }
    const fit = fitExGaussian(values)!;
    expect(fit.method).toBe('moments');
    expect(fit.mu).toBeGreaterThan(135); expect(fit.mu).toBeLessThan(165);
    expect(fit.tau).toBeGreaterThan(48); expect(fit.tau).toBeLessThan(72);
    expect(fit.sigma).toBeGreaterThan(10); expect(fit.sigma).toBeLessThan(32);
    expect(fit.mu + fit.tau).toBeCloseTo(values.reduce((a, b) => a + b, 0) / n, 6);
  });
  it('needs enough samples to fit', () => {
    expect(fitExGaussian([100, 120, 140])).toBeNull();
    expect(fitExGaussian(Array(40).fill(100))).toBeNull();
  });
  it('reports no fit when the moments have no valid solution', () => {
    // A steady run with one long hesitation: skew above 2 would give mu ≈ -152 ms.
    expect(fitExGaussian([...Array(39).fill(100), 2000])).toBeNull();
  });
  it('keeps robust consistency stable under one outlier', () => {
    const steady = [80, 82, 78, 81, 79, 80, 83, 77];
    expect(computeRobustConsistency(steady)!).toBeGreaterThan(95);
    expect(computeRobustConsistency([...steady, 5])!).toBeGreaterThan(90);
    expect(computeRobustConsistency([1])).toBeNull();
    expect(computeRobustConsistency([0, 0, 0])).toBe(0);
  });
});
