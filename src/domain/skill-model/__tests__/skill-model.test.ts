import { describe, expect, it } from 'vitest';
import { betaCdf, lnGamma, normalCdf } from '../math';
import {
  weightedMedian,
  evidenceFromStatistic,
  MIN_EFFECTIVE_ATTEMPTS,
  WEAKNESS_TARGET_ACCURACY,
  buildSkillModel,
  decayedEvidence,
  letterFrequency,
  modelContext,
  selectDrillTargets,
  skillPosterior,
  weakSkills,
  type SkillEvidence,
} from '../model';
import type { SkillContribution } from '@/domain/progression/types';

function binomialTail(n: number, k: number, p: number): number {
  // P(Bin(n, p) >= k), exact for small n.
  let sum = 0;
  for (let i = k; i <= n; i++) {
    let c = 1;
    for (let j = 0; j < i; j++) c = (c * (n - j)) / (j + 1);
    sum += c * p ** i * (1 - p) ** (n - i);
  }
  return sum;
}

describe('special functions', () => {
  it('lnGamma matches factorials and Γ(1/2) = √π', () => {
    expect(lnGamma(5)).toBeCloseTo(Math.log(24), 12);
    expect(lnGamma(11)).toBeCloseTo(Math.log(3628800), 11);
    expect(lnGamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 12);
    expect(lnGamma(0)).toBeNaN();
  });

  it('betaCdf equals the exact binomial identity for integer parameters', () => {
    // I_x(a, b) = P(Bin(a + b - 1, x) >= a)
    for (const [a, b] of [[1, 1], [2, 3], [10, 2], [7, 7], [30, 4], [3, 40]]) {
      for (const x of [0.05, 0.3, 0.5, 0.9, 0.97]) {
        expect(betaCdf(x, a, b)).toBeCloseTo(binomialTail(a + b - 1, a, x), 10);
      }
    }
  });

  it('betaCdf handles edges, fractional parameters and symmetry', () => {
    expect(betaCdf(0, 2, 2)).toBe(0);
    expect(betaCdf(1, 2, 2)).toBe(1);
    expect(betaCdf(0.5, 2.5, 2.5)).toBeCloseTo(0.5, 12);
    expect(betaCdf(0.2, 3.7, 1.3) + betaCdf(0.8, 1.3, 3.7)).toBeCloseTo(1, 12);
    expect(betaCdf(0.5, 0, 1)).toBeNaN();
  });

  it('normalCdf matches reference quantiles', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.959963985)).toBeCloseTo(0.975, 6);
    expect(normalCdf(-1.644853627)).toBeCloseTo(0.05, 6);
    expect(normalCdf(Infinity)).toBe(1);
    expect(normalCdf(-Infinity)).toBe(0);
  });
});

const context = { priorAccuracy: 0.96, typicalLatencyMs: 180 };

describe('accuracy posterior and the 80%-sure weakness rule', () => {
  it('flags a key that fails badly after only a handful of attempts', () => {
    const posterior = skillPosterior('q', { n: 6, correct: 2, latencyMs: null }, context);
    expect(posterior.pBelowTarget).toBeGreaterThan(0.99);
    expect(posterior.weak).toBe(true);
    expect(posterior.reason).toBe('accuracy');
  });

  it('does not flag a key on luck or on the prior alone', () => {
    expect(skillPosterior('q', { n: MIN_EFFECTIVE_ATTEMPTS - 1, correct: 0, latencyMs: null }, context).weak).toBe(false);
    // A typist whose overall accuracy is 85% still needs evidence on a given key.
    const lowPrior = { priorAccuracy: 0.85, typicalLatencyMs: 180 };
    expect(skillPosterior('x', { n: 1, correct: 1, latencyMs: null }, lowPrior).weak).toBe(false);
  });

  it('is not 80% sure about a borderline key even with the old 20 attempts', () => {
    // 37/40 = 92.5% raw; the old rule (n >= 20 and smoothed (38/42 = 90.5%) < 92%) flagged this.
    const posterior = skillPosterior('k', { n: 40, correct: 37, latencyMs: null }, context);
    expect((37 + 1) / (40 + 2)).toBeLessThan(WEAKNESS_TARGET_ACCURACY);
    expect(posterior.pBelowTarget).toBeLessThan(0.8);
    expect(posterior.weak).toBe(false);
  });

  it('becomes sure as consistent evidence accumulates', () => {
    const p = (n: number) => skillPosterior('k', { n, correct: Math.round(n * 0.85), latencyMs: null }, context).pBelowTarget;
    expect(p(10)).toBeLessThan(p(40));
    expect(p(40)).toBeLessThan(p(160));
    expect(p(160)).toBeGreaterThan(0.95);
  });
});

describe('latency posterior', () => {
  it('flags a consistently slow key and not a typical one', () => {
    const slow = skillPosterior('b', { n: 30, correct: 30, latencyMs: 320, timingN: 30 }, context);
    expect(slow.latency!.pSlow).toBeGreaterThan(0.8);
    expect(slow.weak).toBe(true);
    expect(slow.reason).toBe('speed');
    const typical = skillPosterior('e', { n: 30, correct: 30, latencyMs: 185, timingN: 30 }, context);
    expect(typical.latency!.pSlow).toBeLessThan(0.2);
    expect(typical.weak).toBe(false);
  });

  it('shrinks a key with little timing evidence toward the typist’s norm', () => {
    const few = skillPosterior('b', { n: 30, correct: 1, latencyMs: 400, timingN: 1 }, { ...context, priorAccuracy: 0.03 });
    expect(few.latency!.medianMs).toBeLessThan(400);
    expect(few.latency!.medianMs).toBeGreaterThan(180);
    expect(few.latency!.pSlow).toBeLessThan(0.8);
  });
});

describe('context, ranking and drill selection', () => {
  const keys: Record<string, SkillEvidence> = {
    e: { n: 200, correct: 196, latencyMs: 150 },
    t: { n: 150, correct: 147, latencyMs: 160 },
    q: { n: 8, correct: 3, latencyMs: 300 },
    z: { n: 6, correct: 2, latencyMs: 260 },
    b: { n: 40, correct: 40, latencyMs: 340 },
  };

  it('derives the prior from pooled accuracy and the attempt-weighted latency median', () => {
    const c = modelContext(keys);
    expect(c.priorAccuracy).toBeCloseTo((388 + 1) / (404 + 2), 10);
    expect(c.typicalLatencyMs).toBe(160);
    expect(modelContext({})).toEqual({ priorAccuracy: 0.95, typicalLatencyMs: null });
  });

  it('orders weak skills by certainty and skips invalid evidence', () => {
    const model = buildSkillModel({ ...keys, bad: { n: Number.NaN, correct: 1, latencyMs: null } });
    expect(model.skills.some((skill) => skill.key === 'bad')).toBe(false);
    expect(weakSkills(model).map((skill) => skill.key)).toEqual(expect.arrayContaining(['q', 'z', 'b']));
    expect(weakSkills(model, 2)).toHaveLength(2);
    expect(weakSkills(model).map((skill) => skill.key)).not.toContain('e');
  });

  it('weights expected gain by how often a letter appears in English', () => {
    expect(letterFrequency('e')).toBeGreaterThan(letterFrequency('z') * 100);
    const model = buildSkillModel({ ...keys, s: { n: 8, correct: 3, latencyMs: 300 } });
    const gain = (key: string) => model.skills.find((skill) => skill.key === key)!.expectedGainMs;
    // Same evidence, but "s" is ~54x more common than "q", so fixing it saves more time.
    expect(gain('s')).toBeGreaterThan(gain('q') * 40);
  });

  it('selects at most five drill targets, highest expected gain first, preferring a covering bigram', () => {
    const model = buildSkillModel(keys, { th: { n: 30, correct: 18, latencyMs: 260 } });
    const picks = selectDrillTargets(model);
    expect(picks.length).toBeLessThanOrEqual(5);
    expect(picks[0].key).toBe('th');
    for (let i = 1; i < picks.length; i++) expect(picks[i - 1].score).toBeGreaterThanOrEqual(picks[i].score);
    expect(picks.some((pick) => pick.key === 't')).toBe(false);
    expect(selectDrillTargets(model, { limit: 2 })).toHaveLength(2);
    expect(selectDrillTargets(buildSkillModel({}))).toEqual([]);
  });
});

describe('recency decay', () => {
  const day = 86_400_000;
  const now = Date.UTC(2026, 11, 9);
  const contribution = (key: string, n: number, correct: number, ewma: number | null): SkillContribution => ({
    group: 'keys', key, n, correct, timingN: ewma === null ? 0 : correct, ewma, weighted: 0, lastLatency: ewma,
  });

  it('halves the weight of a session every seven days', () => {
    const evidence = decayedEvidence(
      [
        { at: now, skills: [contribution('a', 10, 10, 200)] },
        { at: now - 7 * day, skills: [contribution('a', 10, 0, 400)] },
      ],
      'keys',
      now,
    );
    expect(evidence.a.n).toBeCloseTo(15, 10);
    expect(evidence.a.correct).toBeCloseTo(10, 10);
    expect(evidence.a.latencyMs).toBeCloseTo(200, 10);
  });

  it('lets an old slump fade so recent good practice wins', () => {
    const sessions = [
      { at: now - 28 * day, skills: [contribution('r', 40, 20, 300)] },
      { at: now, skills: [contribution('r', 20, 20, 170)] },
    ];
    const recent = buildSkillModel(decayedEvidence(sessions, 'keys', now), {}, { context });
    const flat = buildSkillModel(decayedEvidence(sessions, 'keys', now, Infinity), {}, { context });
    expect(recent.skills[0].pBelowTarget).toBeLessThan(flat.skills[0].pBelowTarget);
    expect(recent.skills[0].weak).toBe(false);
    expect(flat.skills[0].weak).toBe(true);
  });

  it('ignores other groups, empty contributions and undated sessions', () => {
    const evidence = decayedEvidence(
      [
        { at: Number.NaN, skills: [contribution('a', 5, 5, 100)] },
        { at: now, skills: [{ ...contribution('th', 5, 5, 100), group: 'bigrams' }, contribution('b', 0, 0, null)] },
      ],
      'keys',
      now,
    );
    expect(evidence).toEqual({});
  });
});

describe('recentFocusKeys', () => {
  const day = 86_400_000;
  const now = Date.UTC(2026, 11, 9);
  const keys = (entries: Array<[string, number, number]>): SkillContribution[] =>
    entries.map(([key, n, correct]) => ({ group: 'keys', key, n, correct, timingN: 0, ewma: null, weighted: 0, lastLatency: null }));

  it('keeps scopes apart and lets recent practice outweigh an old slump', async () => {
    const { recentFocusKeys } = await import('../model');
    const receipts = [
      { at: now - 35 * day, skills: keys([['r', 40, 20], ['e', 100, 99]]) },
      { at: now, skills: keys([['r', 20, 20], ['p', 10, 3], ['e', 100, 99]]) },
      { at: now, skillScope: 'en|dvorak|keyboard|prose', skills: keys([['u', 20, 4]]) },
    ];
    expect(recentFocusKeys(receipts, now, { scope: 'en|qwerty|keyboard|prose' })).toEqual(['p']);
    expect(recentFocusKeys(receipts, now, { scope: 'en|dvorak|keyboard|prose' })).toEqual(['u']);
    expect(recentFocusKeys(receipts, now).sort()).toEqual(['p', 'u']);
  });
});

describe('review fixes: weighted median and timing counts', () => {
  it('weightedMedian honours fractional weights and matches the plain median for equal weights', () => {
    expect(weightedMedian([{ value: 100, weight: 1 }, { value: 300, weight: 1 }])).toBe(200);
    expect(weightedMedian([{ value: 100, weight: 1 }, { value: 200, weight: 1 }, { value: 300, weight: 1 }])).toBe(200);
    // 0.4 vs 0.6: rounding would make these 0 and 1 copies (or 1 and 1); the true median is 300.
    expect(weightedMedian([{ value: 100, weight: 0.4 }, { value: 300, weight: 0.6 }])).toBe(300);
    expect(weightedMedian([{ value: 100, weight: 0.6 }, { value: 300, weight: 0.4 }])).toBe(100);
    expect(weightedMedian([{ value: 100, weight: 0 }, { value: Number.NaN, weight: 1 }])).toBeNull();
  });
  it('modelContext uses decayed, fractional attempt counts for the typical latency', () => {
    const context = modelContext({
      a: { n: 0.4, correct: 0.4, latencyMs: 100 },
      b: { n: 0.4, correct: 0.4, latencyMs: 200 },
      c: { n: 1.4, correct: 1.4, latencyMs: 400 },
    });
    expect(context.typicalLatencyMs).toBe(400);
  });
  it('evidenceFromStatistic uses the recorded timing count and is conservative without one', () => {
    expect(evidenceFromStatistic({ n: 40, correct: 38, accuracy: 0.93, speedMs: 210, latencyMs: 200, timingN: 7 }).timingN).toBe(7);
    expect(evidenceFromStatistic({ n: 40, correct: 38, accuracy: 0.93, speedMs: 210, latencyMs: 200 }).timingN).toBe(1);
    expect(evidenceFromStatistic({ n: 40, correct: 38, accuracy: 0.93, speedMs: null, latencyMs: null }).timingN).toBe(0);
  });
  it('a legacy statistic with few real timings cannot be flagged slow on speed alone', () => {
    const context = { priorAccuracy: 0.97, typicalLatencyMs: 200 };
    const legacy = skillPosterior('q', evidenceFromStatistic({ n: 60, correct: 59, accuracy: 0.97, speedMs: 400, latencyMs: 400 }), context);
    const timed = skillPosterior('q', evidenceFromStatistic({ n: 60, correct: 59, accuracy: 0.97, speedMs: 400, latencyMs: 400, timingN: 59 }), context);
    expect(legacy.latency!.pSlow).toBeLessThan(timed.latency!.pSlow);
    expect(legacy.weak).toBe(false);
    expect(timed.weak).toBe(true);
    expect(timed.reason).toBe('speed');
  });
});

describe('skill maps record timed presses', () => {
  it('counts timed presses in observations and contributions, crediting legacy speeds one sample', async () => {
    const { applySkillObservations, applySkillContributions, aggregateSkills, emptySkills } = await import('@/domain/progression/skills');
    const map = emptySkills();
    applySkillObservations(map, [
      { key: 'a', finger: null, correct: true, latencyMs: 150 },
      { key: 'a', finger: null, correct: false, latencyMs: null },
      { key: 'a', finger: null, correct: true, latencyMs: 170 },
    ]);
    expect(map.keys.a.timingN).toBe(2);
    const legacy = emptySkills();
    legacy.keys.a = { n: 10, correct: 9, accuracy: 10 / 12, speedMs: 180, latencyMs: 180 };
    applySkillContributions(legacy, aggregateSkills([{ key: 'a', finger: null, correct: true, latencyMs: 160 }]));
    expect(legacy.keys.a.timingN).toBe(2);
  });
});
