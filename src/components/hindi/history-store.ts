/**
 * Hindi test history, kept in this browser's IndexedDB. With the optional Sparow account it goes there as well.
 * Only result summaries are stored: never keystrokes or typed text.
 */
export interface HindiResultRecord {
  id: string;
  at: number;
  presetId: string;
  layoutId: string;
  passageId: string;
  durationSeconds: number;
  netWpm: number;
  grossWpm: number;
  accuracy: number;
  errorPercent: number;
  kdph: number;
  fullMistakes: number;
  halfMistakes: number;
  typedWords: number;
  passed: boolean | null;
}

const DB = 'sparowtype-hindi';
const STORE = 'results';
const MAX_RECORDS = 1000;
let memory: HindiResultRecord[] = [];

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('at', 'at');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Results the browser refused to store, shown for this visit. */
const unwritten = new Map<string, HindiResultRecord>();

export async function addResult(record: HindiResultRecord): Promise<void> {
  memory = [record, ...memory].slice(0, MAX_RECORDS);
  unwritten.set(record.id, record);
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const late = [...unwritten.values()];
      const tx = db.transaction(STORE, 'readwrite');
      for (const row of late) tx.objectStore(STORE).put(row);
      tx.oncomplete = () => {
        for (const row of late) unwritten.delete(row.id);
        resolve();
      };
      // A full device ends in an abort, not in an error. The result page waits for this answer.
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

export async function listResults(): Promise<HindiResultRecord[]> {
  const db = await open();
  if (!db) return memory;
  const all = await new Promise<HindiResultRecord[]>((resolve) => {
    const request = db.transaction(STORE).objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as HindiResultRecord[]);
    request.onerror = () => resolve([]);
  });
  db.close();
  for (const row of unwritten.values()) if (!all.some((stored) => stored.id === row.id)) all.push(row);
  return all.sort((a, b) => b.at - a.at);
}

/** These and no others, in one step: when it fails, the old ones are still there. Says whether the browser stored it. */
export async function replaceResults(records: readonly HindiResultRecord[]): Promise<boolean> {
  memory = records.slice(0, MAX_RECORDS);
  unwritten.clear();
  const db = await open();
  if (!db) return false;
  const done = await new Promise<boolean>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.clear();
    for (const record of records) store.put(record);
    tx.oncomplete = () => resolve(true);
    tx.onabort = () => resolve(false);
  });
  db.close();
  return done;
}

/** The speed of a few seconds says nothing, so a shorter test never becomes a personal best. */
export const canBeBest = (record: Pick<HindiResultRecord, 'typedWords' | 'durationSeconds'>) => record.typedWords >= 10 && record.durationSeconds >= 30;

/** Best net speed per preset and layout. */
export function personalBests(records: readonly HindiResultRecord[]): Map<string, HindiResultRecord> {
  const best = new Map<string, HindiResultRecord>();
  for (const record of records) {
    if (!canBeBest(record)) continue;
    const key = `${record.presetId}|${record.layoutId}`;
    const known = best.get(key);
    if (!known || record.netWpm > known.netWpm) best.set(key, record);
  }
  return best;
}

/** Consecutive local days, ending today or yesterday, with at least one test. */
export function streakDays(records: readonly HindiResultRecord[], now = Date.now()): number {
  const day = (ms: number) => {
    const date = new Date(ms);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  };
  const days = new Set(records.map((record) => day(record.at)));
  let current = day(now);
  if (!days.has(current)) current -= 1;
  let streak = 0;
  while (days.has(current)) {
    streak += 1;
    current -= 1;
  }
  return streak;
}

export function newRecordId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
