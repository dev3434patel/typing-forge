import { describe, expect, it } from 'vitest';
import { getLayout } from '@/domain/indic/layouts';
import { committedText, parseSpec, replay } from '@/domain/indic/engine';
import { planKeystrokes } from '@/domain/indic/inverse';
import { EXAM_PRESETS } from '@/domain/indic/presets';
import { accuracyMetricLabel } from '@/services/history-model';
import { formatSpeed } from './i18n';
import { countMistakes, verdictReason } from './labels';
import { localDate } from '@/lib/local-date';

describe('words on the result page', () => {
  it('never rounds a speed up to the one that is needed, for any exam in both languages', () => {
    expect([24.6, 24.94, 24.96, 24.99, 25, 25.04, 29.99, 0].map(formatSpeed)).toEqual(['24.6', '24.9', '24.9', '24.9', '25.0', '25.0', '29.9', '0.0']);
    for (const preset of EXAM_PRESETS.filter((one) => ['netWpm', 'grossWpm', 'rrb'].includes(one.passMetric))) {
      for (const locale of ['en', 'hi'] as const) {
        const said = verdictReason(preset, preset.passThreshold - 0.04, 3, false, locale);
        expect(said, `${preset.id} ${locale}`).toContain(`${preset.passThreshold - 1}.9`);
      }
    }
    const rrb = EXAM_PRESETS.find((one) => one.id === 'rrb-ntpc-hindi')!;
    expect(verdictReason(rrb, 24.6, 3.9, false, 'en')).toBe('You reached 24.6 WPM by the railway rule; the exam needs 25 WPM.');
    expect(verdictReason(EXAM_PRESETS.find((one) => one.id === 'cpct-hindi')!, 19.6, 3.9, false, 'en')).toBe('You reached 19.6 net WPM; the exam needs 20 net WPM.');
  });
  it('counts one mistake as one', () => {
    expect([countMistakes(1, 'full', 'en'), countMistakes(0, 'half', 'en'), countMistakes(2, 'half', 'en')]).toEqual(['1 full mistake', '0 half mistakes', '2 half mistakes']);
    expect([countMistakes(1, 'full', 'hi'), countMistakes(2, 'half', 'hi')]).toEqual(['1 पूर्ण गलती', '2 आधी गलतियाँ']);
  });
  it('an average of perfect tests is 100.0', () => {
    expect(accuracyMetricLabel(99.99999999999999)).toBe('100.0');
    expect(accuracyMetricLabel(99.96)).toBe('99.9');
  });
  it('names a file after the day of the own clock', () => {
    expect(localDate(new Date(2026, 11, 30, 2, 23))).toBe('2026-12-30');
  });
});

describe('key help on typewriter layouts', () => {
  const gail = getLayout('remington-gail');
  it('types क्ष with the keys of the chart, not with AltGr', () => {
    expect(planKeystrokes(gail, 'क्ष').keys).toEqual(['Shift+BracketLeft', 'KeyK']);
    for (const id of ['remington-gail', 'remington-cbi']) {
      const layout = getLayout(id);
      for (const word of ['परीक्षा', 'शिक्षक', 'क्षमा', 'प्रदेश', 'ग्राम', 'राष्ट्र', 'अन्न', 'विद्या', 'ब्रह्म', 'चिह्न', 'पद्म', 'खाना', 'भारत', 'घर', 'धन', 'उत्तर', 'फल']) {
        const { keys, untypeable } = planKeystrokes(layout, word);
        expect(untypeable, word).toEqual([]);
        expect(keys.join(' '), `${id} ${word}`).not.toContain('AltGr');
        expect(committedText(replay(layout, keys.map(parseSpec)))).toBe(word);
      }
    }
  });
});
