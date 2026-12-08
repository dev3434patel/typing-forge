import { describe, expect, it } from 'vitest';
import {
  assertTypistGroundTruth,
  runSimulatedTypist,
  type SimulatedRunMode,
} from '../sim/typist';

const SAMPLE_PASSAGE =
  'steady vectors guide calm pilots past bright orbital beacons while crisp telemetry tracks every frame';

describe('Simulated Typist Ground-Truth Verification (§5.5)', () => {
  const speeds = [40, 80, 150] as const;
  const errorRates = [0, 0.02, 0.05, 0.1] as const;
  const correctionProbs = [0, 0.5, 1.0] as const;

  describe('Full parameter matrix (40/80/150 WPM × 0/2/5/10% error × 0/50/100% correction + jitter) via TypingInputController', () => {
    let comboSeed = 1001;
    for (const targetWpm of speeds) {
      for (const errorRate of errorRates) {
        for (const correctionProbability of correctionProbs) {
          const seed = comboSeed++;
          it(`matches ground truth within ±0.01 at ${targetWpm} WPM, err=${errorRate * 100}%, corr=${correctionProbability * 100}%`, () => {
            const run = runSimulatedTypist({
              seed,
              presentedText: SAMPLE_PASSAGE,
              targetWpm,
              errorRate,
              correctionProbability,
              jitter: 0.15,
              mode: 'practice',
            });

            expect(run.emittedIntents.length).toBeGreaterThan(0);
            expect(run.recordedEvents.length).toBeGreaterThan(0);
            assertTypistGroundTruth(run, 0.01);

            if (errorRate === 0) {
              expect(run.canonical.INF).toBe(0);
              expect(run.canonical.IF).toBe(0);
              expect(run.canonical.F).toBe(0);
              expect(run.canonical.TER).toBe(0);
              expect(run.canonical.keystrokeAccuracy).toBe(100);
            }
            if (correctionProbability === 1.0) {
              expect(run.canonical.INF).toBe(0);
              expect(run.canonical.UER).toBe(0);
            }
            if (correctionProbability === 0) {
              expect(run.canonical.IF).toBe(0);
              expect(run.canonical.F).toBe(0);
              expect(run.canonical.CER).toBe(0);
            }
          });
        }
      }
    }
  });

  describe('Every run mode driven through real TypingInputController', () => {
    const allModes: SimulatedRunMode[] = [
      'practice',
      'race',
      'word-invaders',
      'ghost-gp',
      'daily-gauntlet',
      'rhythm-typing',
      'key-tower',
      'snake-words',
      'lava-rise',
      'boss-duel',
      'signal-run',
      'accuracy-challenge',
    ];

    allModes.forEach((mode, idx) => {
      it(`drives ${mode} through TypingInputController and matches canonical ground truth within ±0.01`, () => {
        const runClean = runSimulatedTypist({
          seed: 5000 + idx * 17,
          presentedText: SAMPLE_PASSAGE,
          targetWpm: 80,
          errorRate: 0,
          correctionProbability: 1.0,
          jitter: 0.1,
          mode,
        });
        assertTypistGroundTruth(runClean, 0.01);

        const runWithErrors = runSimulatedTypist({
          seed: 7000 + idx * 31,
          presentedText: SAMPLE_PASSAGE,
          targetWpm: 80,
          errorRate: 0.05,
          correctionProbability: 0.5,
          jitter: 0.15,
          mode,
        });
        assertTypistGroundTruth(runWithErrors, 0.01);
      });
    });
  });

  it('produces zero-jitter periodic intervals matching target WPM accurately', () => {
    const run = runSimulatedTypist({
      seed: 42,
      presentedText: SAMPLE_PASSAGE,
      targetWpm: 80,
      errorRate: 0,
      correctionProbability: 0,
      jitter: 0,
      mode: 'race',
    });
    assertTypistGroundTruth(run, 0.01);
    expect(run.canonical.netWpm).not.toBeNull();
    // N chars across N-1 intervals of 150ms gives N/(N-1) * 80 WPM
    const n = SAMPLE_PASSAGE.length;
    const expectedExactWpm = (n / (n - 1)) * 80;
    expect(Math.abs((run.canonical.netWpm as number) - expectedExactWpm)).toBeLessThanOrEqual(0.01);
  });
});
