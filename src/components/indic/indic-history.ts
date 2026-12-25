/**
 * Local history for Indic tests. Kept under its own key: it never mixes with the English session
 * history contract. It leaves the device only with the optional Sparow account.
 */
export interface IndicHistoryEntry {
  at: number;
  language: string;
  layout: string;
  preset: string;
  netWpm: number;
  grossWpm: number;
  kdph: number;
  accuracy: number;
  mistakes: number;
  passed: boolean | null;
}

const KEY = 'sparowtype.indic-results.v1';
const LIMIT = 50;

export function readIndicHistory(): IndicHistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as IndicHistoryEntry[]).filter((entry) => typeof entry?.at === 'number') : [];
  } catch {
    return [];
  }
}

export function saveIndicResult(entry: IndicHistoryEntry): IndicHistoryEntry[] {
  const next = [entry, ...readIndicHistory()].slice(0, LIMIT);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the result still shows for this visit.
  }
  return next;
}
