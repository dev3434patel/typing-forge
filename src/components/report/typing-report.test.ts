import { describe, expect, it } from 'vitest';
import type { SessionRecord } from '@/services/session-repository';
import { measure } from './periods';
import { typingMetrics, typingRows } from './typing-report';

const at = new Date(2026, 11, 25, 23, 30).getTime();
const record = (wpm: number, duration: number, state = 'local-only') => ({ state, createdAt: at, payloadVersion: 'legacy-unverified', summary: { wpm, accuracy: 96, duration, totalChars: 100, errors: 4 } }) as unknown as SessionRecord;

describe('typing report', () => {
  const { metrics } = typingMetrics('en');
  const value = (rows: ReturnType<typeof typingRows>, id: string) => { const metric = metrics.find(item => item.id === id)!; const n = measure(rows, metric); return n === null ? null : metric.show(n); };
  it('adds saved results up by the local day and leaves rejected ones out', () => {
    const rows = typingRows([record(30, 60), record(60, 120), record(200, 60, 'rejected')]);
    expect(rows.map(row => [row.day, row.hour])).toEqual([['2026-12-25', 23], ['2026-12-25', 23]]);
    expect(['time', 'tests', 'wpm', 'best', 'accuracy', 'days', 'errors'].map(id => value(rows, id))).toEqual(['3 min', '2', '50.0 WPM', '60.0 WPM', '96.0%', '1', '8']);
  });
  it('never rounds accuracy up to 100', () => {
    expect(metrics.find(item => item.id === 'accuracy')!.show(99.99)).toBe('99.9%');
  });
  it('counts Hindi exam tests', () => {
    const rows = typingRows([], [{ at, durationSeconds: 600, netWpm: 32.5, accuracy: 94 } as never]);
    expect(['time', 'wpm', 'characters'].map(id => value(rows, id))).toEqual(['10 min', '32.5 WPM', '0']);
  });
});
