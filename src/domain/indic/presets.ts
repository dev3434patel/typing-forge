import type { IndicLanguageId } from './types';
import { getRuleSet, PRACTICE_RULES, type RuleSet, type ScoreResult } from './scoring';
import ssc from '../../../presets/ssc-chsl-hindi.json';
import deo from '../../../presets/ssc-deo.json';
import cpct from '../../../presets/cpct-hindi.json';
import rrb from '../../../presets/rrb-ntpc-hindi.json';
import upsssc from '../../../presets/upsssc-hindi.json';
import highCourt from '../../../presets/high-court-hindi.json';

/**
 * Exam presets. Values are defaults from published notices and recruitment guides; every preset
 * shows a "check your official notification" note because rules change between recruitments.
 */
export type PassMetric = 'netWpm' | 'grossWpm' | 'kdph' | 'none';
/** How the passage pane follows the typist: none (fixed), one line at a time, or smooth. */
export type ScrollMode = 'none' | 'auto-line' | 'smooth';
export type Numerals = 'latin' | 'devanagari';
export interface ScoreBand {
  min: number;
  max: number;
  /** Score (percent) awarded in this band, e.g. CPCT. */
  score: number;
}

export interface ExamPreset {
  id: string;
  name: string;
  nameHi?: string;
  /** Short line under the name. */
  summary: string;
  summaryHi?: string;
  scroll?: ScrollMode;
  numerals?: Numerals;
  lastVerified?: string;
  compensatoryMinutes?: number;
  scoreBands?: readonly ScoreBand[];
  /** A real exam pattern (false for practice and custom tests). */
  exam?: boolean;
  languages: readonly IndicLanguageId[];
  /** Layout ids allowed; the first is preselected. */
  layouts: readonly string[];
  durationMinutes: number;
  passMetric: PassMetric;
  passThreshold: number;
  /** Maximum error percentage allowed, when the exam publishes one. */
  maxErrorPercent?: number;
  backspaceAllowed: boolean;
  /** Highlight the current passage word (exam software often does not). */
  highlightCurrentWord: boolean;
  rules: RuleSet;
  source: string;
  sourceUrl?: string;
  /** Exam-specific note, e.g. compensatory time or reserved-category allowance. */
  note?: string;
}

/** JSON shape of presets/<id>.json. Presets are data: a new exam needs no engine change (docs/presets.md). */
export interface PresetJson {
  schema: 1;
  id: string;
  name: string;
  name_hi: string;
  summary: string;
  summary_hi: string;
  languages: IndicLanguageId[];
  layouts: string[];
  duration_minutes: number;
  pass_metric: PassMetric;
  pass_threshold: number;
  max_error_percent?: number;
  backspace_allowed: boolean;
  highlight_current_word: boolean;
  scroll: ScrollMode;
  rule_set: string;
  numerals: Numerals;
  compensatory_minutes?: number;
  compensatory_note?: string;
  error_allowance_note?: string;
  english_equivalent?: string;
  score_bands?: ScoreBand[];
  source: string;
  source_url: string;
  last_verified: string;
}

export function presetFromJson(json: PresetJson): ExamPreset {
  return {
    id: json.id,
    name: json.name,
    nameHi: json.name_hi,
    summary: json.summary,
    summaryHi: json.summary_hi,
    languages: json.languages,
    layouts: json.layouts,
    durationMinutes: json.duration_minutes,
    passMetric: json.pass_metric,
    passThreshold: json.pass_threshold,
    maxErrorPercent: json.max_error_percent,
    backspaceAllowed: json.backspace_allowed,
    highlightCurrentWord: json.highlight_current_word,
    scroll: json.scroll,
    numerals: json.numerals,
    rules: getRuleSet(json.rule_set),
    source: json.source,
    sourceUrl: json.source_url || undefined,
    lastVerified: json.last_verified,
    compensatoryMinutes: json.compensatory_minutes,
    note: [json.error_allowance_note, json.compensatory_note, json.english_equivalent].filter(Boolean).join(' ') || undefined,
    scoreBands: json.score_bands,
    exam: true,
  };
}

export const PRESET_FILES: readonly PresetJson[] = [ssc, deo, cpct, rrb, upsssc, highCourt] as PresetJson[];

export const EXAM_PRESETS: readonly ExamPreset[] = [
  ...PRESET_FILES.map(presetFromJson),
  ...([2, 5, 10, 15] as const).map((minutes): ExamPreset => ({
    id: `practice-${minutes}`,
    name: `${minutes}-minute practice`,
    summary: 'Speed and accuracy with every mistake explained',
    nameHi: `${minutes} मिनट अभ्यास`,
    summaryHi: 'हर गलती की व्याख्या के साथ गति और शुद्धता',
    languages: ['hi', 'gu', 'mr', 'pa', 'bn', 'or', 'ta', 'te', 'kn', 'ml'],
    layouts: [],
    durationMinutes: minutes,
    passMetric: 'none',
    passThreshold: 0,
    backspaceAllowed: true,
    highlightCurrentWord: true,
    rules: PRACTICE_RULES,
    source: 'SparowType practice settings.',
  })),
];

/** A user-defined test: any combination of the preset fields. */
export function customPreset(fields: Partial<ExamPreset> & Pick<ExamPreset, 'durationMinutes'>): ExamPreset {
  return {
    ...getPreset('practice-10'),
    id: 'custom',
    name: 'Custom test',
    nameHi: 'कस्टम टेस्ट',
    summary: 'Your own duration, pass mark and rules',
    summaryHi: 'आपकी अपनी अवधि, पास अंक और नियम',
    source: 'Set by you.',
    ...fields,
  };
}

/** CPCT-style score band for a net speed, or null when the preset has none or the speed is below it. */
export function scoreBand(preset: ExamPreset, netWpm: number): ScoreBand | null {
  const speed = Math.floor(netWpm);
  return preset.scoreBands?.find((band) => speed >= band.min && speed <= band.max) ?? (preset.scoreBands && speed > preset.scoreBands[preset.scoreBands.length - 1].max ? preset.scoreBands[preset.scoreBands.length - 1] : null);
}

/** Converts Latin digits to Devanagari digits or back, so a passage matches the preset's numerals. */
export function applyNumerals(text: string, numerals: Numerals | undefined): string {
  if (numerals === 'devanagari') return text.replace(/[0-9]/gu, (digit) => String.fromCodePoint(0x0966 + Number(digit)));
  if (numerals === 'latin') return text.replace(/[\u0966-\u096F]/gu, (digit) => String((digit.codePointAt(0) ?? 0x0966) - 0x0966));
  return text;
}

export function getPreset(id: string): ExamPreset {
  const preset = EXAM_PRESETS.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Unknown exam preset: ${id}`);
  return preset;
}

export function presetsFor(language: IndicLanguageId): ExamPreset[] {
  return EXAM_PRESETS.filter((preset) => preset.languages.includes(language));
}

export interface PassVerdict {
  /** null when the preset has no pass rule (practice). */
  passed: boolean | null;
  measured: number;
  threshold: number;
  reason: string;
}

export function judge(preset: ExamPreset, score: ScoreResult): PassVerdict {
  if (preset.passMetric === 'none') return { passed: null, measured: score.netWpm, threshold: 0, reason: 'Practice: no pass mark.' };
  const measured = score[preset.passMetric];
  const label = preset.passMetric === 'kdph' ? 'key depressions an hour' : preset.passMetric === 'netWpm' ? 'net WPM' : 'gross WPM';
  if (measured < preset.passThreshold) {
    return { passed: false, measured, threshold: preset.passThreshold, reason: `${measured} ${label}; you need ${preset.passThreshold}.` };
  }
  if (preset.maxErrorPercent !== undefined && score.errorPercent > preset.maxErrorPercent) {
    return { passed: false, measured, threshold: preset.passThreshold, reason: `Speed is enough, but errors are ${score.errorPercent}% (limit ${preset.maxErrorPercent}%).` };
  }
  return { passed: true, measured, threshold: preset.passThreshold, reason: `${measured} ${label}; the pass mark is ${preset.passThreshold}.` };
}
