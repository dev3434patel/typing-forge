import { INDIC_LAYOUTS } from '@/domain/indic/layouts';
import { EXAM_PRESETS } from '@/domain/indic/presets';
import { classroomAlias, type ClassAggregate } from './model';

/** What a teacher asks a class to type. It fits into a link, so that no server is needed. */
export interface Work {
  id: string;
  title: string;
  language: 'en' | 'hi';
  /** An exam pattern of the Hindi test, or 'custom'. */
  preset: string;
  minutes: number;
  /** The Hindi keyboard. Empty in English. */
  layout: string;
  backspace: boolean;
  /** The same number gives every learner the same passage. */
  seed: number;
  /** The teacher's own passage. */
  text: string | null;
  /** The goal of the teacher. An exam pattern has a pass mark of its own. */
  wpm: number | null;
  accuracy: number | null;
}

/** The numbers of one finished test. Never what was typed. */
export interface Attempt {
  id: string;
  /** The name in the class list. */
  name: string;
  workId: string;
  workTitle: string;
  at: number;
  seconds: number;
  wpm: number;
  accuracy: number;
  /** Wrong words in Hindi, wrong letters in English. */
  mistakes: number;
  typed: number;
  right: number;
  passed: boolean | null;
  /** The learner sent it as a code, from another computer. */
  sent: boolean;
}
export type Outcome = Omit<Attempt, 'id' | 'name' | 'sent'>;

export const LONGEST_TEXT = 6000;
export const MOST_WORK = 30;

const inRange = (value: unknown, low: number, high: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9-]{8,40}$/u.test(value);
const hasSigns = (text: string) => [...text].some((character) => character === '<' || character === '>' || character.codePointAt(0)! < 32);
/** A name for work, a class or a centre. */
export const isTitle = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length >= 2 && value.length <= 80 && !hasSigns(value);

/** Takes work from a link or a file apart and keeps only what is right. Null when anything is wrong. */
export function readWork(value: unknown): Work | null {
  if (!value || typeof value !== 'object') return null;
  const work = value as Work;
  const hindi = work.language === 'hi';
  if (!isId(work.id) || !isTitle(work.title) || !(hindi || work.language === 'en') || typeof work.backspace !== 'boolean') return null;
  if (!inRange(work.minutes, 1, 60) || !Number.isInteger(work.minutes) || !inRange(work.seed, 0, 2 ** 31) || !Number.isInteger(work.seed)) return null;
  const layout = INDIC_LAYOUTS.find(({ id, language }) => id === work.layout && language === 'hi');
  const exam = EXAM_PRESETS.find(({ id, exam: real, languages }) => id === work.preset && real && languages.includes('hi'));
  if (hindi ? !layout || (work.preset !== 'custom' && !exam) : work.preset !== 'custom' || work.layout !== '') return null;
  if (exam && exam.layouts.length && !exam.layouts.includes(work.layout)) return null;
  if (work.text !== null && (typeof work.text !== 'string' || !work.text.trim() || work.text.length > LONGEST_TEXT)) return null;
  if (work.wpm !== null && !inRange(work.wpm, 1, 200)) return null;
  if (work.accuracy !== null && !inRange(work.accuracy, 1, 100)) return null;
  const { id, title, language, preset, minutes, backspace, seed, text, wpm, accuracy } = work;
  return { id, title, language, preset, minutes: exam?.durationMinutes ?? minutes, layout: work.layout, backspace, seed, text, wpm: exam ? null : wpm, accuracy: exam ? null : accuracy };
}

export function readAttempt(value: unknown): Attempt | null {
  if (!value || typeof value !== 'object') return null;
  const { id, name, workId, workTitle, at, seconds, wpm, accuracy, mistakes, typed, right, passed, sent } = value as Attempt;
  try {
    if (classroomAlias(name) !== name) return null;
  } catch {
    return null;
  }
  if (!isId(id) || !isId(workId) || !isTitle(workTitle) || !inRange(at, 1.6e12, 4.1e12) || !inRange(seconds, 1, 3600) || !inRange(wpm, 0, 400) || !inRange(accuracy, 0, 100)) return null;
  if (!inRange(mistakes, 0, 100000) || !inRange(typed, 0, 200000) || !Number.isInteger(typed) || !inRange(right, 0, typed) || !Number.isInteger(right)) return null;
  if (![true, false, null].includes(passed) || typeof sent !== 'boolean') return null;
  return { id, name, workId, workTitle, at, seconds, wpm, accuracy, mistakes, typed, right, passed, sent };
}

export const reached = ({ wpm, accuracy }: Pick<Work, 'wpm' | 'accuracy'>, result: Pick<Attempt, 'wpm' | 'accuracy'>): boolean | null =>
  wpm === null && accuracy === null ? null : result.wpm >= (wpm ?? 0) && result.accuracy >= (accuracy ?? 0);

/** A passage that is long enough for a fast typist: a short one begins again. */
export function longEnough(text: string, minutes: number): string {
  const once = text.replace(/\s+/gu, ' ').trim();
  // Speed counts five characters as a word, so characters decide, not words: a list of tiny words runs out sooner.
  return Array(Math.ceil((minutes * 130 * 5) / (once.length + 1))).fill(once).join(' ');
}

/** The numbers in the class list after one more test. */
export const addAttempt = (member: ClassAggregate, attempt: Attempt): ClassAggregate => ({
  ...member,
  sessions: member.sessions + 1,
  activeMs: member.activeMs + Math.round(attempt.seconds * 1000),
  insertionAttempts: member.insertionAttempts + attempt.typed,
  correctAttempts: member.correctAttempts + attempt.right,
  bestWpm: Math.max(member.bestWpm, attempt.wpm),
});
export const newMember = (name: string): ClassAggregate => ({ alias: classroomAlias(name), sessions: 0, activeMs: 0, insertionAttempts: 0, correctAttempts: 0, bestWpm: 0, verification: 'manual-unverified' });
export const sameName = (one: string, other: string) => one.toLocaleLowerCase() === other.toLocaleLowerCase();

/** One name in a line, as it comes out of a register or a spreadsheet. */
export function readNames(text: string, taken: readonly string[]): { names: string[]; wrong: string[]; doubled: string[] } {
  const names: string[] = [], wrong: string[] = [], doubled: string[] = [];
  for (const line of text.split(/[\n\t,;]+/u).map((one) => one.replace(/^\s*\d+[.)]\s*/u, '').replace(/\s+/gu, ' ').trim()).filter(Boolean)) {
    try {
      const name = classroomAlias(line);
      if ([...taken, ...names].some((one) => sameName(one, name))) doubled.push(name);
      else names.push(name);
    } catch {
      wrong.push(line.slice(0, 40));
    }
  }
  return { names, wrong, doubled };
}

const toUrl = (bytes: Uint8Array) => {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '');
};
const fromUrl = (text: string) => Uint8Array.from(atob(text.replace(/-/gu, '+').replace(/_/gu, '/')), (character) => character.charCodeAt(0));
/** More than any work can need. A link must not be able to fill the memory. */
const MOST_BYTES = 64_000;

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = (stream.writable as WritableStream<Uint8Array>).getWriter();
  void writer.write(bytes).catch(() => undefined);
  void writer.close().catch(() => undefined);
  const reader = (stream.readable as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MOST_BYTES) {
      void reader.cancel().catch(() => undefined);
      throw new Error('Too large');
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** Work as the end of an address. The part after # stays in the browser and never reaches our server. */
export async function packWork(work: Work): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(work));
  if (typeof CompressionStream === 'undefined') return `p${toUrl(bytes)}`;
  return `z${toUrl(await through(bytes, new CompressionStream('deflate')))}`;
}
/** Null for a link that was cut off or changed. */
export async function unpackWork(text: string): Promise<Work | null> {
  try {
    if (text.length > MOST_BYTES) return null;
    const bytes = fromUrl(text.slice(1));
    if (text[0] !== 'z' && text[0] !== 'p') return null;
    return readWork(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(text[0] === 'z' ? await through(bytes, new DecompressionStream('deflate')) : bytes)));
  } catch {
    return null;
  }
}

// Capital letters and digits only: a chat app takes signs such as _ and * for bold and italic.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function toLetters(bytes: Uint8Array): string {
  let out = '', bits = 0, held = 0;
  for (const byte of bytes) {
    held = (held << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += LETTERS[(held >>> bits) & 31];
    }
    held &= (1 << bits) - 1;
  }
  return bits ? out + LETTERS[(held << (5 - bits)) & 31] : out;
}
function fromLetters(text: string): Uint8Array {
  const out: number[] = [];
  let bits = 0, held = 0;
  for (const letter of text) {
    held = (held << 5) | LETTERS.indexOf(letter);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((held >>> bits) & 255);
    }
    held &= (1 << bits) - 1;
  }
  return Uint8Array.from(out);
}
/** Finds a code that was cut or changed on the way. It is no seal: whoever can read this can make a code. */
function check(text: string): string {
  let hash = 0x811c9dc5;
  for (const character of text) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  return hash.toString(16).toUpperCase().padStart(8, '0');
}

export function packResult({ id, name, workId, workTitle, at, seconds, wpm, accuracy, mistakes, typed, right, passed }: Attempt): string {
  const body = toLetters(new TextEncoder().encode(JSON.stringify([id, name, workId, workTitle, at, seconds, wpm, accuracy, mistakes, typed, right, passed])));
  return `SPT1-${body}-${check(body)}`;
}
/** Every result in a pasted chat, whatever stands around it. */
export function unpackResults(text: string): { attempts: Attempt[]; broken: number } {
  const attempts: Attempt[] = [];
  let broken = 0;
  for (const [, body, sum] of text.matchAll(/SPT1-([A-Z2-7]*)(?:-([0-9A-F]{8}))?/gu)) {
    let attempt: Attempt | null = null;
    if (sum === check(body)) {
      try {
        const [id, name, workId, workTitle, at, seconds, wpm, accuracy, mistakes, typed, right, passed] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fromLetters(body)));
        attempt = readAttempt({ id, name, workId, workTitle, at, seconds, wpm, accuracy, mistakes, typed, right, passed, sent: true });
      } catch {
        attempt = null;
      }
    }
    if (attempt) attempts.push(attempt);
    else broken += 1;
  }
  return { attempts, broken };
}

const day = (at: number) => new Date(at).toLocaleDateString('en-GB');
const time = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const verdict = (passed: boolean | null) => (passed === null ? '' : passed ? 'Reached' : 'Not yet');

/** A table for Excel. A cell that begins like a formula gets a mark in front, so that Excel does not run it. */
export function resultsCsv(attempts: readonly Attempt[]): string {
  const cell = (value: string | number) => {
    const text = typeof value === 'string' && /^[=+\-@\t\r]/u.test(value) ? `'${value}` : String(value);
    return /[",\r\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
  };
  const rows = attempts.map(({ name, workTitle, at, seconds, wpm, accuracy, mistakes, passed, sent }) => [name, workTitle, day(at), time(at), Math.round(seconds), wpm, accuracy, mistakes, verdict(passed), sent ? 'Sent by the learner' : 'On this computer']);
  return `\uFEFF${[['Learner', 'Work', 'Date', 'Time', 'Seconds', 'Words per minute', 'Accuracy %', 'Mistakes', 'Goal', 'Where'], ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** The best result of each learner, best first. Reaching the goal counts more than speed. */
export function bestOf(attempts: readonly Attempt[]): Array<Attempt & { tests: number }> {
  const best = new Map<string, Attempt & { tests: number }>();
  const better = (one: Attempt, other: Attempt) => Number(one.passed === true) - Number(other.passed === true) || one.wpm - other.wpm || one.accuracy - other.accuracy;
  for (const attempt of attempts) {
    const key = attempt.name.toLocaleLowerCase(), old = best.get(key);
    const tests = (old?.tests ?? 0) + 1;
    best.set(key, old && better(old, attempt) >= 0 ? { ...old, tests } : { ...attempt, tests });
  }
  return [...best.values()].sort((one, other) => better(other, one));
}

const escape = (text: string) => text.replace(/[&<>"']/gu, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
/** A sheet for the notice board or the file of a learner, one page after another. */
export function sheetHtml({ centre, title, work, attempts, missing = [], ranked }: { centre: string; title: string; work: string; attempts: readonly Attempt[]; /** Learners without a result. */ missing?: readonly string[]; ranked: boolean }): string {
  const rows = ranked ? bestOf(attempts) : attempts.map((attempt) => ({ ...attempt, tests: 1 }));
  const head = ranked ? ['No.', 'Learner', 'Tests', 'Best speed (WPM)', 'Accuracy', 'Mistakes', 'Goal', 'Date'] : ['No.', 'Work', 'Speed (WPM)', 'Accuracy', 'Mistakes', 'Goal', 'Date'];
  const body = rows.map((row, index) => [String(index + 1), ...(ranked ? [row.name, String(row.tests)] : [row.workTitle]), row.wpm.toFixed(1), `${row.accuracy.toFixed(1)}%`, String(row.mistakes), verdict(row.passed), day(row.at)]);
  for (const name of missing) body.push(['', name, '0', '', '', '', '', '']);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(title)}</title><style>@page{size:A4;margin:16mm}body{font:14px/1.5 system-ui,"Noto Sans Devanagari","Nirmala UI",sans-serif;color:#141824;margin:0}header{border-bottom:2px solid #283895;padding-bottom:12px;margin-bottom:16px}h1{font-size:24px;margin:0;color:#283895}h2{font-size:18px;margin:4px 0 0}header p,footer{margin:4px 0 0;color:#4a5164}table{width:100%;border-collapse:collapse}th,td{padding:7px 8px;border-bottom:1px solid #d5dae6;text-align:left}th{font-size:12px;color:#4a5164}thead{display:table-header-group}tr{break-inside:avoid}.sign{display:flex;justify-content:space-between;margin-top:56px;break-inside:avoid}.sign span{border-top:1px solid #141824;padding-top:6px;min-width:180px;text-align:center}footer{margin-top:28px;font-size:12px}</style><header>${centre ? `<h1>${escape(centre)}</h1>` : ''}<h2>${escape(title)}</h2><p>${escape(work)} · ${day(Date.now())}</p></header><table><thead><tr>${head.map((label) => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((text) => `<td>${escape(text)}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="sign"><span>Date</span><span>Teacher</span></div><footer>Typing practice with SparowTyping. These are practice results, not an official certificate.</footer></html>`;
}

