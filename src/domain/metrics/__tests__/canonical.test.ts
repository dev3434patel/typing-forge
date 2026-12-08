import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SessionController } from '@/lib/typing-core';
import {
  BURST_WINDOW_MS,
  MIN_WPM_ACTIVE_DURATION_MS,
  computeCanonicalMetrics,
  computeMedian,
  computeSeriesConsistency,
  computeWpmRate,
  formatAccuracyDisplay,
  formatWpmDisplay,
  fromSessionEvents,
  fromSessionResult,
  normalizeMetricText,
  type CanonicalMetricsInput,
} from '../canonical';

interface MetricFixtureFile extends CanonicalMetricsInput {
  id: string;
  notes: string;
  expected: {
    C: number;
    INF: number;
    IF: number;
    F: number;
    TER: number;
    CER: number;
    UER: number;
    KSPC: number | null;
    keystrokeAccuracy: number | null;
    netWpm: number | null;
    rawWpm: number | null;
    consistency: number | null;
    burstWpm: number | null;
    strayKeystrokes?: number;
    strayRate?: number | null;
    wordsCompleted?: number;
    wordsMissed?: number;
    peakCombo?: number;
    medianTimeToLockMs?: number | null;
    perCodeMedianLatencyMs?: Record<string, number>;
  };
}

const fixturesDir = path.resolve(__dirname, '../../../../fixtures/metrics');
const fixtureFiles = readdirSync(fixturesDir)
  .filter((f) => f.endsWith('.json'))
  .sort();
const fixtures: MetricFixtureFile[] = fixtureFiles.map((file) =>
  JSON.parse(readFileSync(path.join(fixturesDir, file), 'utf8')),
);

function expectCloseOrNull(actual: number | null, expected: number | null, label: string) {
  if (expected === null) {
    expect(actual, label).toBeNull();
    return;
  }
  expect(actual, label).not.toBeNull();
  expect(Math.abs((actual as number) - expected), label).toBeLessThanOrEqual(1e-9);
}

describe('Canonical Metrics Golden Fixtures (>= 60 hand-verified cases)', () => {
  it('ships at least 60 hand-verified golden fixtures with notes', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(60);
    const ids = new Set(fixtures.map((f) => f.id));
    expect(ids.size).toBe(fixtures.length);
    for (const fx of fixtures) {
      expect(fx.notes.length).toBeGreaterThan(20);
      expect(typeof fx.presentedText).toBe('string');
      expect(typeof fx.transcribedText).toBe('string');
      expect(Array.isArray(fx.events)).toBe(true);
      expect(typeof fx.pausedMs).toBe('number');
    }
  });

  for (const fx of fixtures) {
    it(`matches hand-computed expectations for ${fx.id}`, () => {
      const result = computeCanonicalMetrics(fx);
      const exp = fx.expected;

      expect(result.C, `${fx.id}.C`).toBe(exp.C);
      expect(result.INF, `${fx.id}.INF`).toBe(exp.INF);
      expect(result.IF, `${fx.id}.IF`).toBe(exp.IF);
      expect(result.F, `${fx.id}.F`).toBe(exp.F);

      expectCloseOrNull(result.TER, exp.TER, `${fx.id}.TER`);
      expectCloseOrNull(result.CER, exp.CER, `${fx.id}.CER`);
      expectCloseOrNull(result.UER, exp.UER, `${fx.id}.UER`);
      expect(Math.abs(result.TER - (result.CER + result.UER))).toBeLessThanOrEqual(1e-12);

      expectCloseOrNull(result.KSPC, exp.KSPC, `${fx.id}.KSPC`);
      expectCloseOrNull(result.keystrokeAccuracy, exp.keystrokeAccuracy, `${fx.id}.keystrokeAccuracy`);
      expectCloseOrNull(result.netWpm, exp.netWpm, `${fx.id}.netWpm`);
      expectCloseOrNull(result.rawWpm, exp.rawWpm, `${fx.id}.rawWpm`);
      expectCloseOrNull(result.consistency, exp.consistency, `${fx.id}.consistency`);
      expectCloseOrNull(result.burstWpm, exp.burstWpm, `${fx.id}.burstWpm`);

      if (exp.strayKeystrokes !== undefined) {
        expect(result.strayKeystrokes, `${fx.id}.strayKeystrokes`).toBe(exp.strayKeystrokes);
      }
      if (exp.strayRate !== undefined) {
        expectCloseOrNull(result.strayRate, exp.strayRate, `${fx.id}.strayRate`);
      }
      if (exp.wordsCompleted !== undefined) {
        expect(result.wordsCompleted, `${fx.id}.wordsCompleted`).toBe(exp.wordsCompleted);
      }
      if (exp.wordsMissed !== undefined) {
        expect(result.wordsMissed, `${fx.id}.wordsMissed`).toBe(exp.wordsMissed);
      }
      if (exp.peakCombo !== undefined) {
        expect(result.peakCombo, `${fx.id}.peakCombo`).toBe(exp.peakCombo);
      }
      if (exp.medianTimeToLockMs !== undefined) {
        expectCloseOrNull(result.medianTimeToLockMs, exp.medianTimeToLockMs, `${fx.id}.medianTimeToLockMs`);
      }
      if (exp.perCodeMedianLatencyMs !== undefined) {
        expect(result.perCodeMedianLatencyMs).toEqual(exp.perCodeMedianLatencyMs);
      }
    });
  }
});

describe('Display formatting rules (§5.2 / §5.3)', () => {
  it('never rounds accuracy < 100 such as 99.95 up to "100%"', () => {
    expect(formatAccuracyDisplay(null)).toBe('—');
    expect(formatAccuracyDisplay(Number.NaN)).toBe('—');
    expect(formatAccuracyDisplay(100)).toBe('100%');
    expect(formatAccuracyDisplay(100, { allCorrect: false })).toBe('99.9%');
    expect(formatAccuracyDisplay(99.95)).toBe('99.9%');
    expect(formatAccuracyDisplay(99.99)).toBe('99.9%');
    expect(formatAccuracyDisplay(99.9999)).toBe('99.9%');
    expect(formatAccuracyDisplay(98.46)).toBe('98.5%');
    expect(formatAccuracyDisplay(95)).toBe('95.0%');
    expect(formatAccuracyDisplay(0)).toBe('0.0%');
  });

  it('hides WPM below 2.0 s active duration showing "—"', () => {
    expect(MIN_WPM_ACTIVE_DURATION_MS).toBe(2000);
    expect(BURST_WINDOW_MS).toBe(5000);
    expect(formatWpmDisplay(null, 5000)).toBe('—');
    expect(formatWpmDisplay(85, 0)).toBe('—');
    expect(formatWpmDisplay(85, 400)).toBe('—');
    expect(formatWpmDisplay(85, 1999)).toBe('—');
    expect(formatWpmDisplay(85.4, 2000)).toBe('85');
    expect(formatWpmDisplay(85.46, 2000, 1)).toBe('85.5');
  });

  it('reconstructs transcribedText from buffer when omitted and handles helpers', () => {
    const res = computeCanonicalMetrics({
      presentedText: 'orbit',
      events: [
        { t: 0, kind: 'char', char: 'o' },
        { t: 500, kind: 'char', char: 'x' },
        { t: 900, kind: 'backspace' },
        { t: 1300, kind: 'char', char: 'r' },
        { t: 1700, kind: 'char', char: 'b' },
        { t: 2100, kind: 'char', char: 'i' },
        { t: 2500, kind: 'char', char: 't' },
      ],
    });
    expect(res.C).toBe(5);
    expect(res.INF).toBe(0);
    expect(res.IF).toBe(1);
    expect(res.F).toBe(1);
    expect(res.KSPC).toBeCloseTo(7 / 5, 9);
    expect(computeMedian([])).toBeNull();
    expect(computeWpmRate(10, -5)).toBeNull();
    expect(computeSeriesConsistency([0, 0, 0])).toBe(0);
    expect(normalizeMetricText('a\r\nb', { codeMode: true })).toBe('a\nb');
  });
});

describe('SessionResult & SessionEvent[] forge-v3 adapters', () => {
  it('computes canonical Soukoreff & MacKenzie metrics from a prose SessionResult with fixes and pauses', () => {
    let now = 0;
    const controller = new SessionController(
      {
        clientSessionId: 'canon-session-1',
        ownerScope: 'local',
        mode: 'words',
        initialTarget: 'cat dog fox',
        correctionPolicy: 'current-word',
      },
      { now: () => now, wallNow: () => 1_790_000_000_000 + now },
    );

    const step = (text: string, dt = 250) => {
      now += dt;
      controller.input({ type: 'insert', text });
    };
    step('c', 0);
    step('x'); // typo
    now += 200;
    controller.input({ type: 'delete', start: 1, end: 2, text: '' });
    step('a');
    step('t');
    step(' ');
    controller.pause();
    now += 2000;
    controller.resume();
    for (const ch of 'dog fox') step(ch);

    const sessionResult = controller.result ?? controller.finish();
    const canonical = fromSessionResult(sessionResult);

    expect(canonical.C).toBe(11);
    expect(canonical.INF).toBe(0);
    expect(canonical.IF).toBe(1);
    expect(canonical.F).toBe(1);
    expect(canonical.TER).toBeCloseTo((1 / 12) * 100, 9);
    expect(canonical.CER).toBeCloseTo((1 / 12) * 100, 9);
    expect(canonical.UER).toBe(0);
    expect(canonical.KSPC).toBeCloseTo(13 / 11, 9);
    expect(canonical.keystrokeAccuracy).toBeCloseTo((11 / 12) * 100, 9);
    expect(canonical.netWpm).toBeCloseTo(sessionResult.metrics.wpm ?? 0, 6);
  });

  it('handles timed mode lookahead exclusion, range replacements, submissions, and free writing', () => {
    let now = 0;
    const timed = new SessionController(
      {
        clientSessionId: 'canon-timed-1',
        ownerScope: 'local',
        mode: 'time',
        durationMs: 15000,
        initialTarget: 'alpha bravo charlie delta echo foxtrot golf hotel',
      },
      { now: () => now, wallNow: () => 1_790_000_000_000 + now },
    );
    for (const ch of 'alpha bravo ') {
      now += 250;
      timed.input({ type: 'insert', text: ch });
    }
    now = 15250;
    timed.tick();
    const timedResult = timed.result!;
    const timedCanon = fromSessionResult(timedResult);
    expect(timedCanon.INF).toBe(0);
    expect(timedCanon.C).toBe(12);
    expect(timedCanon.UER).toBe(0);

    // Legacy range replace + non-inserting submit via fromSessionEvents
    const customCanon = fromSessionEvents(
      {
        clientSessionId: 'canon-replace-1',
        mode: 'words',
        initialTarget: 'cat dog',
      },
      [
        { sequence: 0, offsetMs: 0, type: 'insert', start: 0, end: 0, text: 'cxt ', provenance: 'keyboard' },
        { sequence: 1, offsetMs: 1000, type: 'replace', start: 0, end: 4, text: 'cat ', provenance: 'keyboard' },
        { sequence: 2, offsetMs: 2500, type: 'insert', start: 4, end: 4, text: 'dog', provenance: 'keyboard' },
        { sequence: 3, offsetMs: 2600, type: 'submit', start: 7, end: 7, text: '', provenance: 'keyboard' },
      ],
      2600,
      { finiteFinal: true },
    );
    expect(customCanon.C).toBe(7);
    expect(customCanon.INF).toBe(0);
    expect(customCanon.IF).toBe(1);
    expect(customCanon.F).toBe(1);

    // Free writing mode
    const freeCanon = fromSessionEvents(
      {
        clientSessionId: 'canon-free-1',
        mode: 'zen',
        scoringPolicy: 'free',
        initialTarget: '',
      },
      [
        { sequence: 0, offsetMs: 0, type: 'insert', start: 0, end: 0, text: 'hello world', provenance: 'keyboard' },
      ],
      3000,
    );
    expect(freeCanon.INF).toBe(0);
    expect(freeCanon.C).toBe(11);
  });
});
