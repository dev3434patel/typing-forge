import { PASSAGE_STYLES, pickPassages, type BankPassage, type BuiltPassage, type PassageChoice, type PassageStyle } from './model';

/**
 * Loads one style of the passage bank on demand (about 40 KB gzipped each), so the test page does not
 * download all 300 passages. "Any style" picks one style from the seed, so a seed always gives the same text.
 */
const LOADERS: Record<PassageStyle, () => Promise<{ default: unknown }>> = {
  administrative: () => import('./administrative.json'),
  legal: () => import('./legal.json'),
  general: () => import('./general.json'),
  banking: () => import('./banking.json'),
  'current-affairs': () => import('./current-affairs.json'),
};

const cache = new Map<PassageStyle, Promise<BankPassage[]>>();

export function loadStyle(style: PassageStyle): Promise<BankPassage[]> {
  let pending = cache.get(style);
  if (!pending) {
    pending = LOADERS[style]().then((module) => module.default as BankPassage[]);
    pending.catch(() => cache.delete(style));
    cache.set(style, pending);
  }
  return pending;
}

export function styleForChoice(choice: PassageChoice): PassageStyle {
  if (choice.style && choice.style !== 'any') return choice.style;
  return PASSAGE_STYLES[Math.abs(choice.seed) % PASSAGE_STYLES.length].id;
}

export async function loadBankPassage(choice: PassageChoice): Promise<BuiltPassage> {
  const style = styleForChoice(choice);
  return pickPassages(await loadStyle(style), { ...choice, style });
}
