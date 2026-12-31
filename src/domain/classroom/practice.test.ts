import { beforeEach, describe, expect, it } from 'vitest';
import { classFile, openClassFile } from './class-file';
import { englishPassage } from './english-passages';
import { clearLocalClassrooms, LocalClassroomAdapter } from './local-adapter';
import { bestOf, longEnough, newMember, packResult, packWork, readNames, readWork, resultsCsv, sheetHtml, unpackResults, unpackWork, type Attempt, type Work } from './practice';
import { changeRoom, clearPractice, MOST_ATTEMPTS, practiceKey, record, renameLearner, roomOf } from './practice-store';

const WORK: Work = { id: '11111111-1111-4111-8111-111111111111', title: 'सोमवार का टेस्ट', language: 'hi', preset: 'custom', minutes: 5, layout: 'remington-gail', backspace: false, seed: 7, text: null, wpm: 25, accuracy: 90 };
let number = 0;
const result = (name: string, more: Partial<Attempt> = {}): Attempt => ({ id: `22222222-0000-4000-8000-${String((number += 1)).padStart(12, '0')}`, name, workId: WORK.id, workTitle: WORK.title, at: 1_798_700_000_000 + number * 1000, seconds: 300, wpm: 30, accuracy: 95, mistakes: 4, typed: 700, right: 665, passed: true, sent: false, ...more });
let owner = '';
beforeEach(() => { localStorage.clear(); owner = `teacher-${(number += 1)}`; });
const classOf = (...names: string[]) => {
  const adapter = new LocalClassroomAdapter(owner), room = adapter.create('Evening class');
  adapter.replaceMembers(room.id, names.map(newMember));
  return room.id;
};
const members = () => new LocalClassroomAdapter(owner).snapshot().classes[0].members;

describe('work in a link', () => {
  it('comes back as it was, Hindi included', async () => {
    const work = { ...WORK, text: 'कार्यालय में सभी कर्मचारी समय पर आएँ। '.repeat(100).trim() };
    const link = await packWork(work);
    expect(link).toMatch(/^[pz][\w-]+$/u);
    expect(await unpackWork(link)).toEqual(work);
  });
  it('is refused when it was cut off, changed or made up', async () => {
    const link = await packWork(WORK);
    for (const bad of [link.slice(0, -9), 'x', '', '%%%', `p${btoa('{"id":1}')}`]) expect(await unpackWork(bad)).toBeNull();
    for (const patch of [{ title: '<img src=x>' }, { minutes: 0 }, { minutes: 2.5 }, { layout: 'none' }, { preset: '../x' }, { text: 'a'.repeat(6001) }, { wpm: 900 }, { language: 'en' }]) expect(readWork({ ...WORK, ...patch })).toBeNull();
  });
  it('takes time and pass mark from an exam pattern', () => {
    expect(readWork({ ...WORK, preset: 'cpct-hindi', minutes: 3 })).toMatchObject({ wpm: null, accuracy: null, minutes: 15 });
  });
});

describe('result codes', () => {
  it('are found in a pasted chat, each one once and whole', () => {
    const one = { ...result('आशा'), sent: true }, two = { ...result('Ravi', { passed: null }), sent: true };
    const chat = `[31/12, 6:02 pm] Asha: My typing result: Monday\n${packResult(one)}\n[31/12, 6:03 pm] Ravi: *${packResult(two)}* ok sir`;
    expect(unpackResults(chat)).toEqual({ attempts: [one, two], broken: 0 });
  });
  it('say when a code was cut or a letter changed', () => {
    const code = packResult(result('Asha'));
    expect(unpackResults(`${code.slice(0, 60)} and ${code.replace(/A/u, 'B')}`)).toEqual({ attempts: [], broken: 2 });
    expect(unpackResults('hello')).toEqual({ attempts: [], broken: 0 });
  });
});

describe('a class on one computer', () => {
  it('keeps the results of two learners apart, in the list and in the totals', () => {
    const id = classOf('Asha', 'Ravi');
    record(owner, id, [result('Asha', { wpm: 30 })]);
    record(owner, id, [result('Ravi', { wpm: 18, typed: 400, right: 300 })]);
    record(owner, id, [result('Asha', { wpm: 34 })]);
    expect(members().map(({ alias, sessions, bestWpm, correctAttempts }) => [alias, sessions, bestWpm, correctAttempts])).toEqual([['Asha', 2, 34, 1330], ['Ravi', 1, 18, 300]]);
    expect(roomOf(owner, id).attempts.map(({ name }) => name)).toEqual(['Asha', 'Ravi', 'Asha']);
    expect(roomOf('somebody-else', id).attempts).toEqual([]);
  });
  it('counts a code once, also when the whole chat is pasted again after months', () => {
    const id = classOf('Asha');
    const sent = Array.from({ length: MOST_ATTEMPTS + 5 }, () => result('ASHA', { sent: true }));
    expect(record(owner, id, sent)).toMatchObject({ joined: [], known: 0 });
    expect(roomOf(owner, id).attempts).toHaveLength(MOST_ATTEMPTS);
    expect(record(owner, id, sent)).toMatchObject({ added: [], known: MOST_ATTEMPTS + 5 });
    expect(members()[0]).toMatchObject({ alias: 'Asha', sessions: MOST_ATTEMPTS + 5 });
  });
  it('adds a learner who is not in the list yet, and writes nothing when the class is full', () => {
    const id = classOf(...Array.from({ length: 100 }, (_, at) => `Learner ${at}`));
    expect(() => record(owner, id, [result('One more')])).toThrow('100 learners');
    expect(roomOf(owner, id).attempts).toEqual([]);
    owner += 'b';
    expect(record(owner, classOf('Asha'), [result('Meena')]).joined).toEqual(['Meena']);
  });
  it('follows a new name, and goes with a learner or a deleted workspace', () => {
    const id = classOf('Asha', 'Ravi');
    record(owner, id, [result('Asha'), result('Ravi')]);
    renameLearner(owner, id, 'Asha', 'Asha Patel');
    renameLearner(owner, id, 'Ravi', null);
    expect(roomOf(owner, id).attempts.map(({ name }) => name)).toEqual(['Asha Patel']);
    clearLocalClassrooms(owner);
    expect(localStorage.getItem(practiceKey(owner))).toBeNull();
  });
  it('leaves data alone that it cannot read, and goes on when the browser is full', () => {
    localStorage.setItem(practiceKey(owner), '{broken');
    const id = classOf('Asha');
    expect(() => record(owner, id, [result('Asha')])).toThrow('could not be read');
    expect(members()[0].sessions).toBe(0);
    expect(localStorage.getItem(practiceKey(owner))).toBe('{broken');
    const full = { getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => undefined };
    changeRoom('full', 'room', (room) => ({ ...room, works: [WORK] }), full);
    expect(roomOf('full', 'room', full).works).toEqual([WORK]);
    clearPractice('full', full);
  });
  it('moves to another device in the class file, and the list opens in older versions', () => {
    const id = classOf('Asha');
    changeRoom(owner, id, (room) => ({ ...room, centre: 'Sharma Typing', works: [WORK] }));
    record(owner, id, [result('Asha')]);
    const room = new LocalClassroomAdapter(owner).snapshot().classes[0];
    const text = JSON.stringify(classFile(room, roomOf(owner, id)));
    expect(openClassFile(text)).toMatchObject({ members: [{ alias: 'Asha', sessions: 1 }], practice: roomOf(owner, id) });
    expect(openClassFile(JSON.stringify({ format: 'sparowtype-classroom-report-v1', members: [] })).practice).toEqual({ centre: '', works: [], attempts: [], past: [] });
  });
});

describe('lists and sheets', () => {
  it('reads names from a register', () => {
    expect(readNames('1. Asha\nRavi Kumar\tasha\n\nraj@example.test\nMeena', ['meena'])).toEqual({ names: ['Asha', 'Ravi Kumar'], wrong: ['raj@example.test'], doubled: ['asha', 'Meena'] });
  });
  it('puts the best result of each learner first, those at the goal before the others', () => {
    expect(bestOf([result('Asha', { wpm: 40, passed: false }), result('Ravi', { wpm: 28 }), result('Asha', { wpm: 26 })]).map(({ name, wpm, tests }) => [name, wpm, tests])).toEqual([['Ravi', 28, 1], ['Asha', 26, 2]]);
  });
  it('gives Excel no formula and the printer no markup', () => {
    expect(resultsCsv([result('Asha', { workTitle: '=HYPERLINK("x")' })])).toContain(`"'=HYPERLINK(""x"")"`);
    const html = sheetHtml({ centre: 'A & B', title: '"Class"', work: 'All', attempts: [result('Asha')], missing: ['<b>'], ranked: true });
    expect(html).toContain('A &amp; B');
    expect(html).not.toContain('<b>');
  });
  it('gives every learner the same English passage, long enough for the time', () => {
    expect(englishPassage(5)).toBe(englishPassage(5));
    expect(englishPassage(5)).not.toBe(englishPassage(6));
    for (const [text, minutes] of [['calm', 10], ['a', 60], ['one two  three', 1]] as const) expect(longEnough(text, minutes).length / 5 / minutes, text).toBeGreaterThan(125);
    expect(longEnough('one two  three', 1).startsWith('one two three one two three ')).toBe(true);
    expect(longEnough('word '.repeat(2000), 1)).toBe('word '.repeat(2000).trim());
  });
});
