import { afterEach, describe, expect, it, vi } from 'vitest';
import { desk } from './account-desk';
import { product } from './account-items';
import { finishedSession } from '@/lib/finished';

const work = { kind: 'exam', name: 'CPCT', nameHi: 'सीपीसीटी', wpm: 30, accuracy: 97.5, passed: false };
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

describe('the history of somebody who uses the site in Hindi', () => {
  it('gets Hindi names on the Hindi pages and with Hindi menus', () => {
    const line = (path: string, more: object = work) => desk.note({ how: 'make', more: { ...more } }, path);
    expect(line('/hindi-typing-test?exam=cpct')).toMatchObject({ kind: 'exam', name: 'CPCT', about: '30 WPM, 97.5%, not passed yet' });
    expect(line('/hi/hindi-typing-test')).toMatchObject({ name: 'सीपीसीटी', about: '30 WPM, 97.5%, अभी पास नहीं' });
    expect(line('/typing-forge/hi/hindi-typing-test')?.name).toBe('सीपीसीटी');
    localStorage.setItem('sparowtype.ui-locale.v1', 'hi');
    expect(line('/', { kind: 'test', name: '10 words', nameHi: '10 शब्द' })?.name).toBe('10 शब्द');
    expect(line('/', { kind: 'game', name: 'Signal', score: 5 })).toMatchObject({ name: 'Signal', about: '5 अंक' });
  });
});

describe('the history', () => {
  it('has a line for a report that was printed or downloaded', () => {
    expect(desk.note({ how: 'print', more: { report: 'December 2026' } }, '/stats')).toEqual({ kind: 'report', about: 'December 2026', open: '/stats' });
  });
  it('has one line for one lesson, also when its details are opened later', () => {
    const heard = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: (e: CustomEvent) => heard(e.detail) });
    finishedSession('s1', { kind: 'lesson', name: 'Home row' });
    finishedSession('s1', { kind: 'lesson', name: 'Lesson' });
    expect(heard.mock.calls.map(([x]) => x?.more?.name)).toEqual(['Home row', undefined]);
  });
});

describe('what the account keeps', () => {
  it('has the language of the menus, but not the English that every page begins with', () => {
    const item = product.items.find((i) => i.name === 'sparowtype.ui-locale.v1');
    expect([item?.minor, item?.mine?.('en'), item?.mine?.('hi')]).toEqual([true, false, true]);
  });
  it('has a name for every work that the visitor may be asked about', () => { for (const i of product.items) expect(i.minor || i.what?.hi).toBeTruthy(); });
  it('takes the reminder away with the person, but no look', () => {
    expect(product.local?.test('sparowtype.reminders.v1:guest')).toBe(true);
    expect(product.local?.test('sparowtype.practice-style.v1:guest')).toBe(false);
  });
});
