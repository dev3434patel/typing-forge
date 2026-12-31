import { useState } from 'react';
import { HINDI_EXAM_PRESETS, HINDI_LAYOUTS, layoutsForPreset } from '@/components/hindi/setup-model';
import type { Classroom } from '@/domain/classroom/model';
import { bestOf, isTitle, LONGEST_TEXT, MOST_WORK, packWork, readNames, readWork, resultsCsv, sameName, sheetHtml, unpackResults, type Work } from '@/domain/classroom/practice';
import { changeRoom, record, type Room } from '@/domain/classroom/practice-store';
import { workFacts } from './work-facts';

interface Props {
  owner: string;
  room: Classroom;
  practice: Room;
  onNames: (names: string[], note: string) => void;
  onOpen: () => void;
  onNotice: (text: string) => void;
}
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const save = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const fileName = (title: string) => title.trim().replace(/[\\/:*?"<>|\s]+/gu, '-').replace(/^-|-$/gu, '') || 'class';
const LINK_LIMIT = 8000;

/** Work, results and printed sheets of a class on this device. */
export function ClassPractice({ owner, room, practice, onNames, onOpen, onNotice }: Props) {
  const [names, setNames] = useState(''), [codes, setCodes] = useState(''), [filter, setFilter] = useState(''), [link, setLink] = useState<{ id: string; url: string } | null>(null);
  const attempt = (action: () => void) => { try { action(); } catch (error) { onNotice(error instanceof Error ? error.message : 'This could not be saved.'); } };
  const { works, centre } = practice;
  const known = [...works, ...practice.attempts.filter(({ workId }, index, all) => !works.some(({ id }) => id === workId) && all.findIndex((one) => one.workId === workId) === index).map(({ workId, workTitle }) => ({ id: workId, title: workTitle }))];
  const chosen = known.find(({ id }) => id === filter);
  const shown = chosen ? practice.attempts.filter(({ workId }) => workId === chosen.id) : practice.attempts;

  const addNames = () => {
    const { names: found, wrong, doubled } = readNames(names, room.members.map(({ alias }) => alias));
    const left = [doubled.length && `Already in the list: ${doubled.join(', ')}.`, wrong.length && `Not a usable name: ${wrong.join(', ')}.`].filter(Boolean).join(' ');
    if (!found.length) { onNotice(left || 'Write at least one name.'); return; }
    onNames(found, `${plural(found.length, 'learner')} added. ${left}`.trim());
    setNames('');
  };
  const addCodes = () => attempt(() => {
    const { attempts, broken } = unpackResults(codes);
    const cut = broken ? ` ${plural(broken, 'code')} cut off or changed: ask for ${broken === 1 ? 'it' : 'them'} again.` : '';
    if (!attempts.length) { onNotice(broken ? cut.trim() : 'There is no result code in this text. A code begins with SPT1.'); return; }
    const { added, joined, known: before } = record(owner, room.id, attempts);
    onNotice(`${plural(added.length, 'result')} added.${before ? ` ${plural(before, 'result')} had been added before.` : ''}${joined.length ? ` New in the list: ${joined.join(', ')}.` : ''}${cut}`);
    setCodes('');
  });
  const copyLink = async (work: Work) => {
    const url = `${new URL(`${import.meta.env.BASE_URL}classroom`, window.location.origin).href}#work=${await packWork(work)}`;
    if (url.length > LINK_LIMIT) { onNotice('This passage is too long for a link. Shorten it, or use the shared computer.'); return; }
    setLink({ id: work.id, url });
    try { await navigator.clipboard.writeText(url); onNotice(`The link for “${work.title}” is copied. Send it to your learners.`); } catch { onNotice('Copy the link from the box below the work.'); }
  };
  const removeWork = (work: Work) => window.confirm(`Take “${work.title}” off the list? Results that are in the class stay.`) && attempt(() => changeRoom(owner, room.id, (old) => ({ ...old, works: old.works.filter(({ id }) => id !== work.id) })));
  const print = (name?: string) => {
    const own = name ? practice.attempts.filter((one) => sameName(one.name, name)) : shown;
    const page = window.open('', '_blank');
    if (!page) { onNotice('Allow the print window for this site, then try again.'); return; }
    page.opener = null;
    page.document.write(sheetHtml({ centre, title: name ? `${name}, ${room.title}` : room.title, work: name ? 'All results' : chosen?.title ?? 'All work', attempts: own, ranked: !name, missing: name ? [] : room.members.map(({ alias }) => alias).filter((alias) => !own.some((one) => sameName(one.name, alias))) }));
    page.document.close(); page.focus(); page.print();
  };

  return <div className="space-y-5 border-t border-border pt-5">
    <details open={!room.members.length}><summary className="min-h-11 cursor-pointer py-2.5 text-sm font-medium">Add names</summary><form className="mt-2 space-y-3" onSubmit={(event) => { event.preventDefault(); addNames(); }}><label className="block text-sm">Names of the learners, one in each line<textarea className="forge-input mt-2 min-h-28" value={names} onChange={(event) => setNames(event.target.value)} placeholder={'Asha\nRavi'} /></label><p className="text-xs text-muted-foreground">You can paste a column from Excel. First names or nicknames are enough.</p><button className="forge-button-secondary" disabled={!names.trim()}>Add names</button></form></details>

    <section aria-label={`Work for ${room.title}`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-medium">Work for the class</h3><button type="button" className="forge-button" disabled={!works.length || !room.members.length} onClick={onOpen}>Let learners type here</button></div>
      <p className="text-sm text-muted-foreground">On a shared computer each learner picks a name, types and hands over. For other computers, send the link of the work.</p>
      {works.length > 0 && <ul className="divide-y divide-border rounded-lg border border-border">{works.map((work) => <li key={work.id} className="space-y-3 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{work.title}</p><p className="text-sm text-muted-foreground">{workFacts(work, 'en')}{work.text && ' · own passage'}</p></div><div className="flex flex-wrap gap-2"><button type="button" className="forge-button-secondary" aria-label={`Copy link: ${work.title}`} onClick={() => void copyLink(work)}>Copy link</button><button type="button" className="forge-button-secondary" aria-label={`Take off: ${work.title}`} onClick={() => removeWork(work)}>Take off</button></div></div>{link?.id === work.id && <input className="forge-input font-mono text-xs" readOnly value={link.url} aria-label={`Link for ${work.title}`} onFocus={(event) => event.target.select()} />}</li>)}</ul>}
      {works.length < MOST_WORK && <WorkForm key={works.length} onSave={(work) => attempt(() => { changeRoom(owner, room.id, (old) => ({ ...old, works: [...old.works, work] })); onNotice(`“${work.title}” is ready.`); })} />}
    </section>

    <details><summary className="min-h-11 cursor-pointer py-2.5 text-sm font-medium">Add results that learners sent</summary><form className="mt-2 space-y-3" onSubmit={(event) => { event.preventDefault(); addCodes(); }}><label className="block text-sm">Paste the codes, or the whole chat with them<textarea className="forge-input mt-2 min-h-28 font-mono text-xs" value={codes} onChange={(event) => setCodes(event.target.value)} /></label><p className="text-xs text-muted-foreground">A code shows a result, not who typed it. For an exam that counts, let learners type in front of you.</p><button className="forge-button-secondary" disabled={!codes.trim()}>Add results</button></form></details>

    {practice.attempts.length > 0 && <section aria-label={`Results of ${room.title}`} className="space-y-3">
      <h3 className="font-medium">Results</h3>
      <div className="flex flex-wrap items-end gap-3"><label className="text-sm">Work<select className="forge-input mt-2" value={chosen ? filter : ''} onChange={(event) => setFilter(event.target.value)}><option value="">All work</option>{known.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}</select></label><CentreName key={centre} value={centre} onSave={(value) => attempt(() => changeRoom(owner, room.id, (old) => ({ ...old, centre: value })))} /><button type="button" className="forge-button-secondary" onClick={() => print()}>Print result sheet</button><button type="button" className="forge-button-secondary" onClick={() => save(resultsCsv(shown), `sparowtyping-results-${fileName(room.title)}.csv`)}>Save for Excel</button></div>
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`Best results of ${room.title}`}><table className="w-full text-left text-sm"><caption className="sr-only">Best result of each learner</caption><thead><tr>{['Learner', 'Tests', 'Best speed', 'Accuracy', 'Mistakes', 'Goal', 'Last test', ''].map((label, index) => <th key={index} scope="col" className="whitespace-nowrap p-3">{label || <span className="sr-only">Print</span>}</th>)}</tr></thead><tbody>{bestOf(shown).map((row) => <tr key={row.name}><th scope="row" className="p-3">{row.name}</th><td className="p-3">{row.tests}</td><td className="whitespace-nowrap p-3">{row.wpm.toFixed(1)} WPM</td><td className="p-3">{row.accuracy.toFixed(1)}%</td><td className="p-3">{row.mistakes}</td><td className="whitespace-nowrap p-3">{row.passed === null ? '' : row.passed ? 'Reached' : 'Not yet'}</td><td className="whitespace-nowrap p-3">{new Date(shown.find((one) => sameName(one.name, row.name))!.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td className="p-2"><button type="button" className="forge-button-secondary whitespace-nowrap" aria-label={`Print all results: ${row.name}`} onClick={() => print(row.name)}>Print all</button></td></tr>)}</tbody></table></div>
      <p className="text-xs text-muted-foreground">Mistakes are wrong words in Hindi and wrong letters in English. Practice results, not an official certificate.</p>
    </section>}
  </div>;
}

/** Kept when the field is left. */
function CentreName({ value, onSave }: { value: string; onSave: (value: string) => void }) {
  const [text, setText] = useState(value);
  const done = () => { const next = text.replace(/\s+/gu, ' ').trim(); if (next !== value && (next === '' || isTitle(next))) onSave(next); };
  return <label className="grow text-sm">Name of the centre, for the print<input className="forge-input mt-2" value={text} maxLength={80} onChange={(event) => setText(event.target.value)} onBlur={done} onKeyDown={(event) => event.key === 'Enter' && done()} /></label>;
}

const START = { title: '', language: 'hi' as Work['language'], preset: 'custom', minutes: '10', layout: 'remington-gail', backspace: true, text: '', wpm: '', accuracy: '' };
function WorkForm({ onSave }: { onSave: (work: Work) => void }) {
  const [values, setValues] = useState(START), [error, setError] = useState('');
  const set = (patch: Partial<typeof START>) => setValues((old) => ({ ...old, ...patch }));
  const hindi = values.language === 'hi';
  const exam = hindi ? HINDI_EXAM_PRESETS.find(({ id }) => id === values.preset) : undefined;
  const layouts = exam ? layoutsForPreset(exam) : HINDI_LAYOUTS;
  const layout = layouts.some(({ id }) => id === values.layout) ? values.layout : layouts[0].id;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const title = values.title.replace(/\s+/gu, ' ').trim(), number = (text: string) => (text ? Number(text) : null);
    if (!isTitle(title)) { setError('Give the work a name of 2 to 80 letters, without < and >.'); return; }
    if (values.text.length > LONGEST_TEXT) { setError(`The passage has ${values.text.length} letters. There is room for ${LONGEST_TEXT}.`); return; }
    if (hindi && values.text.trim() && !/[\u0900-\u097F]/u.test(values.text)) { setError('This passage is not in Hindi letters (Unicode). Text in Kruti Dev has to be converted first, at sparowconverter.com.'); return; }
    const work = readWork({ id: crypto.randomUUID(), title, language: values.language, preset: exam?.id ?? 'custom', minutes: exam?.durationMinutes ?? Number(values.minutes), layout: hindi ? layout : '', backspace: exam?.backspaceAllowed ?? (hindi ? values.backspace : true), seed: Math.floor(Math.random() * 2 ** 31), text: values.text.trim() || null, wpm: exam ? null : number(values.wpm), accuracy: exam ? null : number(values.accuracy) });
    if (!work) { setError('One of the numbers is not possible.'); return; }
    setError(''); onSave(work);
  };
  return <details><summary className="min-h-11 cursor-pointer py-2.5 text-sm">Add work</summary><form className="mt-2 space-y-4" onSubmit={submit}>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm">Name of the work<input className="forge-input mt-2" value={values.title} onChange={(event) => set({ title: event.target.value })} maxLength={80} required placeholder="Monday test" /></label>
      <label className="text-sm">Language<select className="forge-input mt-2" value={values.language} onChange={(event) => set({ language: event.target.value as Work['language'] })}><option value="hi">Hindi</option><option value="en">English</option></select></label>
      {hindi && <label className="text-sm">Pattern<select className="forge-input mt-2" value={exam?.id ?? 'custom'} onChange={(event) => set({ preset: event.target.value })}><option value="custom">Your own time and goal</option>{HINDI_EXAM_PRESETS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
      {hindi && <label className="text-sm">Keyboard<select className="forge-input mt-2" value={layout} onChange={(event) => set({ layout: event.target.value })}>{layouts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>}
      {!exam && <><label className="text-sm">Minutes<input className="forge-input mt-2" type="number" min={1} max={60} step={1} required value={values.minutes} onChange={(event) => set({ minutes: event.target.value })} /></label>
        <label className="text-sm">Goal: words per minute (optional)<input className="forge-input mt-2" type="number" min={1} max={200} step={1} value={values.wpm} onChange={(event) => set({ wpm: event.target.value })} /></label>
        <label className="text-sm">Goal: accuracy in percent (optional)<input className="forge-input mt-2" type="number" min={1} max={100} step={1} value={values.accuracy} onChange={(event) => set({ accuracy: event.target.value })} /></label></>}
    </div>
    {exam ? <p className="text-xs text-muted-foreground">{exam.summary}. Time, pass mark and backspace follow this pattern. Check the notice of your exam.</p> : hindi && <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={values.backspace} onChange={(event) => set({ backspace: event.target.checked })} /> Allow Backspace</label>}
    <label className="block text-sm">Your own passage (optional)<textarea className="forge-input mt-2 min-h-28" lang={values.language} value={values.text} onChange={(event) => set({ text: event.target.value })} /></label>
    <p className="text-xs text-muted-foreground">Leave it empty for one of our passages, the same for every learner. A short passage begins again until the time is over.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <button className="forge-button-secondary">Add work</button>
  </form></details>;
}
