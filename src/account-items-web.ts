import type { Item, Product } from '@/account/types';
import { product } from '@/account-items';
import { rebuildProfile } from '@/domain/progression/engine';
import type { ActivityFact, ProgressionCommand, SkillContribution } from '@/domain/progression/types';
import type { BestRun, GameRecord, GamesStore } from '@/arcade/core/records';
import { readKeyEvidence, resetKeybrProgress, writeKeyEvidence, type KeyEvidence } from '@/lib/keybr-engine';
import type { LearningAttempt, LearningSessionEvidence } from '@/lib/learning-evidence';
import { mergeTypingGameRecords, readTypingGameRecords, serializeTypingGameRecords } from '@/lib/typing-game-records';
import { progressionStamp, readProgression, replaceProgression } from '@/services/progression-storage';
import { sessionRepository, type SessionSummaries, type SessionSummary } from '@/services/session-repository';

/**
 * What the shared account keeps for a site without a database of its own, where everybody practises as the guest of this
 * browser: results, key evidence, progression, games and settings. What was typed, imported themes and fonts, reminders and
 * classes on this device stay here.
 */
const OWNER = 'guest';

/** Every entry of both sides once. Where both have one, `best` chooses, and the account's copy stays where nothing speaks against it. */
function union<T>(here: readonly T[], there: readonly T[], id: (value: T) => string, best: (here: T, there: T) => T = (_, b) => b): T[] {
  const all = new Map(there.map((value) => [id(value), value]));
  for (const value of here) { const other = all.get(id(value)); all.set(id(value), other === undefined ? value : best(value, other)); }
  return [...all.values()];
}
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/* Sessions. The account takes 6 MB for one thing, which years of daily practice would fill, so they are kept in eight parts. */
const PARTS = 8;
export function partOf(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (hash >>> 0) % PARTS;
}
function sessionsText(rows: SessionSummary[], gone: string[]): string | null {
  if (!rows.length && !gone.length) return null;
  const deleted = new Set(gone);
  return JSON.stringify({
    rows: rows.filter((row) => !deleted.has(row.clientSessionId)).sort((a, b) => a.createdAt - b.createdAt || byText(a.clientSessionId, b.clientSessionId)),
    gone: [...deleted].sort(byText),
  });
}
/** A result never changes, so both lists become one, without what either device has deleted. */
export function togetherSessions(here: string, there: string): string {
  const a = JSON.parse(here) as SessionSummaries, b = JSON.parse(there) as SessionSummaries;
  return sessionsText(union(a.rows, b.rows, (row) => row.clientSessionId), [...a.gone, ...b.gone])!;
}
const sessions = Array.from({ length: PARTS }, (_, part): Item => ({
  name: `typing.sessions.${part}`,
  // Somebody who only deleted something has nothing here that could be lost.
  mine: (raw) => (JSON.parse(raw) as SessionSummaries).rows.length > 0,
  merge: togetherSessions,
  read: async () => {
    const { rows, gone } = await sessionRepository.summaries(OWNER);
    return sessionsText(rows.filter((row) => partOf(row.clientSessionId) === part), gone.filter((id) => partOf(id) === part));
  },
  write: (raw) => sessionRepository.replaceSummaries(OWNER, raw === null ? null : JSON.parse(raw) as SessionSummaries, (id) => partOf(id) === part),
}));

/** Sessions with somebody's own passage, and sessions that were deleted. What they say about a text goes nowhere. */
async function kept(): Promise<{ own: Set<string>; gone: Set<string> }> {
  const { rows, gone } = await sessionRepository.summaries(OWNER);
  return { own: new Set(rows.filter((row) => row.privateContent).map((row) => row.clientSessionId)), gone: new Set(gone) };
}

/* Key evidence: every key of every session. As lists without names it takes a fifth of the room. */
type Stroke = [expected: string, typed: string, offsetMs: number, latencyMs: number | null, marks: number];
type PackedEvidence = Omit<LearningSessionEvidence, 'attempts'> & { attempts: Stroke[] };
interface PackedKeys { sessions: PackedEvidence[]; introduced: KeyEvidence['introduced']; legacyStats: KeyEvidence['legacyStats'] }
const CLASSES: LearningAttempt['classification'][] = ['trigger', 'individual', 'incorrect', 'composition', 'inactivity', 'unattributable'];
export const packStroke = (a: LearningAttempt): Stroke => [a.expected, a.typed, a.offsetMs, a.latencyMs, CLASSES.indexOf(a.classification) * 4 + (a.correct ? 2 : 0) + (a.attributable ? 1 : 0)];
export const unpackStroke = ([expected, typed, offsetMs, latencyMs, marks]: Stroke): LearningAttempt => ({ expected, typed, correct: (marks & 2) > 0, offsetMs, latencyMs, attributable: (marks & 1) > 0, classification: CLASSES[marks >> 2] ?? 'unattributable' });
const bySession = (a: PackedEvidence, b: PackedEvidence) => byText(a.completedAt, b.completedAt) || byText(a.sessionId, b.sessionId);

export function togetherKeys(here: string, there: string): string {
  const a = JSON.parse(here) as PackedKeys, b = JSON.parse(there) as PackedKeys;
  const introduced = { ...b.introduced };
  for (const [model, letters] of Object.entries(a.introduced)) introduced[model] = [...new Set([...(introduced[model] ?? []), ...letters])];
  return JSON.stringify({ sessions: union(a.sessions, b.sessions, (s) => s.sessionId).sort(bySession), introduced, legacyStats: { ...a.legacyStats, ...b.legacyStats } } satisfies PackedKeys);
}
const keys: Item = {
  name: 'typing.keys',
  merge: togetherKeys,
  read: async () => {
    const { own, gone } = await kept(), all = readKeyEvidence(OWNER);
    const list = all.sessions.filter((s) => !own.has(s.sessionId) && !gone.has(s.sessionId));
    if (!list.length && !Object.keys(all.introduced).length && !Object.keys(all.legacyStats).length) return null;
    return JSON.stringify({ sessions: list.map((s) => ({ ...s, attempts: s.attempts.map(packStroke) })).sort(bySession), introduced: all.introduced, legacyStats: all.legacyStats } satisfies PackedKeys);
  },
  write: async (raw) => {
    if (raw === null) { resetKeybrProgress(OWNER); return; }
    const { own, gone } = await kept(), next = JSON.parse(raw) as PackedKeys, here = new Map(readKeyEvidence(OWNER).sessions.map((s) => [s.sessionId, s]));
    const list = next.sessions.filter((s) => !gone.has(s.sessionId)).map((s) => here.get(s.sessionId) ?? { ...s, attempts: s.attempts.map(unpackStroke) });
    const stay = [...here.values()].filter((s) => own.has(s.sessionId) && !list.includes(s));
    if (!writeKeyEvidence(OWNER, { sessions: [...list, ...stay], introduced: next.introduced, legacyStats: next.legacyStats })) throw new Error('There is no room for the key evidence.');
  },
};

/* Progression: a receipt for each session and what somebody did with the Keys they earned. All else is worked out from them. */
type Skill = [group: number, key: string, n: number, correct: number, timingN: number, ewma: number | null, weighted: number, lastLatency: number | null];
type PackedFact = Omit<ActivityFact, 'skills'> & { skills: Skill[] };
interface PackedProgression { receipts: PackedFact[]; commands: ProgressionCommand[]; resetAt: number }
const GROUPS: SkillContribution['group'][] = ['keys', 'fingers', 'bigrams', 'trigrams'];
export const packSkill = (s: SkillContribution): Skill => [GROUPS.indexOf(s.group), s.key, s.n, s.correct, s.timingN, s.ewma, s.weighted, s.lastLatency];
export const unpackSkill = ([group, key, n, correct, timingN, ewma, weighted, lastLatency]: Skill): SkillContribution => ({ group: GROUPS[group] ?? 'keys', key, n, correct, timingN, ewma, weighted, lastLatency });
const unpackFact = (fact: PackedFact): ActivityFact => ({ ...fact, skills: fact.skills.map(unpackSkill) });
const byTime = (a: { at: number; id: string }, b: { at: number; id: string }) => a.at - b.at || byText(a.id, b.id);

/** What two devices bought or rerolled can be impossible together. The account's part then stays, with what still fits of this device. */
function possible(receipts: ActivityFact[], first: ProgressionCommand[], then: ProgressionCommand[] = []): ProgressionCommand[] {
  const works = (commands: ProgressionCommand[]) => { try { rebuildProfile(OWNER, 'local', receipts, commands); return true; } catch { return false; } };
  const all = [...first, ...then];
  if (works(all)) return all;
  return all.reduce<ProgressionCommand[]>((list, command) => (works([...list, command]) ? [...list, command] : list), []);
}
export function togetherProgression(here: string, there: string): string {
  const a = JSON.parse(here) as PackedProgression, b = JSON.parse(there) as PackedProgression;
  const resetAt = Math.max(a.resetAt, b.resetAt), known = new Set(b.commands.map((c) => c.id));
  const receipts = union(a.receipts, b.receipts, (r) => r.id, (x, y) => (x.skills.length > y.skills.length ? x : y)).filter((r) => (r.startedAt ?? r.at) > resetAt).sort(byTime);
  const after = (list: ProgressionCommand[]) => list.filter((c) => c.at > resetAt);
  const commands = possible(receipts.map(unpackFact), after(b.commands), after(a.commands).filter((c) => !known.has(c.id))).sort(byTime);
  return JSON.stringify({ receipts, commands, resetAt } satisfies PackedProgression);
}
let progressionSeen: { mark: string; raw: string | null } | undefined;
const progression: Item = {
  name: 'typing.progression',
  // Every finished test is in here, so this one speaks for the sessions and the keys as well.
  what: { en: 'Your typing results and lessons', hi: 'आपके टाइपिंग के नतीजे और पाठ' },
  mine: (raw) => { const p = JSON.parse(raw) as PackedProgression; return p.receipts.length + p.commands.length > 0; },
  merge: togetherProgression,
  read: async () => {
    const { own, gone } = await kept();
    // Reading all receipts takes long after years of practice, and this is asked about once a minute.
    const mark = `${progressionStamp(OWNER)} ${own.size} ${gone.size}`;
    if (progressionSeen?.mark === mark) return progressionSeen.raw;
    const { receipts, commands, resetAt = 0 } = (await readProgression(OWNER)).envelope;
    // Pairs and triples of letters could give a private text away. The counts of single keys cannot, and the quests need them.
    const skills = (fact: ActivityFact) => (own.has(fact.id) || gone.has(fact.id) ? fact.skills.filter((s) => s.group === 'keys' || s.group === 'fingers') : fact.skills).map(packSkill);
    const raw = receipts.length || commands.length || resetAt
      ? JSON.stringify({ receipts: receipts.map((fact) => ({ ...fact, skills: skills(fact) })).sort(byTime), commands: [...commands].sort(byTime), resetAt } satisfies PackedProgression) : null;
    progressionSeen = { mark, raw };
    return raw;
  },
  write: async (raw) => {
    if (raw === null) return replaceProgression(OWNER, null);
    const next = JSON.parse(raw) as PackedProgression, here = new Map((await readProgression(OWNER)).envelope.receipts.map((fact) => [fact.id, fact]));
    const receipts = next.receipts.map((fact) => here.get(fact.id) ?? unpackFact(fact));
    await replaceProgression(OWNER, { receipts, commands: possible(receipts, next.commands), ...(next.resetAt ? { resetAt: next.resetAt } : {}) });
  },
};

/* Games. Runs of both devices add up, for which the copy that both began with is needed. */
const better = (a?: BestRun, b?: BestRun) => (!a || b && b.score >= a.score ? b : a);
export function togetherGames(here: string, there: string, base: string | null): string {
  const a = JSON.parse(here) as GamesStore, b = JSON.parse(there) as GamesStore, was = JSON.parse(base ?? '{}') as Partial<GamesStore>;
  const sum = (x = 0, y = 0, z = 0) => Math.max(x, y, x + y - z);
  const records: Record<string, GameRecord> = {};
  for (const name of new Set([...Object.keys(b.records), ...Object.keys(a.records)])) {
    const [x, y, z] = [a.records[name], b.records[name], was.records?.[name]], best = better(x?.best, y?.best);
    records[name] = { runs: sum(x?.runs, y?.runs, z?.runs), seconds: sum(x?.seconds, y?.seconds, z?.seconds), lastScores: (y && (!x || x.runs === z?.runs) ? y : x!).lastScores, ...(best ? { best } : {}) };
  }
  const [p, q, r] = [a.daily, b.daily, was.daily];
  const daily = p && q && p.day === q.day ? { day: p.day, best: Math.max(p.best, q.best), runs: sum(p.runs, q.runs, r?.day === p.day ? r.runs : 0) } : !p || q && q.day > p.day ? q : p;
  const [s, t] = [a.streak, b.streak];
  const later = !s || t && (t.lastDay > s.lastDay || t.lastDay === s.lastDay && t.days >= s.days) ? t : s;
  return JSON.stringify({ version: 2, records, daily, streak: later && { ...later, longest: Math.max(s?.longest ?? 0, t?.longest ?? 0) }, sound: a.sound } satisfies GamesStore);
}
/** Best runs of the older game, which only shows them now. */
export const togetherRuns = (here: string, there: string) => serializeTypingGameRecords(mergeTypingGameRecords(readTypingGameRecords(there), readTypingGameRecords(here)));

export const webProduct: Product = {
  ...product,
  items: [
    ...sessions, keys, progression,
    { name: `sparowtype.games.v2:${OWNER}`, merge: togetherGames, base: true, what: { en: 'Your game records', hi: 'गेम में आपके रिकॉर्ड' } },
    { name: `sparowtype.signal-run.v1:${OWNER}`, merge: togetherRuns, what: { en: 'Your older game records', hi: 'गेम में आपके पुराने रिकॉर्ड' } },
    { name: `typingforge:v3:${OWNER}:preferences`, minor: true },
    { name: 'sparow-report:typing', minor: true },
    ...product.items,
  ],
};
