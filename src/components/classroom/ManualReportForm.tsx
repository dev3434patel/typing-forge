import { useState } from 'react';
import { classroomAlias, validAggregate, type ClassAggregate } from '@/domain/classroom/model';

const LABELS = { sessions: 'Tests taken', minutes: 'Minutes typed', attempts: 'Letters typed', correct: 'Letters right', wpm: 'Best speed (words per minute)' };
const START = { sessions: '1', minutes: '1', attempts: '100', correct: '98', wpm: '20' };
const LIMIT = { sessions: 1000, minutes: 10000, attempts: 20000000, correct: 20000000, wpm: 1000 };

/** Adds a learner, or with `editing` corrects the numbers of one. */
export function ManualReportForm({ taken, editing, onSave, onCancel }: { /** Names in the list, in small letters. */ taken: readonly string[]; editing?: ClassAggregate; onSave: (report: ClassAggregate) => void; onCancel?: () => void }) {
  const [alias, setAlias] = useState(editing?.alias ?? ''), [error, setError] = useState('');
  const [values, setValues] = useState(editing ? { sessions: String(editing.sessions), minutes: String(Math.round(editing.activeMs / 600) / 100), attempts: String(editing.insertionAttempts), correct: String(editing.correctAttempts), wpm: String(editing.bestWpm) } : START);
  const save = (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    try {
      const name = classroomAlias(alias);
      if (taken.includes(name.toLocaleLowerCase()) && name.toLocaleLowerCase() !== editing?.alias.toLocaleLowerCase()) throw new Error(`${name} is already in the list. Press Edit in that row to change the numbers.`);
      const minutes = Number(values.minutes);
      // Minutes that were not touched keep their exact time.
      const activeMs = editing && minutes === Math.round(editing.activeMs / 600) / 100 ? editing.activeMs : Math.round(minutes * 60000);
      const report: ClassAggregate = { alias: name, sessions: Number(values.sessions), activeMs, insertionAttempts: Number(values.attempts), correctAttempts: Number(values.correct), bestWpm: Number(values.wpm), verification: 'manual-unverified' };
      if (report.correctAttempts > report.insertionAttempts) throw new Error('“Letters right” cannot be more than “Letters typed”.');
      if (!validAggregate(report)) throw new Error('One of the numbers is too large or not a whole number.');
      onSave(report);
      if (!editing) { setAlias(''); setValues(START); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'These numbers cannot be saved.'); }
  };
  const form = <form className="mt-3 space-y-3" onSubmit={save}>
    {!editing && <p className="text-xs text-muted-foreground">Type in the numbers from the learner’s own results. They are marked as entered by hand.</p>}
    <label className="text-sm block">Name or nickname, no email address<input className="forge-input mt-2" value={alias} onChange={event => setAlias(event.target.value)} required minLength={2} maxLength={32} autoComplete="off" /></label>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{(Object.keys(LABELS) as Array<keyof typeof LABELS>).map(key => <label className="text-sm" key={key}>{LABELS[key]}<input className="forge-input mt-2" type="number" min={0} max={LIMIT[key]} step={key === 'minutes' ? '0.01' : key === 'wpm' ? 'any' : '1'} required value={values[key]} onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))} /></label>)}</div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-3"><button className={editing ? 'forge-button' : 'forge-button-secondary'}>{editing ? 'Save changes' : 'Add learner'}</button>{editing && <button type="button" className="forge-button-secondary" onClick={onCancel}>Cancel</button>}</div>
  </form>;
  return editing ? <section aria-label={`Edit ${editing.alias}`} className="border rounded-lg p-4"><h3 className="font-medium">Edit {editing.alias}</h3>{form}</section>
    : <details><summary className="min-h-11 py-2.5 cursor-pointer text-sm font-medium">Add numbers by hand</summary>{form}</details>;
}
