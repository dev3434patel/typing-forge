import { useEffect, useState } from 'react';
import { classroomAlias } from '@/domain/classroom/model';
import { packResult, unpackWork, type Attempt, type Outcome, type Work } from '@/domain/classroom/practice';
import { LocaleSwitch, OutcomeCard } from './LearnerParts';
import { PracticeRun } from './PracticeRun';
import { firstLocale, say } from './words';
import { workFacts } from './work-facts';

/** What a learner sees who opened the link of a teacher at home or on another computer of the centre. */
export function LinkedWork({ code }: { code: string }) {
  const [locale, setLocale] = useState(firstLocale);
  const [work, setWork] = useState<Work | null | undefined>(undefined);
  const [name, setName] = useState(''), [error, setError] = useState(''), [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>(null), [told, setTold] = useState('');
  useEffect(() => {
    let current = true;
    setWork(undefined); setAttempt(null); setRunning(false);
    void unpackWork(code).then((found) => current && setWork(found));
    return () => { current = false; };
  }, [code]);
  if (work === undefined) return <p className="panel p-5 text-sm" role="status">…</p>;
  if (work === null) return <div className="panel space-y-3 p-5"><h1 className="text-2xl font-semibold">{say('fromTeacher', locale)}</h1><p role="alert">{say('broken', locale)}</p></div>;
  const start = (event: React.FormEvent) => {
    event.preventDefault();
    try { setName(classroomAlias(name)); setError(''); setAttempt(null); setRunning(true); } catch { setError(say('nameWrong', locale)); }
  };
  const done = (outcome: Outcome) => { setAttempt({ ...outcome, id: crypto.randomUUID(), name, sent: true }); setTold(''); setRunning(false); };
  if (running) return <PracticeRun work={work} name={name} locale={locale} onDone={done} onQuit={() => setRunning(false)} />;
  const result = attempt && packResult(attempt);
  const copy = () => void navigator.clipboard.writeText(result!).then(() => setTold(say('copied', locale)), () => setTold(say('copyFailed', locale)));
  return <section className="panel space-y-5 p-5 sm:p-7" aria-label={work.title}>
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">{say('fromTeacher', locale)}</p><h1 className="text-3xl font-semibold">{work.title}</h1><p className="mt-2 text-sm text-muted-foreground">{workFacts(work, locale)}</p></div><LocaleSwitch locale={locale} onChange={setLocale} /></div>
    {attempt ? <>
      <OutcomeCard outcome={attempt} locale={locale} />
      <div className="space-y-3"><h2 className="text-xl font-medium">{say('send', locale)}</h2><p className="text-sm text-muted-foreground">{say('sendAbout', locale)}</p>
        <textarea className="forge-input min-h-24 font-mono text-xs" readOnly value={result!} aria-label={say('send', locale)} onFocus={(event) => event.target.select()} />
        <div className="flex flex-wrap gap-3">{'share' in navigator && <button type="button" className="forge-button" onClick={() => void navigator.share({ text: `${say('message', locale)}: ${work.title}\n${result}` }).catch(() => undefined)}>{say('share', locale)}</button>}<button type="button" className={'share' in navigator ? 'forge-button-secondary' : 'forge-button'} onClick={copy}>{say('copy', locale)}</button><button type="button" className="forge-button-secondary" onClick={() => setRunning(true)}>{say('again', locale)}</button></div>
        <p role="status" className="text-sm">{told}</p></div>
    </> : <form className="space-y-4" onSubmit={start}>
      <label className="block max-w-md text-sm">{say('yourName', locale)}<input className="forge-input mt-2" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={32} autoComplete="off" /></label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-sm text-muted-foreground">{say('begin', locale)} {say('keyboard', locale)} {say('noServer', locale)}</p>
      <button className="forge-button">{say('start', locale)}</button>
    </form>}
  </section>;
}
