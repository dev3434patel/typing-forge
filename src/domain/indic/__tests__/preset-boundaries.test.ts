import { describe, expect, it } from 'vitest';
import { applyNumerals, EXAM_PRESETS, judge, PRESET_FILES, presetProblems, scoreBand } from '../presets';
import { INDIC_LAYOUTS } from '../layouts';
import { RULE_SETS } from '../scoring';
import landing from '../landing/content.json';
import type { ScoreResult } from '../scoring';

const score = (fields: Partial<ScoreResult>): ScoreResult => ({
  diffs: [], fullMistakes: 0, halfMistakes: 0, mistakes: 0, typedWords: 300, attemptedPassageWords: 300, minutes: 10,
  grossWpm: 30, netWpm: 30, keystrokeWpm: 30, kdph: 9000, keyPressesPerHour: 9000, accuracy: 100, errorPercent: 0, ...fields,
});

describe('every exam preset: pass/fail exactly at, just below and just above its mark', () => {
  for (const preset of EXAM_PRESETS.filter((candidate) => candidate.exam)) {
    const metric = preset.passMetric as 'netWpm' | 'kdph' | 'grossWpm';
    const step = metric === 'kdph' ? 1 : 0.01;
    it(`${preset.id}: at ${preset.passThreshold} passes`, () => expect(judge(preset, score({ [metric]: preset.passThreshold })).passed).toBe(true));
    it(`${preset.id}: just below fails`, () => expect(judge(preset, score({ [metric]: preset.passThreshold - step })).passed).toBe(false));
    it(`${preset.id}: just above passes`, () => expect(judge(preset, score({ [metric]: preset.passThreshold + step })).passed).toBe(true));
    if (preset.maxErrorPercent !== undefined) {
      const limit = preset.maxErrorPercent;
      it(`${preset.id}: error exactly ${limit}% passes, just above fails`, () => {
        expect(judge(preset, score({ [metric]: preset.passThreshold, errorPercent: limit })).passed).toBe(true);
        expect(judge(preset, score({ [metric]: preset.passThreshold, errorPercent: limit + 0.01 })).passed).toBe(false);
      });
    }
  }
});

describe('preset data', () => {
  it('every preset file names its source and the date it was verified', () => {
    for (const file of PRESET_FILES) {
      expect(file.source.length, file.id).toBeGreaterThan(20);
      expect(file.last_verified, file.id).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
      expect(file.layouts.length, file.id).toBeGreaterThan(0);
    }
  });
  it('CPCT score bands, at every border', () => {
    const cpct = EXAM_PRESETS.find((preset) => preset.id === 'cpct-hindi')!;
    const marks: [number, number | undefined][] = [
      [0, undefined], [19.99, undefined], [20, 50], [25, 50], [25.99, 50], [26, 60], [30.99, 60], [31, 70], [35.99, 70], [36, 80], [40.99, 80], [41, 90], [50, 90], [50.01, 100], [51, 100], [54.1, 100], [120, 100],
    ];
    expect(marks.map(([speed]) => [speed, scoreBand(cpct, speed)?.score])).toEqual(marks);
  });
  it('score bands follow each other without a gap, start at the pass mark, and the page names each of them', () => {
    for (const preset of EXAM_PRESETS.filter((candidate) => candidate.scoreBands)) {
      const bands = preset.scoreBands!, closed = bands.slice(0, -1);
      expect(closed[0].min).toBe(preset.passThreshold);
      closed.slice(1).forEach((band, index) => expect(band.min).toBe(closed[index].max! + 1));
      expect(bands.at(-1)!.above).toBe(closed.at(-1)!.max);
      const text = JSON.stringify(landing['/cpct-typing-test']);
      for (const band of closed) expect(text.split(`${band.min}–${band.max}`).length, `${band.min}`).toBe(5);
      expect(text.split(`${bands.at(-1)!.score}%`).length).toBe(5);
    }
  });
  it('numerals follow the preset', () => {
    expect(applyNumerals('वर्ष 2026 और ४५', 'devanagari')).toBe('वर्ष २०२६ और ४५');
    expect(applyNumerals('वर्ष २०२६ और 45', 'latin')).toBe('वर्ष 2026 और 45');
  });
});

describe('preset files are valid', () => {
  it.each(PRESET_FILES.map((json) => [json.id, json] as const))('%s has no problems', (_id, json) => {
    expect(presetProblems(json, INDIC_LAYOUTS.map((layout) => layout.id), RULE_SETS.map((rules) => rules.id))).toEqual([]);
  });

  it('reports a broken preset in plain words', () => {
    const problems = presetProblems({ ...PRESET_FILES[0], layouts: ['qwerty'], duration_minutes: 0 }, ['inscript-hindi'], ['ssc-2022']);
    expect(problems).toContain('Unknown layout: qwerty.');
    expect(problems.some((problem) => problem.startsWith('duration_minutes'))).toBe(true);
  });
});
