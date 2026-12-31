import { LocalClassroomAdapter } from './local-adapter';
import { classroomAlias } from './model';
import { addAttempt, isTitle, MOST_WORK, newMember, readAttempt, readWork, sameName, type Attempt, type Work } from './practice';

/** The work and the results of one class. */
export interface Room {
  /** The name of the coaching centre or school, for the printed sheets. */
  centre: string;
  works: Work[];
  /** Newest first. */
  attempts: Attempt[];
  /** Codes of older results that left the list. A chat that is pasted again must not count them twice. */
  past: string[];
}
interface Stored {
  version: 1;
  rooms: Record<string, Room>;
}
type Disk = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Beside the class list, which keeps its own key and stays readable for older versions of this site. */
export const practiceKey = (owner: string) => `sparowtype:class-practice:v1:${encodeURIComponent(owner)}`;
/** Older results leave the list, but stay in the totals of the learner. */
export const MOST_ATTEMPTS = 60;
const MOST_PAST = 10_000;
export const PRACTICE_EVENT = 'sparowtype:class-practice';

const EMPTY: Room = { centre: '', works: [], attempts: [], past: [] };
/** For a browser that keeps nothing. */
const memory = new Map<string, string>();
const diskOf = (disk?: Disk | null): Disk | null => {
  if (disk !== undefined) return disk;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function readRoom(value: unknown): Room {
  const room = (value ?? {}) as Partial<Room>;
  const list = <T>(items: unknown, read: (item: unknown) => T | null) => (Array.isArray(items) ? items.map(read).filter((item): item is T => item !== null) : []);
  return { centre: isTitle(room.centre) ? room.centre : '', works: list(room.works, readWork).slice(0, MOST_WORK), attempts: list(room.attempts, readAttempt), past: list(room.past, (id) => (typeof id === 'string' && id.length <= 40 ? id : null)).slice(-MOST_PAST) };
}

function load(owner: string, disk: Disk | null): Stored {
  const key = practiceKey(owner);
  let raw: string | null = null;
  try {
    raw = disk?.getItem(key) ?? null;
  } catch {
    raw = null;
  }
  raw = memory.get(key) ?? raw;
  if (!raw) return { version: 1, rooms: {} };
  let data: Stored;
  try {
    data = JSON.parse(raw) as Stored;
  } catch {
    throw new Error('The saved results of this device could not be read. They were left as they are.');
  }
  if (data?.version !== 1 || !data.rooms || typeof data.rooms !== 'object') throw new Error('The saved results of this device could not be read. They were left as they are.');
  return { version: 1, rooms: Object.fromEntries(Object.entries(data.rooms).map(([id, room]) => [id, readRoom(room)])) };
}

export const roomOf = (owner: string, classId: string, disk?: Disk | null): Room => load(owner, diskOf(disk)).rooms[classId] ?? structuredClone(EMPTY);

/** Changes one class. The newest state is read first, so two open tabs do not undo each other's work. */
export function changeRoom(owner: string, classId: string, change: (room: Room) => Room | null, disk?: Disk | null): void {
  const storage = diskOf(disk), key = practiceKey(owner), all = load(owner, storage);
  const next = change(all.rooms[classId] ?? structuredClone(EMPTY));
  if (next) all.rooms[classId] = next;
  else delete all.rooms[classId];
  const text = JSON.stringify(all);
  try {
    if (!storage) throw new Error('No storage');
    storage.setItem(key, text);
    memory.delete(key);
  } catch {
    // A full browser: the class goes on, and the page asks for a class file.
    memory.set(key, text);
  }
  globalThis.dispatchEvent?.(new Event(PRACTICE_EVENT));
}
/** The results are only in this open page. */
export const isUnsaved = (owner: string) => memory.has(practiceKey(owner));

export function clearPractice(owner: string, disk?: Disk | null): void {
  memory.delete(practiceKey(owner));
  diskOf(disk)?.removeItem(practiceKey(owner));
  globalThis.dispatchEvent?.(new Event(PRACTICE_EVENT));
}

export interface Recorded {
  added: Attempt[];
  /** Names that were not in the list before. */
  joined: string[];
  /** Results that are in the class already. */
  known: number;
}

/** Puts finished tests into a class: into the results, and into the totals of each learner. */
export function record(owner: string, classId: string, attempts: readonly Attempt[], disk?: Disk | null): Recorded {
  const adapter = new LocalClassroomAdapter(owner, disk);
  const room = adapter.snapshot().classes.find(({ id }) => id === classId);
  if (!room) throw new Error('This class is no longer here. Load the page again.');
  const before = roomOf(owner, classId, disk);
  const seen = new Set([...before.past, ...before.attempts.map(({ id }) => id)]);
  const members = [...room.members] as Parameters<typeof addAttempt>[0][];
  const added: Attempt[] = [], joined: string[] = [];
  let known = 0;
  for (const attempt of attempts) {
    if (seen.has(attempt.id)) {
      known += 1;
      continue;
    }
    seen.add(attempt.id);
    let at = members.findIndex(({ alias }) => sameName(alias, attempt.name));
    if (at < 0) {
      members.push(newMember(attempt.name));
      joined.push(attempt.name);
      at = members.length - 1;
    }
    members[at] = addAttempt(members[at], attempt);
    added.push({ ...attempt, name: members[at].alias });
  }
  if (!added.length) return { added, joined, known };
  // The list is checked as a whole. When it refuses, no result was written yet.
  adapter.replaceMembers(classId, members);
  changeRoom(
    owner,
    classId,
    (old) => {
      const count = new Map<string, number>();
      const all = [...added, ...old.attempts].sort((one, other) => other.at - one.at);
      const attempts = all.filter(({ name }) => {
        const key = name.toLocaleLowerCase(), number = (count.get(key) ?? 0) + 1;
        count.set(key, number);
        return number <= MOST_ATTEMPTS;
      });
      const kept = new Set(attempts.map(({ id }) => id));
      const gone = all.filter(({ id, sent }) => sent && !kept.has(id)).map(({ id }) => id);
      return { ...old, attempts, past: [...old.past, ...gone].slice(-MOST_PAST) };
    },
    disk,
  );
  return { added, joined, known };
}

/** The results follow a learner who was renamed, and go with one who was removed. */
export function renameLearner(owner: string, classId: string, from: string, to: string | null, disk?: Disk | null): void {
  const name = to === null ? null : classroomAlias(to);
  changeRoom(owner, classId, (room) => ({ ...room, attempts: room.attempts.flatMap((attempt) => (!sameName(attempt.name, from) ? [attempt] : name === null ? [] : [{ ...attempt, name }])) }), disk);
}
