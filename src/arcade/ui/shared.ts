import { getWeakLetters } from '@/lib/keybr-engine';

export function prefersReducedMotion(preference: boolean): boolean {
  if (preference) return true;
  try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false; } catch { return false; }
}

/** Weak letters from the learning model; empty when there is no evidence yet. */
export function focusLetters(owner: string): string[] {
  try { return getWeakLetters(5, { owner }).filter(letter => /^[a-z]$/.test(letter)); } catch { return []; }
}

export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');
