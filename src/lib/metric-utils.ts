/** Small display-safety helpers shared by stats views and race bots. */

/** Returns 0 for NaN/Infinity (and for negatives unless allowed), else the value. */
export function sanitizeMetric(value: number, allowNegative = false): number {
  if (!Number.isFinite(value)) return 0;
  if (!allowNegative && value < 0) return 0;
  return value;
}

/** Race progress: correct characters over text length, as a 0–100 percentage to one decimal. */
export function calculateProgress(correctChars: number, expectedTextLength: number): number {
  if (expectedTextLength <= 0) return 0;
  const progress = (correctChars / expectedTextLength) * 100;
  return Math.min(100, Math.max(0, Math.round(progress * 10) / 10));
}
