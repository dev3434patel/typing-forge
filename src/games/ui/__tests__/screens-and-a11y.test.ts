import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ARCADE_VERSION, type GameEvidence } from '../../engine/types';
import { MODE_IDS } from '../../modes/catalog';
import {
  COLORBLIND_PRESETS_LIST,
  GAME_THEME_TOKENS,
  NEUTRAL_SWATCHES,
  SEMANTIC_PALETTES,
  effectiveGamePlateHex,
  wcagContrastRatio,
} from '../../theme/tokens';
import { ArcadeTutorial } from '../ArcadeTutorial';
import { GamePreview } from '../GamePreview';
import { RhythmCalibration } from '../RhythmCalibration';
import {
  CALIBRATION_BEAT_SEC,
  GAME_PRESENTATION,
  RESULTS_KEYBOARD_GUARD_MS,
  TUTORIAL_DURATION_MS,
  buildLearnFocusHref,
  clampRhythmOffsetMs,
  computeArcadeGrade,
  computeBeatTapDeltaMs,
  extractWeakestKeysAndHeatmap,
  formatArcadeResultAccuracy,
  formatRelativePlayedAt,
  hasCompletedTutorial,
  isResultsKeyboardGuardActive,
  markTutorialCompleted,
  readRhythmOffsetMs,
  resolveTutorialStepIndex,
  summarizeCalibrationTaps,
  writeRhythmOffsetMs,
} from '../game-presentation';

const UI_DIR = path.resolve(import.meta.dirname, '..');

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('§10 Results Grade S/A/B/C/D formula', () => {
  it('awards Grade S only when accuracy >= 98%, pace >= 1.15x target, and >= 3 words completed', () => {
    const res = computeArcadeGrade({
      accuracy: 98.4,
      netWpm: 54, // 54 >= 45 * 1.15 (51.75)
      difficulty: 'normal',
      completedWords: 12,
      insertionAttempts: 64,
    });
    expect(res.grade).toBe('S');
    expect(res.targetWpm).toBe(45);
    expect(res.paceRatio).toBeGreaterThanOrEqual(1.15);
  });

  it('prevents high speed with sub-95% accuracy from earning Grade S or A', () => {
    const fastButSloppy = computeArcadeGrade({
      accuracy: 93.8,
      netWpm: 125,
      difficulty: 'normal',
      completedWords: 28,
      insertionAttempts: 150,
    });
    expect(fastButSloppy.grade).toBe('B');
  });

  it('distinguishes Grades A, B, C, and D across accuracy and pace boundaries', () => {
    expect(
      computeArcadeGrade({
        accuracy: 96.2,
        netWpm: 42, // >= 45 * 0.90 (40.5)
        difficulty: 'normal',
        completedWords: 8,
        insertionAttempts: 45,
      }).grade,
    ).toBe('A');

    expect(
      computeArcadeGrade({
        accuracy: 91.5,
        netWpm: 32, // >= 45 * 0.65 (29.25)
        difficulty: 'normal',
        completedWords: 5,
        insertionAttempts: 30,
      }).grade,
    ).toBe('B');

    expect(
      computeArcadeGrade({
        accuracy: 84.0,
        netWpm: 25,
        difficulty: 'normal',
        completedWords: 3,
        insertionAttempts: 20,
      }).grade,
    ).toBe('C');

    expect(
      computeArcadeGrade({
        accuracy: 76.5,
        netWpm: 60,
        difficulty: 'normal',
        completedWords: 6,
        insertionAttempts: 32,
      }).grade,
    ).toBe('D');

    expect(
      computeArcadeGrade({
        accuracy: null,
        netWpm: null,
        difficulty: 'easy',
        completedWords: 0,
        insertionAttempts: 0,
      }).grade,
    ).toBe('D');
  });

  it('scales target pace by difficulty (Easy 35, Normal 45, Hard 60) or explicit player median WPM', () => {
    const hardCheck = computeArcadeGrade({
      accuracy: 99.0,
      netWpm: 65, // < 60 * 1.15 (69) -> Grade A on Hard, whereas S on Normal
      difficulty: 'hard',
      completedWords: 10,
      insertionAttempts: 55,
    });
    expect(hardCheck.grade).toBe('A');

    const hardS = computeArcadeGrade({
      accuracy: 99.0,
      netWpm: 72, // >= 69
      difficulty: 'hard',
      completedWords: 10,
      insertionAttempts: 55,
    });
    expect(hardS.grade).toBe('S');
  });
});

describe('§10 400 ms post-results keyboard input guard & accuracy display', () => {
  it('blocks keyboard actions strictly during the first 400 ms after results mount', () => {
    expect(RESULTS_KEYBOARD_GUARD_MS).toBe(400);
    const mountedAt = 1_250;
    expect(isResultsKeyboardGuardActive(mountedAt, 1_250)).toBe(true);
    expect(isResultsKeyboardGuardActive(mountedAt, 1_400)).toBe(true);
    expect(isResultsKeyboardGuardActive(mountedAt, 1_649.9)).toBe(true);
    expect(isResultsKeyboardGuardActive(mountedAt, 1_650)).toBe(false);
    expect(isResultsKeyboardGuardActive(mountedAt, 2_500)).toBe(false);
  });

  it('never rounds sub-100 accuracy (e.g. 99.95%) up to 100% while preserving 100.0% on error-free runs', () => {
    expect(formatArcadeResultAccuracy(99.95, false)).toBe('99.9%');
    expect(formatArcadeResultAccuracy(99.99, false)).toBe('99.9%');
    expect(formatArcadeResultAccuracy(100, false)).toBe('99.9%');
    expect(formatArcadeResultAccuracy(100, true)).toBe('100.0%');
    expect(formatArcadeResultAccuracy(null, false)).toBe('—');
  });

  it('formats relative last-played timestamps without filler', () => {
    const now = Date.UTC(2026, 10, 24, 16, 0, 0);
    expect(formatRelativePlayedAt(null, now)).toBe('Unplayed');
    expect(formatRelativePlayedAt(now - 20_000, now)).toBe('Just now');
    expect(formatRelativePlayedAt(now - 15 * 60_000, now)).toBe('15m ago');
    expect(formatRelativePlayedAt(now - 4 * 3_600_000, now)).toBe('4h ago');
    expect(formatRelativePlayedAt(now - 26 * 3_600_000, now)).toBe('Yesterday');
    expect(formatRelativePlayedAt(now - 5 * 86_400_000, now)).toBe('5d ago');
  });
});

describe('§10 & §12 Weakest 5 keys extraction, heatmap & /learn?focusKeys deep-link', () => {
  it('ranks the 5 weakest keys by error rate and builds a valid /learn?focusKeys=... URL', () => {
    const mockEvidence = {
      version: ARCADE_VERSION,
      gameId: 'word-invaders',
      difficulty: 'normal',
      variant: 'mission',
      seed: 'test-seed',
      score: 1200,
      completedWords: 10,
      outcome: 'Run complete.',
      verification: 'local-unverified',
      keyStats: {
        q: { attempts: 10, errors: 4, errorRate: 0.4, medianLatencyMs: 180 },
        z: { attempts: 8, errors: 2, errorRate: 0.25, medianLatencyMs: 165 },
        p: { attempts: 12, errors: 2, errorRate: 2 / 12, medianLatencyMs: 150 },
        k: { attempts: 10, errors: 1, errorRate: 0.1, medianLatencyMs: 140 },
        m: { attempts: 20, errors: 1, errorRate: 0.05, medianLatencyMs: 130 },
        e: { attempts: 30, errors: 1, errorRate: 1 / 30, medianLatencyMs: 95 },
        a: { attempts: 25, errors: 0, errorRate: 0, medianLatencyMs: 90 },
      },
      gameEvents: [],
      session: {
        schemaVersion: 3,
        metricsVersion: 'forge-v3',
        clientSessionId: 'sess-1',
        ownerScope: 'guest',
        status: 'finished',
        startedAtWall: 1000,
        finishedAtWall: 25_000,
        elapsedMs: 24_000,
        wallDurationMs: 24_000,
        targetText: 'orbit vector',
        finalTranscript: 'orbit vector',
        configuration: {
          mode: 'words',
          language: 'en',
          initialTarget: 'orbit vector',
          startImmediately: false,
          privacy: 'public-corpus',
        },
        events: [],
        pauseIntervals: [],
        assistance: [],
        metrics: {
          wpm: 58,
          rawWpm: 62,
          inputAccuracy: 94.5,
          finalAccuracy: 100,
          consistency: 88,
          insertionAttempts: 115,
          correctAttempts: 104,
          incorrectAttempts: 11,
          creditedUnits: 60,
          retainedUnits: 60,
          deletedUnits: 0,
          deletionActions: 0,
          uncorrectedErrors: 0,
        },
      },
    } as unknown as GameEvidence;

    const extracted = extractWeakestKeysAndHeatmap(mockEvidence);
    expect(extracted.weakestKeys).toHaveLength(5);
    expect(extracted.weakestKeys.map((k) => k.key)).toEqual(['q', 'z', 'p', 'k', 'm']);
    expect(extracted.learnHref).toBe('/learn?focusKeys=q%2Cz%2Cp%2Ck%2Cm&keys=q%2Cz%2Cp%2Ck%2Cm');
    expect(extracted.heatmap.q).toEqual({ attempts: 10, errors: 4, errorRate: 0.4 });
    expect(buildLearnFocusHref([])).toBe('/learn');
  });
});

describe('§8.4 & §10 Tutorial & Rhythm Calibration persistence and math', () => {
  it('tracks 20-second tutorial completion per owner and game without cross-owner leakage', () => {
    expect(TUTORIAL_DURATION_MS).toBe(20_000);
    const storage = createMemoryStorage();
    expect(hasCompletedTutorial('owner-a', 'word-invaders', storage)).toBe(false);

    markTutorialCompleted('owner-a', 'word-invaders', storage);
    expect(hasCompletedTutorial('owner-a', 'word-invaders', storage)).toBe(true);
    expect(hasCompletedTutorial('owner-a', 'lava-rise', storage)).toBe(false);
    expect(hasCompletedTutorial('owner-b', 'word-invaders', storage)).toBe(false);

    expect(resolveTutorialStepIndex(0, false, 0)).toBe(0);
    expect(resolveTutorialStepIndex(1_000, true, 0)).toBe(1);
    expect(resolveTutorialStepIndex(2_000, false, 1)).toBe(2);
  });

  it('computes signed AudioContext beat tap offsets and clamps persisted offsets to [-200, +200] ms', () => {
    const storage = createMemoryStorage();
    const origin = 10.0;
    // Simulate 5 taps consistently +18 ms after each 110 BPM beat
    const deltas = [0, 1, 2, 3, 4].map((beatIdx) =>
      computeBeatTapDeltaMs(origin + beatIdx * CALIBRATION_BEAT_SEC + 0.018, origin),
    );
    const calibrated = summarizeCalibrationTaps(deltas);
    expect(calibrated).toBe(18);

    writeRhythmOffsetMs(calibrated, storage);
    expect(readRhythmOffsetMs(storage)).toBe(18);

    expect(clampRhythmOffsetMs(480)).toBe(200);
    expect(clampRhythmOffsetMs(-480)).toBe(-200);
  });
});

describe('§6.2, §6.4 & §13 Anti-"AI look" & WCAG 2.2 AA contrast audit across src/games/ui/**', () => {
  it('enforces zero backdrop-filter, zero multi-hue decorative gradients, zero emoji icons, and zero filler copy', () => {
    const cssSource = readFileSync(path.join(UI_DIR, 'arcade.css'), 'utf8');
    expect(cssSource).not.toMatch(/backdrop-filter/i);
    expect(cssSource).not.toMatch(/background-clip\s*:\s*text/i);
    expect(cssSource).not.toMatch(/linear-gradient\s*\(/i);
    expect(cssSource).not.toMatch(/radial-gradient\s*\(/i);

    const uiFiles = readdirSync(UI_DIR).filter((name) => /\.(ts|tsx|css)$/.test(name));
    expect(uiFiles.length).toBeGreaterThanOrEqual(8);

    const forbiddenFiller = /unleash your potential|level up your skills|elevate your typing|supercharge your|world-class/i;
    // Allow geometric check tick U+2713 ('✓') specified in ART_BIBLE.md §2.2; forbid all decorative emoji icons.
    const emojiPattern = /(?!\u2713)[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

    for (const file of uiFiles) {
      const content = readFileSync(path.join(UI_DIR, file), 'utf8');
      expect(content, `${file} must not contain motivational filler`).not.toMatch(forbiddenFiller);
      expect(content, `${file} must not use emoji icons`).not.toMatch(emojiPattern);
    }

    for (const modeId of MODE_IDS) {
      const spec = GAME_PRESENTATION[modeId];
      expect(spec.goal.length).toBeGreaterThan(12);
      expect(spec.tutorialSteps).toHaveLength(3);
    }
  });

  it('guarantees >= 7.0:1 plate contrast for every mode and >= 4.5:1 HUD contrast across all colorblind presets', () => {
    const hudBg = NEUTRAL_SWATCHES.step1.hex;
    expect(wcagContrastRatio(NEUTRAL_SWATCHES.step3.hex, hudBg)).toBeGreaterThanOrEqual(7.0);
    expect(wcagContrastRatio(NEUTRAL_SWATCHES.step4.hex, hudBg)).toBeGreaterThanOrEqual(15.0);

    for (const modeId of MODE_IDS) {
      const plateHex = effectiveGamePlateHex(modeId);
      const theme = GAME_THEME_TOKENS[modeId];
      expect(wcagContrastRatio(theme.remainingLetterHex, plateHex)).toBeGreaterThanOrEqual(7.0);
      expect(wcagContrastRatio(theme.accentHex, plateHex)).toBeGreaterThanOrEqual(7.0);
    }

    for (const preset of COLORBLIND_PRESETS_LIST) {
      const semantic = SEMANTIC_PALETTES[preset];
      expect(wcagContrastRatio(semantic.correct.hex, hudBg)).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrastRatio(semantic.error.hex, hudBg)).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrastRatio(semantic.warn.hex, hudBg)).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrastRatio(semantic.focus.hex, hudBg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('§6 & §10 Vector Instrument component markup & ARIA contracts', () => {
  it('renders bespoke GamePreview SVG scenes for all 8 arcade modes using GAME_THEME_TOKENS accents', () => {
    for (const modeId of MODE_IDS) {
      const html = renderToStaticMarkup(createElement(GamePreview, { game: modeId }));
      const theme = GAME_THEME_TOKENS[modeId];
      expect(html).toContain(`preview-${modeId}`);
      expect(html).toContain(`aria-hidden="true"`);
      expect(html).toContain(theme.accentHex);
      expect(html).toContain(theme.worldBgHex);
      expect(html).not.toContain('radialGradient');
    }
  });

  it('renders ArcadeTutorial as an accessible inline region with Skip button and step progress', () => {
    const html = renderToStaticMarkup(
      createElement(ArcadeTutorial, {
        gameId: 'word-invaders',
        active: true,
        paused: false,
        locked: true,
        wordsCompleted: 0,
        onComplete: () => {},
        onSkip: () => {},
      }),
    );
    expect(html).toContain('aria-label="Interactive tutorial"');
    expect(html).toContain('COACH 2/3');
    expect(html).toContain('>Skip</button>');

    const hiddenHtml = renderToStaticMarkup(
      createElement(ArcadeTutorial, {
        gameId: 'word-invaders',
        active: false,
        paused: false,
        locked: false,
        wordsCompleted: 0,
        onComplete: () => {},
        onSkip: () => {},
      }),
    );
    expect(hiddenHtml).toBe('');
  });

  it('renders RhythmCalibration dialog with Audio offset slider, pulse trigger, and Reset/Save controls', () => {
    const html = renderToStaticMarkup(
      createElement(RhythmCalibration, {
        valueMs: 15,
        reducedMotion: false,
        onChange: () => {},
        onClose: () => {},
      }),
    );
    expect(html).toContain('aria-label="Rhythm audio latency calibration"');
    expect(html).toContain('aria-label="Audio offset milliseconds"');
    expect(html).toContain('+15 ms');
    expect(html).toContain('Start 110 BPM pulse');
    expect(html).toContain('Reset 0ms');
    expect(html).toContain('Save offset');
  });
});
