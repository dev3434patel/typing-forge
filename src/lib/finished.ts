import { WORK_DONE } from '@/lib/ads/work-time';

/** What the history of a signed-in visitor may say about a finished piece of work. Never a passage or what was typed. */
export interface Work {
  kind: 'test' | 'lesson' | 'exam' | 'indic' | 'game' | 'certificate' | 'chart';
  name: string;
  /** For somebody who uses the site in Hindi. */
  nameHi?: string;
  wpm?: number | null;
  /** In percent. */
  accuracy?: number | null;
  passed?: boolean | null;
  score?: number;
  /** An address of this site, where that is not the page itself. */
  open?: string;
}

/** Tells the page that something is finished: the ads may come back, and the history may get a line. */
export const finished = (how: 'make' | 'download' | 'print' | 'share', more?: Work) => {
  window.dispatchEvent(new CustomEvent(WORK_DONE, { detail: more && { how, more } }));
};

const told = new Set<string>();
/** The same for one session, whose line comes only once however often its results are opened. */
export const finishedSession = (id: string, work: Work) => {
  finished('make', told.has(id) ? undefined : work);
  told.add(id);
};
