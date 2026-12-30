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
/** `rrb` is the railway rule and decides pass or fail only: see railwaySpeed. */
export type PassMetric = 'netWpm' | 'grossWpm' | 'kdph' | 'rrb' | 'none';
/** How the passage pane follows the typist: none (fixed), one line at a time, or smooth. */
export type ScrollMode = 'none' | 'auto-line' | 'smooth';
export type Numerals = 'latin' | 'devanagari';
export interface ScoreBand {
  /** Whole words per minute, both ends included. */
  min?: number;
  max?: number;
  /** The open band on top: every speed over this one. */
  above?: number;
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
    source: 'SparowTyping practice settings.',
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
  const bands = preset.scoreBands ?? [], speed = Math.floor(netWpm);
  return bands.find(({ above }) => above !== undefined && netWpm > above)
    ?? bands.find(({ min, max }) => min !== undefined && max !== undefined && speed >= min && speed <= max) ?? null;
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

/**
 * Railway notice (RRB NTPC): mistakes up to 5% of the words typed are ignored, each one beyond takes off 10 words.
 * Only the verdict uses it; the saved speed and accuracy stay as they are.
 */
export function railwaySpeed({ typedWords, mistakes, minutes }: Pick<ScoreResult, 'typedWords' | 'mistakes' | 'minutes'>): number {
  if (!(minutes > 0)) return 0;
  return Math.max(0, Math.round(((typedWords - Math.max(0, mistakes - typedWords * 0.05) * 10) / minutes) * 100) / 100);
}

const METRIC_LABEL: Record<Exclude<PassMetric, 'none'>, string> = { kdph: 'key depressions an hour', netWpm: 'net WPM', grossWpm: 'gross WPM', rrb: 'WPM by the railway rule' };

export function judge(preset: ExamPreset, score: ScoreResult): PassVerdict {
  if (preset.passMetric === 'none') return { passed: null, measured: score.netWpm, threshold: 0, reason: 'Practice: no pass mark.' };
  const measured = preset.passMetric === 'rrb' ? railwaySpeed(score) : score[preset.passMetric];
  const label = METRIC_LABEL[preset.passMetric];
  if (measured < preset.passThreshold) {
    return { passed: false, measured, threshold: preset.passThreshold, reason: `${measured} ${label}; you need ${preset.passThreshold}.` };
  }
  if (preset.maxErrorPercent !== undefined && score.errorPercent > preset.maxErrorPercent) {
    return { passed: false, measured, threshold: preset.passThreshold, reason: `Speed is enough, but errors are ${score.errorPercent}% (limit ${preset.maxErrorPercent}%).` };
  }
  return { passed: true, measured, threshold: preset.passThreshold, reason: `${measured} ${label}; the pass mark is ${preset.passThreshold}.` };
}

/** Problems with a preset file, in plain words (empty when it is valid). Used by tests and the admin editor. */
export function presetProblems(json: Partial<PresetJson>, knownLayouts: readonly string[], knownRuleSets: readonly string[]): string[] {
  const problems: string[] = [];
  if (json.schema !== 1) problems.push('schema must be 1.');
  if (!json.id || !/^[a-z0-9-]{1,48}$/u.test(json.id)) problems.push('id must be 1–48 lowercase letters, digits or hyphens.');
  if (!json.name?.trim()) problems.push('name is required.');
  if (!json.name_hi?.trim()) problems.push('name_hi (Hindi name) is required.');
  if (!json.summary?.trim() || !json.summary_hi?.trim()) problems.push('summary and summary_hi are required.');
  if (!json.layouts?.length) problems.push('layouts must list at least one layout.');
  for (const layout of json.layouts ?? []) if (!knownLayouts.includes(layout)) problems.push(`Unknown layout: ${layout}.`);
  if (!Number.isInteger(json.duration_minutes) || (json.duration_minutes ?? 0) < 1 || (json.duration_minutes ?? 0) > 60) problems.push('duration_minutes must be a whole number from 1 to 60.');
  if (!['netWpm', 'grossWpm', 'kdph', 'rrb', 'none'].includes(json.pass_metric ?? '')) problems.push('pass_metric must be netWpm, grossWpm, kdph, rrb or none.');
  if (typeof json.pass_threshold !== 'number' || json.pass_threshold < 0) problems.push('pass_threshold must be a number of 0 or more.');
  if (json.max_error_percent !== undefined && (json.max_error_percent < 0 || json.max_error_percent > 100)) problems.push('max_error_percent must be from 0 to 100.');
  if (!knownRuleSets.includes(json.rule_set ?? '')) problems.push(`rule_set must be one of ${knownRuleSets.join(', ')}.`);
  if (!['none', 'auto-line', 'smooth'].includes(json.scroll ?? '')) problems.push('scroll must be none, auto-line or smooth.');
  if (!['latin', 'devanagari'].includes(json.numerals ?? '')) problems.push('numerals must be latin or devanagari.');
  if (!json.source?.trim()) problems.push('source is required: say where the rule comes from.');
  if (json.last_verified && !/^\d{4}-\d{2}-\d{2}$/u.test(json.last_verified)) problems.push('last_verified must be a date like 2026-12-22.');
  return problems;
}
