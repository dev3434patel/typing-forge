import type { Work } from '@/domain/classroom/practice';
import { getLayout } from '@/domain/indic/layouts';
import { getPreset } from '@/domain/indic/presets';
import { layoutName, passMark, presetName } from '@/components/hindi/labels';
import { say, type Locale } from './words';

/** "Hindi, Remington (GAIL), 10 minutes, goal 25 WPM". */
export function workFacts(work: Work, locale: Locale): string {
  const facts = [work.language === 'hi' ? (locale === 'hi' ? 'हिंदी' : 'Hindi') : locale === 'hi' ? 'अंग्रेज़ी' : 'English'];
  if (work.language === 'hi') facts.push(layoutName(getLayout(work.layout), locale));
  facts.push(`${work.minutes} ${say(work.minutes === 1 ? 'minute' : 'minutes', locale)}`);
  if (work.preset !== 'custom') facts.push(presetName(getPreset(work.preset), locale), passMark(getPreset(work.preset), locale));
  const goal = [work.wpm !== null && `${work.wpm} WPM`, work.accuracy !== null && `${work.accuracy}%`].filter(Boolean);
  if (goal.length) facts.push(`${say('goal', locale)} ${goal.join(', ')}`);
  return facts.join(' · ');
}
