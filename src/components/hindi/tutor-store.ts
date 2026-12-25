import type { ReviewCard } from '@/domain/indic/tutor';

/** Tutor progress for this browser, and for the optional Sparow account: best lesson accuracy, missed keys and the review deck. */
export interface TutorProgress {
  lessons: Record<string, Record<string, number>>;
  keyErrors: Record<string, Record<string, number>>;
  review: ReviewCard[];
}

const KEY = 'sparowtype.hindi.tutor.v1';

export function loadProgress(): TutorProgress {
  const empty: TutorProgress = { lessons: {}, keyErrors: {}, review: [] };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<TutorProgress> | null;
    if (!parsed) return empty;
    return { lessons: parsed.lessons ?? {}, keyErrors: parsed.keyErrors ?? {}, review: Array.isArray(parsed.review) ? parsed.review.slice(0, 500) : [] };
  } catch {
    return empty;
  }
}

export function saveProgress(progress: TutorProgress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Not remembered in private mode.
  }
}
