import { getContentPack } from '@/lib/content-packs';
import type { Badge, KeysEntry } from '@/domain/progression';

/* The words of the progress page. The texts in the domain files are part of saved profiles and of the PHP server, so they stay. */
const BADGE_TASK: Record<string, string> = {
  'characters-bronze': 'Type 1,000 letters right.', 'characters-silver': 'Type 10,000 letters right.', 'characters-gold': 'Type 100,000 letters right.',
  'accuracy-bronze': 'Type 100 letters in one test, at least 98% of them right.', 'streak-silver': 'Practise on seven days in a row.', 'streak-gold': 'Practise on 30 days in a row.',
};
export const badgeTask = (badge: Badge) => BADGE_TASK[badge.id] ?? badge.instruction;

const REASON: Record<string, string> = { 'Quest completed': 'Goal reached', 'Qualified lesson': 'Lesson passed', 'Verified race win': 'Race won', 'Arcade practice': 'Typing game' };
export const keysReason = (entry: KeysEntry) => REASON[entry.reason] ?? entry.reason.replace(/^(\d+)-day milestone$/, '$1 days in a row');

/** "en|qwerty|keyboard|prose", with the parts that differ from the usual ones named. */
export function kindOfPractice(scope: string): string {
  const [language, layout, input, text] = scope.split('|');
  const label = language === 'en' ? 'English' : getContentPack(language).label;
  return [label, layout && layout !== 'qwerty' ? `${layout} keyboard` : '', input === 'virtual' ? 'keys on the screen' : input === 'composition' ? 'phone or IME typing' : '', text === 'code' ? 'program code' : ''].filter(Boolean).join(', ');
}
export const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
