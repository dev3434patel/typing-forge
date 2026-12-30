import type { Product } from '@/account/types';
import { listResults, replaceResults, type HindiResultRecord } from '@/components/hindi/history-store';
import type { TutorProgress } from '@/components/hindi/tutor-store';
import type { IndicHistoryEntry } from '@/components/indic/indic-history';

/** Results of both devices, each once, newest first. */
export function togetherResults(here: string, there: string): string {
  const all = [...(JSON.parse(there) as IndicHistoryEntry[]), ...(JSON.parse(here) as IndicHistoryEntry[])];
  return JSON.stringify([...new Map(all.map((entry) => [`${entry.at}|${entry.preset}`, entry])).values()].sort((a, b) => b.at - a.at).slice(0, 50));
}

/** Records of both devices, each once, newest first. */
export function togetherRecords(here: string, there: string): string {
  const all = [...(JSON.parse(there) as HindiResultRecord[]), ...(JSON.parse(here) as HindiResultRecord[])];
  return JSON.stringify([...new Map(all.map((record) => [record.id, record])).values()].sort((a, b) => b.at - a.at));
}

/** The better mark of both devices for each lesson, the higher count for each missed key, and every review word once. */
export function togetherTutor(here: string, there: string): string {
  const a = JSON.parse(here) as Partial<TutorProgress>, b = JSON.parse(there) as Partial<TutorProgress>;
  const highest = (x: TutorProgress['lessons'] = {}, y: TutorProgress['lessons'] = {}) => {
    const out: TutorProgress['lessons'] = {};
    for (const side of [y, x]) for (const [layout, marks] of Object.entries(side)) {
      out[layout] ??= {};
      for (const [name, value] of Object.entries(marks)) out[layout][name] = Math.max(out[layout][name] ?? 0, value);
    }
    return out;
  };
  const review = new Map((b.review ?? []).map((card) => [card.word, card]));
  for (const card of a.review ?? []) if ((review.get(card.word)?.due ?? 0) <= card.due) review.set(card.word, card);
  return JSON.stringify({ lessons: highest(a.lessons, b.lessons), keyErrors: highest(a.keyErrors, b.keyErrors), review: [...review.values()].slice(0, 500) });
}

/**
 * What the optional Sparow account keeps beside this installation's own database, which already holds sessions,
 * preferences, rankings and rooms for whoever is signed in. These parts were kept in the browser only.
 */
export const product: Product = {
  name: 'SparowTyping',
  keeps: { en: 'your typing results, settings and lessons', hi: 'आपके टाइपिंग के नतीजे, सेटिंग और पाठ' },
  desk: () => import('./account-desk'),
  items: [
    {
      name: 'sparowtype-hindi.results',
      merge: togetherRecords,
      what: { en: 'Your Hindi results', hi: 'आपके हिंदी के नतीजे' },
      read: async () => { const all = await listResults(); return all.length ? JSON.stringify(all) : null; },
      write: async (raw) => {
        await replaceResults(raw === null ? [] : JSON.parse(raw) as HindiResultRecord[]);
      },
    },
    { name: 'sparowtype.hindi.tutor.v1', merge: togetherTutor, what: { en: 'Your Hindi lessons', hi: 'आपके हिंदी के पाठ' } },
    { name: 'sparowtype.indic-results.v1', merge: togetherResults, what: { en: 'Your results in other Indian languages', hi: 'दूसरी भारतीय भाषाओं के आपके नतीजे' } },
    { name: 'sparowtype.hindi.setup.v1', minor: true },
    { name: 'sparowtype.hindi.tutor.layout', minor: true },
    // Every page begins in English, so only another language was chosen by somebody.
    { name: 'sparowtype.ui-locale.v1', minor: true, mine: (raw) => raw !== 'en' },
  ],
  // Kept on this device only: records from before the present games, and the reminder.
  local: /^sparowtype\.(arcade|reminders)\.v1:/,
};
