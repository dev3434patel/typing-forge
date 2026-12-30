import { replaceResults } from './history-store';

/** Hindi and Indian language results and the Hindi lesson progress of this browser. */
export async function clearExamResults(): Promise<void> {
  // Without a store nothing was kept. With one that does not answer, the results may still be there.
  if (!(await replaceResults([])) && typeof indexedDB !== 'undefined') throw new Error('Your Hindi results could not be deleted. Reload the page and try again.');
  for (const key of ['sparowtype.hindi.tutor.v1', 'sparowtype.indic-results.v1']) localStorage.removeItem(key);
}
