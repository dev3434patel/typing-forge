import type { InputProvenance, NormalizedEdit, ScoringPolicy } from './types.ts';
import { alignTranscript, graphemes, normalizeTarget, targetGraphemes } from './transcript.ts';

/** One contiguous replacement that turns `before` into `after`. */
export interface GraphemeChange {
  start: number;
  end: number;
  text: string;
}
/** Smallest single edit between two grapheme arrays, or null when they are equal. */
export function graphemeChange(before: readonly string[], after: readonly string[]): GraphemeChange | null {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = before.length;
  let afterEnd = after.length;
  while (end > start && afterEnd > start && before[end - 1] === after[afterEnd - 1]) {
    end--;
    afterEnd--;
  }
  if (start === end && start === afterEnd) return null;
  return { start, end, text: after.slice(start, afterEnd).join('') };
}
/** Convert a text field's old and new values into the edit a SessionController accepts. */
export function editFromText(before: string, after: string, options: { policy?: ScoringPolicy; provenance?: InputProvenance; compositionId?: string } = {}): NormalizedEdit | null {
  const change = graphemeChange(graphemes(before), graphemes(normalizeTarget(after, options.policy)));
  if (!change) return null;
  const composed = options.compositionId !== undefined;
  return {
    ...change,
    type: composed ? 'composition' : !change.text ? 'delete' : change.end > change.start ? 'replace' : 'insert',
    provenance: options.provenance ?? (composed ? 'composition' : 'keyboard'),
    ...(composed ? { compositionId: options.compositionId } : {}),
  };
}
/**
 * Hold back a last character that is still being built. Without an input method editor,
 * "कि" arrives as "क" and then "कि"; scoring the first step would record a mistake
 * nobody made. The held part is a strict beginning of the expected character, so a
 * wrong key, or moving on without finishing the character, is still scored.
 */
export function splitPendingCluster(text: string, target: string, policy: ScoringPolicy = 'prose'): { committed: string; pending: string } {
  const units = graphemes(normalizeTarget(text, policy));
  const last = units.at(-1);
  if (last === undefined || policy === 'free' || last.charCodeAt(0) < 128) return { committed: text, pending: '' };
  const rest = units.slice(0, -1);
  const expectedUnits = targetGraphemes(normalizeTarget(target, policy));
  const slot = policy === 'code' ? rest.length : alignTranscript(expectedUnits, rest, policy).cursor;
  const expected = expectedUnits[slot];
  if (expected === undefined || expected === last || !expected.startsWith(last)) return { committed: text, pending: '' };
  return { committed: rest.join(''), pending: last };
}
