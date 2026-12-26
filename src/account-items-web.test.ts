import { beforeEach, describe, expect, it } from 'vitest';
import { packSkill, packStroke, partOf, togetherGames, togetherKeys, togetherProgression, togetherSessions, unpackSkill, unpackStroke, webProduct } from './account-items-web';
import { recordLearningSession, getLearningSessions } from '@/lib/keybr-engine';
import type { LearningAttempt, LearningSessionEvidence } from '@/lib/learning-evidence';
import { rebuildProfile } from '@/domain/progression/engine';
import type { ActivityFact } from '@/domain/progression/types';
import { readProgression, updateProgression } from '@/services/progression-storage';
import { sessionRepository, type SessionRecord } from '@/services/session-repository';

const text = JSON.stringify;
const item = (name: string) => webProduct.items.find((i) => i.name === name)!;
const parts = webProduct.items.filter((i) => i.name.startsWith('typing.sessions.'));
const at = Date.UTC(2026, 11, 25, 10);
const row = (id: string, more: Partial<SessionRecord> = {}): SessionRecord => ({
  schemaVersion: 3, ownerId: 'guest', clientSessionId: id, payloadVersion: 'forge-v3', payloadHash: `h${id}`,
  summary: { id, wpm: 40, rawWpm: 41, accuracy: 98, consistency: 80, mode: 'time', duration: 30, correctChars: 100, incorrectChars: 2, totalChars: 102, errors: 2, date: new Date(at).toISOString(), wpmHistory: [40] },
  candidate: { typed: 'secret words' }, privateContent: false, cloudConsent: false, provenance: 'observed', state: 'local-only', attempts: 0, nextAttemptAt: 0, createdAt: at, evidenceExpiresAt: at + 1e12, ...more,
});
const stroke = (over: Partial<LearningAttempt> = {}): LearningAttempt => ({ expected: 'e', typed: 'e', correct: true, offsetMs: 120.5, latencyMs: 120.5, attributable: true, classification: 'individual', ...over });
const evidence = (sessionId: string): LearningSessionEvidence => ({ learningVersion: 'forge-learn-v3', sessionId, completedAt: new Date(at).toISOString(), elapsedMs: 30000, dimensions: { language: 'en', layout: 'qwerty', domain: 'prose', inputMethod: 'keyboard' }, attempts: [stroke()], assessment: true, targetWpm: 35 });
const fact = (id: string, time = at, more: Partial<ActivityFact> = {}): ActivityFact => ({
  version: 1, id, ownerId: 'guest', verification: 'local', payloadHash: `h${id}`, at: time, startedAt: time - 30000, timeZone: 'Asia/Kolkata', kind: 'lesson', completedChars: 100, attempts: 100, correctAttempts: 100, lessonQualified: true, raceWin: false, personalBest30: false,
  skills: [{ group: 'keys', key: 'e', n: 5, correct: 5, timingN: 4, ewma: 130.25, weighted: 88.1, lastLatency: 120 }, { group: 'trigrams', key: 'the', n: 1, correct: 1, timingN: 1, ewma: 130, weighted: 26, lastLatency: 130 }], ...more,
});
const readAll = () => Promise.all(parts.map((i) => i.read!()));

beforeEach(async () => { localStorage.clear(); for (const i of webProduct.items) if (i.write) await i.write(null); localStorage.clear(); });

describe('sessions in the account of a site without a database', () => {
  it('sends the numbers, never the replay', async () => {
    await sessionRepository.save(row('one'));
    const all = (await readAll()).filter(Boolean).join('');
    expect(all).toContain('"wpm":40');
    expect(all).not.toContain('secret');
  });
  it('brings results back after signing out with the work removed, and keeps replays that are here', async () => {
    for (const id of ['one', 'two', 'three']) await sessionRepository.save(row(id));
    const saved = await readAll();
    for (const [n, i] of parts.entries()) await i.write!(saved[n]);
    expect((await sessionRepository.get('guest', 'one'))?.candidate).toBeDefined();
    for (const i of parts) await i.write!(null);
    expect(await sessionRepository.list('guest')).toEqual([]);
    expect(await readAll()).toEqual(parts.map(() => null));
    for (const [n, i] of parts.entries()) await i.write!(saved[n]);
    const back = await sessionRepository.list('guest');
    expect(back.map((r) => r.clientSessionId).sort()).toEqual(['one', 'three', 'two']);
    expect(back[0].candidate).toBeUndefined();
    expect(await readAll()).toEqual(saved);
  });
  it('carries a deletion to the other device, whichever side it comes from', async () => {
    await sessionRepository.save(row('one'));
    const part = parts[partOf('one')], before = (await part.read!())!;
    await sessionRepository.remove('guest', 'one');
    const after = (await part.read!())!;
    expect(part.mine!(after)).toBe(false);
    expect(togetherSessions(before, after)).toBe(after);
    expect(togetherSessions(after, before)).toBe(after);
  });
  it('lets the chosen copy of the account bring a deleted session back', async () => {
    await sessionRepository.save(row('one'));
    const part = parts[partOf('one')], before = await part.read!();
    await sessionRepository.remove('guest', 'one');
    await part.write!(before);
    expect(await sessionRepository.get('guest', 'one')).not.toBeNull();
  });
  it('does not import the oldest history again', async () => {
    localStorage.setItem('typingmaster_history', text([row('old').summary]));
    await sessionRepository.migrateLegacy();
    expect((await readAll()).join('')).toContain('old');
    for (const i of parts) await i.write!(null);
    await sessionRepository.migrateLegacy();
    expect(await sessionRepository.list('guest')).toEqual([]);
  });
  it('is short enough: one session takes well under 2 KB', async () => {
    await sessionRepository.save(row('one'));
    expect((await parts[partOf('one')].read!())!.length).toBeLessThan(2000);
  });
});

describe('key evidence', () => {
  it('packs strokes and skills without losing anything', () => {
    for (const classification of ['trigger', 'individual', 'incorrect', 'composition', 'inactivity', 'unattributable'] as const) for (const correct of [true, false]) for (const attributable of [true, false]) {
      const one = stroke({ classification, correct, attributable, latencyMs: correct ? 5 : null });
      expect(unpackStroke(packStroke(one))).toEqual(one);
    }
    for (const skill of fact('x').skills) expect(unpackSkill(packSkill(skill))).toEqual(skill);
  });
  it('leaves private passages here and keeps them when the account brings its copy', async () => {
    await sessionRepository.save(row('public')); await sessionRepository.save(row('mine', { privateContent: true }));
    recordLearningSession(evidence('public')); recordLearningSession({ ...evidence('mine'), attempts: [stroke({ expected: 'q', typed: 'q' })] });
    const raw = (await item('typing.keys').read!())!;
    expect(raw).toContain('public'); expect(raw).not.toContain('"q","q"');
    await item('typing.keys').write!(raw);
    expect(getLearningSessions().map((s) => s.sessionId).sort()).toEqual(['mine', 'public']);
    expect(getLearningSessions().find((s) => s.sessionId === 'public')).toEqual(evidence('public'));
    expect(await item('typing.keys').read!()).toBe(raw);
  });
  it('puts both devices together the same way from both sides', () => {
    const side = (id: string, letters: string[]) => text({ sessions: [{ ...evidence(id), attempts: [] }], introduced: { m: letters }, legacyStats: {} });
    const one = togetherKeys(side('a', ['e', 't']), side('b', ['e', 'n']));
    expect(JSON.parse(one).sessions).toHaveLength(2);
    expect(JSON.parse(one).introduced.m).toEqual(['e', 'n', 't']);
    expect(togetherKeys(side('a', ['e', 't']), one)).toBe(one);
  });
});

describe('progression', () => {
  const put = (receipts: ActivityFact[], commands: never[] = []) => updateProgression('guest', (now) => ({ ...now, receipts, commands }));
  it('comes back after signing out, although a reset would refuse it', async () => {
    await put([fact('a'), fact('b', at + 60000)]);
    const raw = (await item('typing.progression').read!())!;
    await item('typing.progression').write!(null);
    expect((await readProgression('guest')).profile.xp).toBe(0);
    expect(await item('typing.progression').read!()).toBeNull();
    await item('typing.progression').write!(raw);
    expect((await readProgression('guest')).profile.xp).toBe(200);
    expect(await item('typing.progression').read!()).toBe(raw);
  });
  it('sends no pairs or triples of letters of a private text, and keeps them here', async () => {
    await sessionRepository.save(row('a', { privateContent: true })); await put([fact('a')]);
    const raw = (await item('typing.progression').read!())!;
    expect(raw).not.toContain('the'); expect(raw).toContain('"e"');
    await item('typing.progression').write!(raw);
    expect((await readProgression('guest')).envelope.receipts[0].skills).toHaveLength(2);
  });
  it('drops from both devices what a reset has cleared', () => {
    const all = text({ receipts: [fact('a')].map((f) => ({ ...f, skills: [] })), commands: [], resetAt: 0 }), reset = text({ receipts: [], commands: [], resetAt: at + 1 });
    expect(JSON.parse(togetherProgression(all, reset))).toEqual({ receipts: [], commands: [], resetAt: at + 1 });
  });
  it('refuses to spend the same Keys on two devices, and the account comes first', () => {
    const facts = Array.from({ length: 12 }, (_, n) => fact(`f${n}`, at + n * 60000)), receipts = facts.map((f) => ({ ...f, skills: f.skills.map(packSkill) }));
    const reroll = (id: string) => ({ id, at: at - 3600_000 + (id === 'here' ? 0 : 1), kind: 'reroll' as const });
    const early = facts.map((f) => f.id);
    const both = JSON.parse(togetherProgression(text({ receipts, commands: [reroll('here')], resetAt: 0 }), text({ receipts, commands: [reroll('there')], resetAt: 0 })));
    expect(both.commands.map((c: { id: string }) => c.id)).toEqual(['there']);
    expect(both.receipts.map((r: { id: string }) => r.id)).toEqual(early);
    expect(() => rebuildProfile('guest', 'local', facts, both.commands)).not.toThrow();
  });
});

describe('games', () => {
  const store = (runs: number, score: number, day = '2026-12-25') => text({ version: 2, records: { 'g:x': { runs, seconds: runs * 60, lastScores: [score], best: { score, wpm: 1, accuracy: 1, bestCombo: 1, at: 'x' } } }, daily: { day, best: score, runs }, streak: { lastDay: day, days: runs, longest: runs }, sound: false });
  it('adds the runs of both devices once and keeps the best', () => {
    const both = JSON.parse(togetherGames(store(5, 90), store(7, 80), store(4, 70)));
    expect(both.records['g:x']).toMatchObject({ runs: 8, seconds: 480, best: { score: 90 } });
    expect(both.daily).toEqual({ day: '2026-12-25', best: 90, runs: 8 });
    expect(both.streak.longest).toBe(7);
  });
  it('takes the later day and works without a common copy', () => {
    const both = JSON.parse(togetherGames(store(2, 10, '2026-12-24'), store(3, 20), null));
    expect(both.records['g:x'].runs).toBe(5);
    expect(both.daily.day).toBe('2026-12-25');
    expect(both.streak.lastDay).toBe('2026-12-25');
  });
});

it('names every item so that the account accepts it', () => {
  for (const { name } of webProduct.items) expect(name).toMatch(/^[\w.:-]{1,80}$/);
  expect(new Set(webProduct.items.map((i) => i.name)).size).toBe(webProduct.items.length);
});
