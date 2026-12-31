import { classroomReport, importClassroomReport, type ClassAggregate, type Classroom } from './model';
import { readRoom, type Room } from './practice-store';

export const LARGEST_FILE = 4_000_000;

/** The class list as before, and beside it the work and the results. Older versions of this site read the list. */
export const classFile = (room: Classroom, { centre, works, attempts, past }: Room) => ({ ...classroomReport(room), practice: { centre, works, attempts, past } });

export function openClassFile(text: string): { members: ClassAggregate[]; practice: Room } {
  if (text.length > LARGEST_FILE) throw new Error('This file is too large for a class list.');
  const { practice, ...list } = JSON.parse(text) as { practice?: unknown };
  return { members: importClassroomReport(JSON.stringify(list)), practice: readRoom(practice) };
}
