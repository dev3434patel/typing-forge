import { replaceResults } from './history-store';

/** Hindi and Indian language results and the Hindi lesson progress of this browser. */
export async function clearExamResults(): Promise<void> {
  await replaceResults([]);
  for (const key of ['sparowtype.hindi.tutor.v1', 'sparowtype.indic-results.v1']) localStorage.removeItem(key);
}
