import { getLayout, layoutsFor } from '@/domain/indic/layouts';
import { loadBankPassage } from '@/domain/indic/passages/bank/lazy';
import { wordCount, type PassageStyle } from '@/domain/indic/passages/bank/model';
import { applyNumerals, customPreset, EXAM_PRESETS, getPreset, type ExamPreset } from '@/domain/indic/presets';
import type { IndicLayout } from '@/domain/indic/types';

/** Everything the three-step setup chooses. Stored in localStorage so a returning visitor is one click from a test. */
export interface HindiTestSetup {
  presetId: string;
  customMinutes: number;
  layoutId: string;
  style: PassageStyle | 'any';
  difficulty: 0 | 1 | 2 | 3;
  seed: number;
  /** Passage pasted by the visitor, or null for the passage bank. */
  ownText: string | null;
  /** Practice only: exam presets use the exam's own rule. */
  backspace: boolean;
}

export const HINDI_LAYOUTS: readonly IndicLayout[] = layoutsFor('hi');
export const HINDI_EXAM_PRESETS: readonly ExamPreset[] = EXAM_PRESETS.filter((preset) => preset.exam && preset.languages.includes('hi'));
export const PRACTICE_MINUTES = [2, 5, 10, 15] as const;

const STORAGE_KEY = 'sparowtype.hindi.setup.v1';

export const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export function defaultSetup(overrides: Partial<HindiTestSetup> = {}): HindiTestSetup {
  return { presetId: 'practice-10', customMinutes: 10, layoutId: 'remington-gail', style: 'any', difficulty: 0, seed: newSeed(), ownText: null, backspace: true, ...overrides };
}

export function loadSetup(): Partial<HindiTestSetup> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<HindiTestSetup>;
    const known: Partial<HindiTestSetup> = {};
    if (typeof parsed.presetId === 'string' && (parsed.presetId === 'custom' || EXAM_PRESETS.some((preset) => preset.id === parsed.presetId))) known.presetId = parsed.presetId;
    if (typeof parsed.layoutId === 'string' && HINDI_LAYOUTS.some((layout) => layout.id === parsed.layoutId)) known.layoutId = parsed.layoutId;
    if (typeof parsed.customMinutes === 'number' && parsed.customMinutes >= 1 && parsed.customMinutes <= 60) known.customMinutes = Math.round(parsed.customMinutes);
    if (parsed.style) known.style = parsed.style;
    if (parsed.difficulty !== undefined && [0, 1, 2, 3].includes(parsed.difficulty)) known.difficulty = parsed.difficulty;
    if (typeof parsed.backspace === 'boolean') known.backspace = parsed.backspace;
    return known;
  } catch {
    return {};
  }
}

export function saveSetup(setup: HindiTestSetup): void {
  try {
    const { ownText: _ownText, seed: _seed, ...rest } = setup;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
  } catch {
    // Private mode or storage full: the setup is simply not remembered.
  }
}

export function resolvePreset(setup: HindiTestSetup): ExamPreset {
  if (setup.presetId === 'custom') return customPreset({ durationMinutes: setup.customMinutes });
  try {
    return getPreset(setup.presetId);
  } catch {
    return getPreset('practice-10');
  }
}

/** Layouts the preset allows (all Hindi layouts for practice). */
export function layoutsForPreset(preset: ExamPreset): IndicLayout[] {
  const allowed = preset.layouts.filter((id) => HINDI_LAYOUTS.some((layout) => layout.id === id));
  return allowed.length ? allowed.map((id) => getLayout(id)) : [...HINDI_LAYOUTS];
}

export function resolveLayout(setup: HindiTestSetup, preset: ExamPreset): IndicLayout {
  const allowed = layoutsForPreset(preset);
  return allowed.find((layout) => layout.id === setup.layoutId) ?? allowed[0];
}

export interface ResolvedPassage {
  id: string;
  title: string;
  text: string;
  words: number;
}

/** The passage for a setup: the visitor's own text, or bank passages (one style loaded on demand). */
export async function loadPassage(setup: HindiTestSetup, preset: ExamPreset): Promise<ResolvedPassage> {
  if (setup.ownText && setup.ownText.trim()) {
    const text = applyNumerals(setup.ownText.replace(/\s+/gu, ' ').trim(), preset.numerals);
    return { id: 'own', title: 'Your passage', text, words: wordCount(text) };
  }
  const built = await loadBankPassage({ style: setup.style, difficulty: setup.difficulty, durationMinutes: preset.durationMinutes, seed: setup.seed });
  return { ...built, text: applyNumerals(built.text, preset.numerals) };
}

export function backspaceAllowed(setup: HindiTestSetup, preset: ExamPreset): boolean {
  return preset.exam ? preset.backspaceAllowed : setup.backspace;
}
