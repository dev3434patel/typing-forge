import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionRepository, type SessionRecord } from '../session-repository';

const record = (id: string): SessionRecord => ({
  schemaVersion: 3, ownerId: 'guest', clientSessionId: id, payloadVersion: 'forge-v3', payloadHash: id,
  summary: { id, wpm: 40, rawWpm: 42, accuracy: 96, consistency: 70, mode: 'time', duration: 30, correctChars: 100, incorrectChars: 2, totalChars: 102, errors: 4, date: '2026-12-26T00:00:00Z', wpmHistory: [40] },
  privateContent: false, cloudConsent: false, provenance: 'observed', state: 'local-only', attempts: 0, nextAttemptAt: 0, createdAt: 100, evidenceExpiresAt: 10_000,
});

type Row = Record<string, unknown> & { key: string };
/** A small stand-in for IndexedDB whose connections and writes can fail on demand. */
function browserStorage() {
  const state = { data: new Map<string, Row>(), full: false, offline: false, opened: 0, connections: [] as { closed: boolean; onclose?: () => void }[] };
  const connect = () => {
    const db = {
      closed: false, onclose: undefined as (() => void) | undefined,
      close() { db.closed = true; },
      transaction(_store: string, mode: string) {
        if (db.closed) throw new DOMException('The database connection is closing.', 'InvalidStateError');
        const writes: Row[] = [];
        const tx: Record<string, unknown> & { error: DOMException | null; oncomplete?: () => void; onabort?: () => void } = { error: null };
        tx.objectStore = () => ({
          getAll() {
            const request: { result?: Row[]; onsuccess?: () => void } = {};
            queueMicrotask(() => { request.result = structuredClone([...state.data.values()]); request.onsuccess?.(); });
            return request;
          },
          put(row: Row) { writes.push(structuredClone(row)); },
        });
        setTimeout(() => {
          if (mode === 'readwrite' && state.full) { tx.error = new DOMException('Full', 'QuotaExceededError'); tx.onabort?.(); return; }
          for (const row of writes) state.data.set(row.key, row);
          tx.oncomplete?.();
        });
        return tx;
      },
    };
    state.connections.push(db);
    return db;
  };
  const factory = { open() {
    state.opened++;
    const request: { result?: unknown; onsuccess?: () => void; onerror?: () => void } = {};
    queueMicrotask(() => { if (state.offline) request.onerror?.(); else { request.result = connect(); request.onsuccess?.(); } });
    return request;
  } };
  vi.stubGlobal('indexedDB', factory);
  return state;
}
const stored = (state: ReturnType<typeof browserStorage>) => [...state.data.values()].map(row => row.deleted ? `deleted:${row.clientSessionId}` : row.clientSessionId);

afterEach(() => vi.unstubAllGlobals());

describe('history after the browser closes its database connection', () => {
  it.each([true, false])('stores the next result over a new connection (close event: %s)', async announced => {
    const state = browserStorage(), repository = new SessionRepository();
    await repository.save(record('one'));
    state.connections[0].closed = true;
    if (announced) state.connections[0].onclose?.();
    await repository.save(record('two'));
    expect(stored(state)).toEqual(['one', 'two']);
    expect(state.opened).toBe(2);
    expect(repository.storageMode).toBe('indexeddb');
    expect(repository.storageError).toBeNull();
    repository.dispose();
  });

  it('says so while storage stays away, and stores the kept result as soon as it is back', async () => {
    const state = browserStorage(), repository = new SessionRepository();
    await repository.save(record('one'));
    state.connections[0].closed = true; state.offline = true;
    await repository.save(record('two'));
    expect(stored(state)).toEqual(['one']);
    expect(repository.storageMode).toBe('memory');
    expect(repository.storageError).toContain('export it before closing');
    expect(await repository.get('guest', 'two')).not.toBeNull();
    state.offline = false;
    await repository.save(record('three'));
    expect(stored(state).sort()).toEqual(['one', 'three', 'two']);
    expect(repository.storageMode).toBe('indexeddb');
    expect(repository.storageError).toBeNull();
    repository.dispose();
  });

  it('does not bring back a kept result that was deleted before storage had room again', async () => {
    const state = browserStorage(), repository = new SessionRepository();
    state.full = true;
    await repository.save(record('one')); await repository.save(record('two'));
    expect(state.opened).toBe(1);
    await expect(repository.remove('guest', 'one')).rejects.toThrow('could not be confirmed');
    state.full = false;
    await repository.save(record('three'));
    expect(stored(state).sort()).toEqual(['three', 'two']);
    repository.dispose();
  });
});
