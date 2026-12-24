import { describe, expect, it } from 'vitest';
import { PRACTICE_RULES, SSC_RULES, alignWords, scoreTyping, tokenize } from '../scoring';
import { EXAM_PRESETS, getPreset, judge } from '../presets';

const kinds = (passage: string, typed: string, rules = SSC_RULES) =>
  alignWords(tokenize(passage), tokenize(typed), rules).diffs.filter((diff) => diff.kind !== 'match').map((diff) => [diff.kind, diff.weight]);

describe('SSC mistake categories', () => {
  const passage = 'सरकार ने नई योजना शुरू की है।';

  it('a perfect copy has no mistakes', () => {
    expect(kinds(passage, passage)).toEqual([]);
  });

  it('omission of a word is a full mistake', () => {
    expect(kinds(passage, 'सरकार नई योजना शुरू की है।')).toEqual([['omission', 1]]);
  });

  it('substitution of a wrong word is a full mistake', () => {
    expect(kinds(passage, 'सरकार ने नयी योजना शुरू की है।')).toEqual([['substitution', 1]]);
  });

  it('addition of a word is a full mistake', () => {
    expect(kinds(passage, 'सरकार ने एक नई योजना शुरू की है।')).toEqual([['addition', 1]]);
  });

  it('repeating a word is a full mistake', () => {
    expect(kinds(passage, 'सरकार ने ने नई योजना शुरू की है।')).toEqual([['repetition', 1]]);
  });

  it('a missing space between two words is a half mistake', () => {
    expect(kinds(passage, 'सरकार ने नईयोजना शुरू की है।')).toEqual([['spacing', 0.5]]);
  });

  it('an extra space inside a word is a half mistake', () => {
    expect(kinds(passage, 'सरकार ने नई योज ना शुरू की है।')).toEqual([['spacing', 0.5]]);
  });

  it('a punctuation-only difference is a half mistake', () => {
    expect(kinds(passage, 'सरकार ने नई योजना शुरू की है')).toEqual([['punctuation', 0.5]]);
  });

  it('a half-typed last word is an incomplete-word mistake under SSC rules', () => {
    expect(kinds(passage, 'सरकार ने नई योज')).toEqual([['incomplete', 1]]);
  });

  it('practice rules ignore a last word cut off by the timer', () => {
    expect(kinds(passage, 'सरकार ने नई योज', PRACTICE_RULES)).toEqual([]);
  });

  it('does not count the untyped rest of the passage', () => {
    const result = alignWords(tokenize(passage), tokenize('सरकार ने नई'));
    expect(result.attempted).toBe(3);
    expect(result.diffs.every((diff) => diff.kind === 'match')).toBe(true);
  });

  it('never charges more than one full mistake for one passage word', () => {
    const result = alignWords(tokenize('एक दो तीन'), tokenize('एक xyz तीन'));
    const weights = result.diffs.map((diff) => diff.weight);
    expect(Math.max(...weights)).toBe(1);
    expect(weights.reduce((sum: number, weight) => sum + weight, 0)).toBe(1);
  });

  it('normalises Unicode before comparing (decomposed nukta equals precomposed)', () => {
    expect(kinds('पढ़ाई', 'प\u095Dाई'.normalize('NFD'))).toEqual([]);
  });
});

describe('metrics', () => {
  it('30 correct words a minute for 10 minutes is 30 WPM and 9,000 KDPH', () => {
    // Four characters and a space per word: 1,500 characters in 10 minutes is 9,000 an hour.
    const passage = Array.from({ length: 300 }, () => 'कमलप').join(' ') + ' ';
    const score = scoreTyping({ passage, typed: passage, elapsedMs: 10 * 60_000, keyDepressions: 1500 });
    expect(score.grossWpm).toBe(30);
    expect(score.netWpm).toBe(30);
    expect(score.kdph).toBe(Math.round(((1500 - 1) / 10) * 60));
    expect(score.keyPressesPerHour).toBe(9000);
    expect(score.keystrokeWpm).toBe(30);
    expect(score.accuracy).toBe(100);
    expect(score.errorPercent).toBe(0);
  });

  it('net speed subtracts full and half mistakes', () => {
    const score = scoreTyping({
      passage: 'एक दो तीन चार पांच छह सात आठ नौ दस',
      typed: 'एक दो तीन चार पांच छह सातआठ नौ',
      elapsedMs: 60_000,
      keyDepressions: 50,
    });
    // One spacing half mistake; "दस" is the untyped tail.
    expect(score.halfMistakes).toBe(1);
    expect(score.fullMistakes).toBe(0);
    expect(score.mistakes).toBe(0.5);
    expect(score.typedWords).toBe(8);
    expect(score.netWpm).toBe(7.5);
    expect(score.errorPercent).toBe(5.56);
  });
});

describe('exam presets', () => {
  const base = scoreTyping({ passage: 'क ख', typed: 'क ख', elapsedMs: 60_000, keyDepressions: 4 });

  it('SSC CHSL passes at exactly 9,000 KDPH and fails below', () => {
    const preset = getPreset('ssc-chsl-hindi');
    expect(judge(preset, { ...base, kdph: 9000 }).passed).toBe(true);
    expect(judge(preset, { ...base, kdph: 8999 }).passed).toBe(false);
  });

  it('CPCT passes at 20 net WPM', () => {
    const preset = getPreset('cpct-hindi');
    expect(judge(preset, { ...base, netWpm: 20 }).passed).toBe(true);
    expect(judge(preset, { ...base, netWpm: 19.99 }).passed).toBe(false);
  });

  it('practice has no pass mark', () => {
    expect(judge(getPreset('practice-10'), base).passed).toBeNull();
  });

  it('every preset names a source and a duration', () => {
    for (const preset of EXAM_PRESETS) {
      expect(preset.source.length).toBeGreaterThan(10);
      expect(preset.durationMinutes).toBeGreaterThan(0);
    }
  });

  it('RRB NTPC disables backspace', () => {
    expect(getPreset('rrb-ntpc-hindi').backspaceAllowed).toBe(false);
  });
});

describe('review fixes', () => {
  it('a finished wrong last word is still scored under practice rules', () => {
    const score = scoreTyping({ passage: 'राम घर जाता है', typed: 'राम घर ज ', elapsedMs: 60_000, keyDepressions: 12, rules: PRACTICE_RULES });
    expect(score.diffs.map((diff) => diff.kind)).toEqual(['match', 'match', 'substitution']);
    expect(score.typedWords).toBe(3);
  });

  it('a last word cut off by the timer is not counted under practice rules', () => {
    const score = scoreTyping({ passage: 'राम घर जाता है', typed: 'राम घर ज', elapsedMs: 60_000, keyDepressions: 11, rules: PRACTICE_RULES });
    expect(score.diffs.map((diff) => diff.kind)).toEqual(['match', 'match']);
    expect(score.typedWords).toBe(2);
  });

  it('holding one key for the whole SSC test cannot pass on key depressions alone', () => {
    const preset = getPreset('ssc-chsl-hindi');
    const score = scoreTyping({ passage: 'सरकार ने नई योजना शुरू की है।', typed: 'क'.repeat(20_000), elapsedMs: 600_000, keyDepressions: 20_000, rules: preset.rules });
    expect(score.kdph).toBeGreaterThan(preset.passThreshold);
    expect(judge(preset, score).passed).toBe(false);
  });

  it('typing and deleting cannot pass a key-depression preset', () => {
    const preset = getPreset('ssc-chsl-hindi');
    const score = scoreTyping({ passage: 'सरकार ने नई योजना शुरू की है।', typed: '', elapsedMs: 600_000, keyDepressions: 3_000, rules: preset.rules });
    expect(score.keyPressesPerHour).toBe(18_000);
    expect(score.kdph).toBe(0);
    expect(judge(preset, score).passed).toBe(false);
  });

  it('key depressions are counted from the typed text, spaces included', () => {
    const score = scoreTyping({ passage: 'राम घर', typed: 'राम  घर ', elapsedMs: 60_000, keyDepressions: 40, rules: SSC_RULES });
    expect(score.kdph).toBe([...'राम घर'].length * 60);
  });

  it('every key-depression preset has an error limit', () => {
    for (const preset of EXAM_PRESETS.filter((candidate) => candidate.passMetric === 'kdph')) {
      expect(preset.maxErrorPercent, preset.id).toBeGreaterThan(0);
    }
  });

  it('skipping a long stretch of the passage still aligns the words after it', () => {
    // 70 skipped words, then 100 copied ones: only a window wider than 60 words lets them all match.
    const passage = Array.from({ length: 250 }, (_, index) => `w${index}`).join(' ');
    const typed = ['w0', 'w1', ...Array.from({ length: 100 }, (_, index) => `w${index + 72}`)].join(' ');
    const { diffs } = alignWords(tokenize(passage), tokenize(typed), SSC_RULES);
    expect(diffs.filter((diff) => diff.kind === 'match')).toHaveLength(102);
    expect(diffs.filter((diff) => diff.kind === 'omission')).toHaveLength(70);
  });
});
