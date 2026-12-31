import { useEffect, useRef, useState } from 'react';
import type { Classroom } from '@/domain/classroom/model';
import { sameName, type Attempt, type Outcome, type Work } from '@/domain/classroom/practice';
import { record, roomOf } from '@/domain/classroom/practice-store';
import { LocaleSwitch, OutcomeCard } from './LearnerParts';
import { PracticeRun } from './PracticeRun';
import { firstLocale, say } from './words';
import { workFacts } from './work-facts';

/** One computer for a whole class: a learner picks a name, types, and hands over to the next one. */
export function LearnerDesk({ owner, room, onTeacher }: { owner: string; room: Classroom; onTeacher: () => void }) {
  const [locale, setLocale] = useState(firstLocale);
  const [name, setName] = useState(''), [work, setWork] = useState<Work | null>(null), [turn, setTurn] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null), [error, setError] = useState('');
  const { works, attempts } = roomOf(owner, room.id);
  const heading = useRef<HTMLHeadingElement>(null);
  const place = `${name}/${work?.id ?? ''}/${outcome ? 'end' : ''}`;
  const typing = work !== null && !outcome;
  useEffect(() => { if (!typing) heading.current?.focus({ preventScroll: true }); }, [place, typing]);
  const next = () => { setName(''); setWork(null); setOutcome(null); setError(''); };
  const done = (result: Outcome) => {
    const attempt: Attempt = { ...result, id: crypto.randomUUID(), name, sent: false };
    try { record(owner, room.id, [attempt]); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : 'The result could not be saved.'); }
    setOutcome(result);
  };
  const start = (next: Work) => { setWork(next); setOutcome(null); setTurn((value) => value + 1); };
  if (work && !outcome) return <PracticeRun key={turn} work={work} name={name} locale={locale} onDone={done} onQuit={() => setWork(null)} />;
  return <section className="space-y-5" aria-label={room.title}>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">{room.title}</p><h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold outline-none">{outcome ? work!.title : name ? `${say('hello', locale)}, ${name}` : say('who', locale)}</h1></div><div className="flex flex-wrap gap-2"><LocaleSwitch locale={locale} onChange={setLocale} />{!name && <button type="button" className="forge-button-secondary" onClick={onTeacher}>Teacher’s page</button>}</div></div>
    {!name ? <>
      <p className="text-sm text-muted-foreground">{say('whoAbout', locale)}</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[...room.members].sort((one, other) => one.alias.localeCompare(other.alias)).map(({ id, alias }) => <li key={id}><button type="button" className="forge-button-secondary min-h-14 w-full justify-start text-left text-base" onClick={() => setName(alias)}>{alias}</button></li>)}</ul>
    </> : outcome ? <div className="panel space-y-5 p-5">
      <OutcomeCard outcome={outcome} locale={locale} />
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <p role="status" className="text-sm text-muted-foreground">{say('saved', locale)}</p>}
      <div className="flex flex-wrap gap-3"><button type="button" className="forge-button" onClick={next}>{say('next', locale)}</button><button type="button" className="forge-button-secondary" onClick={() => start(work!)}>{say('again', locale)}</button>{works.length > 1 && <button type="button" className="forge-button-secondary" onClick={() => { setWork(null); setOutcome(null); }}>{say('other', locale)}</button>}</div>
    </div> : <>
      <p className="text-sm text-muted-foreground">{say('pick', locale)}. {say('begin', locale)}</p>
      <ul className="space-y-3">{works.map((one) => { const count = attempts.filter((attempt) => attempt.workId === one.id && sameName(attempt.name, name)).length; return <li key={one.id} className="panel flex flex-wrap items-center justify-between gap-4 p-4"><div><h2 className="font-medium">{one.title}</h2><p className="text-sm text-muted-foreground">{workFacts(one, locale)}{count > 0 && ` · ${locale === 'hi' ? `${count} ${say('times', locale)}` : `${say('times', locale)} ${count} ${count === 1 ? 'time' : 'times'}`}`}</p></div><button type="button" className="forge-button" aria-label={`${say('start', locale)}: ${one.title}`} onClick={() => start(one)}>{say('start', locale)}</button></li>; })}</ul>
      <button type="button" className="forge-button-secondary" onClick={next}>{say('notYou', locale)}</button>
    </>}
  </section>;
}
