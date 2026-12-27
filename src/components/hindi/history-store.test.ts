import { afterEach, expect, it, vi } from 'vitest';
import type { HindiResultRecord } from './history-store';

const record = (id: string, at: number): HindiResultRecord => ({ id, at, presetId: 'practice-10', layoutId: 'inscript', passageId: 'p', durationSeconds: 600, netWpm: 30, grossWpm: 32, accuracy: 95, errorPercent: 5, kdph: 9000, fullMistakes: 3, halfMistakes: 1, typedWords: 300, passed: null });

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('answers when a full device aborts the write, shows the result, and stores it with the next one', async () => {
  const data = new Map<string, HindiResultRecord>(); let full = true;
  vi.stubGlobal('indexedDB', { open: () => {
    const request: Record<string, unknown> & { onsuccess?: () => void } = { result: { close() {}, transaction: () => {
      const writes: HindiResultRecord[] = [];
      const tx: Record<string, unknown> & { oncomplete?: () => void; onabort?: () => void } = {};
      tx.objectStore = () => ({
        put: (row: HindiResultRecord) => writes.push(row),
        getAll: () => { const read: Record<string, unknown> & { onsuccess?: () => void } = { result: [...data.values()] }; queueMicrotask(() => read.onsuccess?.()); return read; },
      });
      // The browser reports a full device with an abort only.
      setTimeout(() => { if (full && writes.length) tx.onabort?.(); else { writes.forEach(row => data.set(row.id, row)); tx.oncomplete?.(); } });
      return tx;
    } } };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  } });
  const { addResult, listResults } = await import('./history-store');
  await addResult(record('one', 1));
  expect(data.size).toBe(0);
  expect((await listResults()).map(row => row.id)).toEqual(['one']);
  full = false;
  await addResult(record('two', 2));
  expect([...data.keys()]).toEqual(['one', 'two']);
  expect((await listResults()).map(row => row.id)).toEqual(['two', 'one']);
}, 2000);
