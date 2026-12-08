import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../engine/random';
import { areCharsPhysicallyAdjacent } from '../../input/layouts';
import {
  DIRECTOR_STEP_MS,
  FLOW_ACCURACY_MAX,
  FLOW_ACCURACY_MIN,
  FlowDirector,
  MAX_STEP_MULTIPLIER,
  MIN_STEP_MULTIPLIER,
  computeRankedCurvePressure,
  decomposePressure,
  formatDirectorStepLogs,
} from '../flow-director';
import {
  PROFANITY_BLOCKLIST,
  TARGET_WEAK_KEY_RATE,
  WORD_TIERS,
  WORD_TIER_PACKS,
  classifyWordTier,
  containsBlockedTerm,
  extractTopWeakKeys,
  pickAdaptiveWord,
  scoreWordDifficulty,
  splitGraphemes,
  wordContainsAnyKey,
} from '../word-tiers';

interface SimShip {
  id: number;
  word: string;
  remainingChars: number;
  spawnedAt: number;
  y: number;
  speedPerSec: number;
  locked: boolean;
}

/**
 * Closed-loop discrete-time Word Invaders simulation driven by a seeded typist at `targetWpm`
 * over `durationMs` (default 90_000 ms), feeding real keystrokes, spawn->lock latencies,
 * wave completions, and hull impacts into `FlowDirector`.
 */
function simulateCasualWordInvaders(targetWpm: number, seed: string, durationMs = 90_000) {
  const rng = new SeededRandom(seed);
  const director = new FlowDirector({
    mode: 'casual',
    variant: 'endless',
    difficulty: 'normal',
    startingPressure: 1.0,
  });

  const dtMs = 20;
  const ships: SimShip[] = [];
  let nextShipId = 1;
  let lockedShipId: number | null = null;
  let nextSpawnAt = 250;
  let nextKeystrokeAt = 320;
  let completedWords = 0;
  let wave = 1;

  // Mean inter-key interval for targetWpm (5 chars = 1 standard word).
  const baseIkiMs = 60_000 / (targetWpm * 5);
  // Visual target-acquisition latency (~220ms at 150 WPM up to ~380ms at 40 WPM).
  const visualReactionMs = Math.round(180 + 8_000 / targetWpm);
  // Reference comfortable WPM at startingPressure = 1.0 (~78 WPM).
  const referenceWpmAtUnitPressure = 78;

  for (let t = 0; t <= durationMs; t += dtMs) {
    const snap = director.snapshot();

    // 1. Advance active descending ships and check hull collisions (y >= 1.0).
    for (let i = ships.length - 1; i >= 0; i--) {
      const ship = ships[i];
      ship.y += (ship.speedPerSec * dtMs) / 1000;
      if (ship.y >= 1.0) {
        if (lockedShipId === ship.id) lockedShipId = null;
        ships.splice(i, 1);
        director.recordHullLoss(t, 1, wave);
      }
    }

    // 2. Spawn new ship when timer elapses (or promptly if playfield was cleared).
    if ((t >= nextSpawnAt || ships.length === 0) && ships.length < 18) {
      const activeFirstLetters = ships
        .map((s) => s.word[s.word.length - s.remainingChars]?.toLowerCase() ?? '')
        .filter(Boolean);
      const word = pickAdaptiveWord({
        rng,
        tier: snap.wordTierFloat,
        activeFirstLetters,
        layoutId: 'qwerty',
        weakKeys: ['q', 'z', 'x'],
        trainWeakKeys: true,
        mode: 'casual',
      });
      ships.push({
        id: nextShipId++,
        word,
        remainingChars: splitGraphemes(word).length,
        spawnedAt: t,
        y: 0.06,
        speedPerSec: 0.088 * snap.speedMultiplier,
        locked: false,
      });
      const baseIntervalMs = 1_650 / snap.spawnRateMultiplier;
      const jitter = 0.94 + rng.next() * 0.12;
      nextSpawnAt = t + baseIntervalMs * jitter;
    }

    // 3. Simulated typist locks nearest visible threat (after reaction latency) and types at `targetWpm`.
    const reactableShips = ships.filter((s) => t - s.spawnedAt >= visualReactionMs);
    if (t >= nextKeystrokeAt && reactableShips.length > 0) {
      let target = lockedShipId !== null ? ships.find((s) => s.id === lockedShipId) ?? null : null;
      if (!target) {
        // Lock ship with shortest time-to-impact (§4.3).
        reactableShips.sort((a, b) => (1 - a.y) / a.speedPerSec - (1 - b.y) / b.speedPerSec);
        target = reactableShips[0];
        lockedShipId = target.id;
        target.locked = true;
        director.recordTargetLock(t, target.spawnedAt);
      }

      // Continuous speed-accuracy & pressure-stress response around referenceWpmAtUnitPressure:
      const loadRatio = (snap.pressure * referenceWpmAtUnitPressure) / targetWpm;
      const queueStress = Math.max(0, ships.length - 3) * 0.01;
      const errorProb = Math.min(
        0.2,
        Math.max(0.006, 0.006 + 0.049 * Math.pow(loadRatio, 2.8) + queueStress),
      );

      const isCorrect = rng.next() >= errorProb;
      director.recordKeystroke(t, isCorrect);

      if (isCorrect) {
        target.remainingChars -= 1;
        if (target.remainingChars <= 0) {
          const idx = ships.findIndex((s) => s.id === target!.id);
          if (idx >= 0) ships.splice(idx, 1);
          lockedShipId = null;
          completedWords += 1;
          if (completedWords % 6 === 0) {
            wave += 1;
            director.recordWaveAdvance(wave);
          }
          // Brief inter-word saccade before next target lock.
          nextKeystrokeAt = t + baseIkiMs * (1.25 + rng.next() * 0.3);
        } else {
          nextKeystrokeAt = t + baseIkiMs * (0.85 + rng.next() * 0.3);
        }
      } else {
        // Forgiving shooter input keeps progress, slight recovery hesitation on wrong key.
        nextKeystrokeAt = t + baseIkiMs * (1.1 + rng.next() * 0.25);
      }
    }

    // 4. Evaluate FlowDirector at every 10_000 ms boundary.
    if (t > 0 && t % DIRECTOR_STEP_MS === 0) {
      director.advanceTo(t);
    }
  }

  return { director, completedWords, wave };
}

describe('Phase 6 (GATE 6) — FlowDirector & Tiered Adaptive Word Generation (§9)', () => {
  it('converges 40 WPM, 80 WPM, and 150 WPM simulated typists into the target flow band within 90 s', () => {
    const run40 = simulateCasualWordInvaders(40, 'gate6-40wpm', 90_000);
    const run80 = simulateCasualWordInvaders(80, 'gate6-80wpm', 90_000);
    const run150 = simulateCasualWordInvaders(150, 'gate6-150wpm', 90_000);

    for (const [label, run] of [
      ['40 WPM', run40],
      ['80 WPM', run80],
      ['150 WPM', run150],
    ] as const) {
      const logs = run.director.logs;
      expect(logs).toHaveLength(9);

      // Print real structured DirectorStepLog summaries for Gate 6 verification.
      console.info(formatDirectorStepLogs(label, logs));

      for (const step of logs) {
        // Every 10s step is clamped to [0.90, 1.10] (±10%).
        expect(step.stepMultiplier).toBeGreaterThanOrEqual(MIN_STEP_MULTIPLIER - 1e-6);
        expect(step.stepMultiplier).toBeLessThanOrEqual(MAX_STEP_MULTIPLIER + 1e-6);

        // Unified pressure = spawnRateMultiplier * speedMultiplier * wordTierFloat.
        const recomputed =
          step.spawnRateMultiplier * step.speedMultiplier * step.wordTierFloat;
        expect(recomputed).toBeCloseTo(step.nextPressure, 2);
      }

      // Must converge into the target flow band within 90 s and settle in-band by the final window.
      const firstFlowStep = logs.find((l) => l.inFlowBand);
      expect(firstFlowStep).toBeDefined();
      expect(firstFlowStep!.elapsedMs).toBeLessThanOrEqual(90_000);

      const finalWindow = logs.slice(-2);
      expect(finalWindow.some((l) => l.inFlowBand)).toBe(true);
      const last = logs.at(-1)!;
      expect(last.rollingAccuracy).toBeGreaterThanOrEqual(FLOW_ACCURACY_MIN);
      expect(last.rollingAccuracy).toBeLessThanOrEqual(FLOW_ACCURACY_MAX);
      expect(last.hullLossPerTwoWaves).toBeLessThan(1);
    }

    // Calibrated equilibrium pressures strictly separate 40 < 80 < 150 WPM typists.
    expect(run40.director.pressure).toBeLessThan(run80.director.pressure);
    expect(run80.director.pressure).toBeLessThan(run150.director.pressure);
  });

  it('injects top-3 weak keys within 25% ± 5% (20% - 30%) over 2,000 words in casual mode and 0% when disabled or ranked/daily', () => {
    const totalWords = 2_000;

    for (const weakKeys of [
      ['q', 'z', 'x'],
      ['p', 'b', 'v'],
    ] as const) {
      const rngTrained = new SeededRandom(`weak-on-${weakKeys.join('')}`);
      let trainedHits = 0;
      for (let i = 0; i < totalWords; i++) {
        const tier = WORD_TIERS[i % WORD_TIERS.length];
        const word = pickAdaptiveWord({
          rng: rngTrained,
          tier,
          weakKeys,
          trainWeakKeys: true,
          mode: 'casual',
        });
        if (wordContainsAnyKey(word, weakKeys)) trainedHits++;
      }
      const trainedRate = trainedHits / totalWords;
      expect(trainedRate).toBeGreaterThanOrEqual(TARGET_WEAK_KEY_RATE - 0.05); // >= 0.20
      expect(trainedRate).toBeLessThanOrEqual(TARGET_WEAK_KEY_RATE + 0.05); // <= 0.30

      // When trainWeakKeys is false, word sequence matches baseline (empty weakKeys) identically.
      const rngDisabled = new SeededRandom(`weak-off-${weakKeys.join('')}`);
      const rngBaseline = new SeededRandom(`weak-off-${weakKeys.join('')}`);
      const rngRanked = new SeededRandom(`weak-off-${weakKeys.join('')}`);
      const rngDaily = new SeededRandom(`weak-off-${weakKeys.join('')}`);

      let baselineHits = 0;
      for (let i = 0; i < totalWords; i++) {
        const tier = WORD_TIERS[i % WORD_TIERS.length];
        const disabledWord = pickAdaptiveWord({
          rng: rngDisabled,
          tier,
          weakKeys,
          trainWeakKeys: false,
          mode: 'casual',
        });
        const baselineWord = pickAdaptiveWord({
          rng: rngBaseline,
          tier,
          weakKeys: [],
          trainWeakKeys: false,
          mode: 'casual',
        });
        const rankedWord = pickAdaptiveWord({
          rng: rngRanked,
          tier,
          weakKeys,
          trainWeakKeys: true,
          mode: 'ranked',
        });
        const dailyWord = pickAdaptiveWord({
          rng: rngDaily,
          tier,
          weakKeys,
          trainWeakKeys: true,
          mode: 'daily',
        });
        if (wordContainsAnyKey(baselineWord, weakKeys)) baselineHits++;
        expect(disabledWord).toBe(baselineWord);
        expect(rankedWord).toBe(baselineWord);
        expect(dailyWord).toBe(baselineWord);
      }
      const baselineRate = baselineHits / totalWords;
      console.info(
        `[WeakKeyInjection: ${weakKeys.join(',')}] trained=${trainedHits}/${totalWords} (${(trainedRate * 100).toFixed(2)}%) | baseline/disabled/ranked/daily=${baselineHits}/${totalWords} (${(baselineRate * 100).toFixed(2)}%)`,
      );
    }
  });

  it('respects unique active first letters, physical layout adjacency, and top-3 weak-key extraction', () => {
    const extracted = extractTopWeakKeys({
      e: { accuracy: 0.98, n: 100 },
      q: { accuracy: 0.74, n: 25 },
      z: { accuracy: 0.79, n: 22 },
      x: { accuracy: 0.82, n: 30 },
      p: { accuracy: 0.86, n: 40 },
      v: { accuracy: 0.65, n: 2 }, // below minSamples=5 -> ignored
    });
    expect(extracted).toEqual(['q', 'z', 'x']);

    // Verify layout-aware non-adjacent starting key selection across QWERTY and AZERTY.
    for (const layoutId of ['qwerty', 'azerty', 'dvorak'] as const) {
      const rng = new SeededRandom(`adj-${layoutId}`);
      const activeFirstLetters = ['f', 'j'];
      for (let i = 0; i < 200; i++) {
        const word = pickAdaptiveWord({
          rng,
          tier: 2,
          activeFirstLetters,
          layoutId,
          weakKeys: ['q', 'z', 'x'],
          trainWeakKeys: true,
        });
        const first = word[0].toLowerCase();
        expect(activeFirstLetters).not.toContain(first);
        expect(areCharsPhysicallyAdjacent(first, 'f', layoutId)).toBe(false);
        expect(areCharsPhysicallyAdjacent(first, 'j', layoutId)).toBe(false);
      }
    }
  });

  it('asserts 0 shipped words across all tiers and languages match PROFANITY_BLOCKLIST and all are NFC-normalized', () => {
    expect(PROFANITY_BLOCKLIST.size).toBeGreaterThan(50);
    expect(containsBlockedTerm('shit')).toBe(true);
    expect(containsBlockedTerm('FUCKING')).toBe(true);
    expect(containsBlockedTerm('classic')).toBe(false);
    expect(containsBlockedTerm('compass')).toBe(false);

    let totalChecked = 0;
    let blockedMatches = 0;
    for (const pack of Object.values(WORD_TIER_PACKS)) {
      for (const tier of WORD_TIERS) {
        const words = pack.tiers[tier];
        expect(words.length).toBeGreaterThan(50);
        for (const word of words) {
          totalChecked += 1;
          expect(word).toBe(word.normalize('NFC'));
          if (containsBlockedTerm(word) || PROFANITY_BLOCKLIST.has(word.toLowerCase())) {
            blockedMatches += 1;
          }
        }
      }
    }
    expect(totalChecked).toBeGreaterThan(800);
    expect(blockedMatches).toBe(0);

    // Difficulty scoring & tier monotonicity sanity check.
    expect(scoreWordDifficulty('air')).toBeLessThan(scoreWordDifficulty('quicksilver'));
    expect(classifyWordTier('calm')).toBe(1);
    expect(classifyWordTier('quicksilver')).toBe(4);
  });

  it('locks ranked mode to a deterministic curve that never drops below starting pressure and has no ceiling in endless mode', () => {
    const strugglingRanked = new FlowDirector({
      mode: 'ranked',
      variant: 'mission',
      startingPressure: 1.2,
      rankedStepGrowth: 1.04,
    });
    const cruisingRanked = new FlowDirector({
      mode: 'ranked',
      variant: 'mission',
      startingPressure: 1.2,
      rankedStepGrowth: 1.04,
    });

    for (let step = 1; step <= 9; step++) {
      const elapsedMs = step * DIRECTOR_STEP_MS;
      const sLog = strugglingRanked.evaluateWindow(
        {
          elapsedMs,
          rollingAccuracy: 68,
          medianTimeToLockMs: 2_400,
          hullLossPerTwoWaves: 3,
        },
        step,
      );
      const cLog = cruisingRanked.evaluateWindow(
        {
          elapsedMs,
          rollingAccuracy: 99.4,
          medianTimeToLockMs: 190,
          hullLossPerTwoWaves: 0,
        },
        step,
      );

      expect(sLog.decision).toBe('ranked_curve');
      expect(sLog.nextPressure).toBeGreaterThanOrEqual(strugglingRanked.startingPressure);
      expect(sLog.nextPressure).toBe(cLog.nextPressure);
      expect(sLog.nextPressure).toBeCloseTo(computeRankedCurvePressure(1.2, step, 1.04), 3);
    }

    // Endless casual mode has no upper ceiling and unlocks all enemy families and word tiers progressively.
    const endless = new FlowDirector({
      mode: 'casual',
      variant: 'endless',
      startingPressure: 1.0,
    });
    for (let step = 1; step <= 25; step++) {
      endless.evaluateWindow(
        {
          elapsedMs: step * DIRECTOR_STEP_MS,
          rollingAccuracy: 99.1,
          medianTimeToLockMs: 180,
          hullLossPerTwoWaves: 0,
        },
        step,
      );
    }
    expect(endless.pressure).toBeGreaterThan(8.0);
    const finalSnap = decomposePressure(endless.pressure);
    expect(finalSnap.wordTier).toBe(4);
    expect(finalSnap.unlockedWordTiers).toEqual([1, 2, 3, 4]);
    expect(finalSnap.unlockedEnemyFamilies).toEqual([
      'drifter',
      'weaver',
      'splitter',
      'shielded',
      'carrier',
      'boss',
    ]);
  });
});
