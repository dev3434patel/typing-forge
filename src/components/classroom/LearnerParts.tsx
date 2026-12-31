import type { Outcome } from '@/domain/classroom/practice';
import { say, type Locale } from './words';

export function LocaleSwitch({ locale, onChange }: { locale: Locale; onChange: (locale: Locale) => void }) {
  return <button type="button" className="forge-button-secondary" lang={locale === 'hi' ? 'en' : 'hi'} onClick={() => onChange(locale === 'hi' ? 'en' : 'hi')}>{locale === 'hi' ? 'English' : 'हिंदी'}</button>;
}

export function OutcomeCard({ outcome, locale }: { outcome: Outcome; locale: Locale }) {
  const facts = [
    [say('speed', locale), outcome.wpm.toFixed(1), say('wpm', locale)],
    [say('accuracy', locale), `${outcome.accuracy.toFixed(1)}%`, ''],
    [say('mistakes', locale), String(outcome.mistakes), ''],
    [say('time', locale), `${Math.floor(outcome.seconds / 60)}:${String(Math.floor(outcome.seconds % 60)).padStart(2, '0')}`, ''],
  ];
  return <div className="space-y-4">
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{facts.map(([label, value, unit]) => <div key={label} className="rounded-lg border border-border p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd>{unit && <dd className="text-xs text-muted-foreground">{unit}</dd>}</div>)}</dl>
    {outcome.passed !== null && <p className="font-medium">{say(outcome.passed ? 'goalReached' : 'goalOpen', locale)}</p>}
  </div>;
}
