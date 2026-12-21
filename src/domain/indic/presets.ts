import type { IndicLanguageId } from './types';
import { PRACTICE_RULES, SSC_RULES, type RuleSet, type ScoreResult } from './scoring';

/**
 * Exam presets. Values are defaults from published notices and recruitment guides; every preset
 * shows a "check your official notification" note because rules change between recruitments.
 */
export type PassMetric = 'netWpm' | 'grossWpm' | 'kdph' | 'none';

export interface ExamPreset {
  id: string;
  name: string;
  /** Short line under the name. */
  summary: string;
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

const HINDI_LAYOUTS = ['remington-gail', 'inscript-hindi', 'krutidev'] as const;

export const EXAM_PRESETS: readonly ExamPreset[] = [
  {
    id: 'ssc-chsl-hindi',
    name: 'SSC CHSL (LDC/JSA) Hindi',
    summary: '30 WPM (about 9,000 key depressions an hour) in 10 minutes',
    languages: ['hi'],
    layouts: ['inscript-hindi', 'remington-gail'],
    durationMinutes: 10,
    passMetric: 'kdph',
    passThreshold: 9000,
    maxErrorPercent: 7,
    backspaceAllowed: true,
    highlightCurrentWord: false,
    rules: SSC_RULES,
    source:
      'SSC CHSL notice: Hindi typing 30 w.p.m. ≈ 9,000 key depressions per hour, 10 minutes. Error cut-off from SSC skill-test result notes: 7% (UR), 10% (other categories).',
    sourceUrl: 'https://ssc.gov.in',
    note: 'Error limit shown is the unreserved one (7%); other categories have had 10%. Candidates eligible for a scribe get 5 extra minutes.',
  },
  {
    id: 'ssc-deo',
    name: 'SSC DEO / DEST',
    summary: '8,000 key depressions an hour in 15 minutes',
    languages: ['hi'],
    layouts: ['inscript-hindi', 'remington-gail'],
    durationMinutes: 15,
    passMetric: 'kdph',
    passThreshold: 8000,
    maxErrorPercent: 5,
    backspaceAllowed: true,
    highlightCurrentWord: false,
    rules: SSC_RULES,
    source:
      'SSC data entry speed test: 8,000 key depressions per hour (some ministries ask 15,000). Error cut-off from SSC skill-test result notes: 5% (UR), 7% (other categories).',
    sourceUrl: 'https://ssc.gov.in',
    note: 'Error limit shown is the unreserved one (5%); other categories have had 7%.',
  },
  {
    id: 'cpct-hindi',
    name: 'CPCT Hindi (Madhya Pradesh)',
    summary: 'Qualify at 20 net WPM in 15 minutes',
    languages: ['hi'],
    layouts: ['remington-gail', 'inscript-hindi'],
    durationMinutes: 15,
    passMetric: 'netWpm',
    passThreshold: 20,
    backspaceAllowed: true,
    highlightCurrentWord: true,
    rules: SSC_RULES,
    source: 'CPCT: Hindi typing test 15 minutes, Remington or InScript; 20–25 NWPM scores 50%.',
    sourceUrl: 'https://www.cpct.mp.gov.in',
    note: 'CPCT score bands: 20–25 NWPM 50%, 26–30 60%, 31–35 70%, 36–40 80%, 41–50 90%.',
  },
  {
    id: 'rrb-ntpc-hindi',
    name: 'RRB NTPC Hindi typing',
    summary: '25 WPM in 10 minutes, backspace off',
    languages: ['hi'],
    layouts: ['remington-gail', 'krutidev', 'inscript-hindi'],
    durationMinutes: 10,
    passMetric: 'netWpm',
    passThreshold: 25,
    backspaceAllowed: false,
    highlightCurrentWord: false,
    rules: SSC_RULES,
    source: 'RRB NTPC typing skill test: Hindi 25 WPM, 10 minutes; backspace disabled in recent notices.',
  },
  {
    id: 'upsssc-hindi',
    name: 'UPSSSC Junior Assistant Hindi',
    summary: '25 WPM, Kruti Dev (Remington)',
    languages: ['hi'],
    layouts: ['krutidev', 'remington-gail'],
    durationMinutes: 10,
    passMetric: 'netWpm',
    passThreshold: 25,
    backspaceAllowed: false,
    highlightCurrentWord: false,
    rules: SSC_RULES,
    source: 'UPSSSC Junior Assistant: Hindi typing 25 WPM on Kruti Dev (Remington). Duration and backspace rule vary by notice.',
    sourceUrl: 'https://upsssc.gov.in',
  },
  {
    id: 'high-court-hindi',
    name: 'High Court clerk Hindi',
    summary: '30 WPM in 10 minutes (varies by court)',
    languages: ['hi'],
    layouts: [...HINDI_LAYOUTS],
    durationMinutes: 10,
    passMetric: 'netWpm',
    passThreshold: 30,
    backspaceAllowed: true,
    highlightCurrentWord: false,
    rules: SSC_RULES,
    source: 'Most state High Courts ask 25–30 WPM in Hindi over 10–15 minutes.',
  },
  ...([2, 5, 10, 15] as const).map((minutes): ExamPreset => ({
    id: `practice-${minutes}`,
    name: `${minutes}-minute practice`,
    summary: 'Speed and accuracy with every mistake explained',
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
