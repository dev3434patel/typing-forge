import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { TypingArea } from '@/components/typing/TypingArea';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest, isBackendConfigured } from '@/services/php-api';
import type { SessionConfig, SessionResult } from '@/lib/typing-core/types';
import { LocalClassroomAdapter, classroomStorageKey, CLASSROOM_CLEAR_EVENT, forgetClassroomMemory } from '@/domain/classroom/local-adapter';
import { aggregateAccuracy, type Classroom, type ClassAggregate } from '@/domain/classroom/model';
import { downloadCertificate, printCertificate } from '@/domain/classroom/certificate';
import { ManualReportForm } from '@/components/classroom/ManualReportForm';
import { ClassPractice } from '@/components/classroom/ClassPractice';
import { LearnerDesk } from '@/components/classroom/LearnerDesk';
import { LinkedWork } from '@/components/classroom/LinkedWork';
import { newMember } from '@/domain/classroom/practice';
import { changeRoom, isUnsaved, practiceKey, PRACTICE_EVENT, renameLearner, roomOf, type Room } from '@/domain/classroom/practice-store';
import { classFile, LARGEST_FILE, openClassFile } from '@/domain/classroom/class-file';
import { refreshTeacherProgress } from '@/domain/classroom/refresh';

interface Student { classId: string; classTitle: string; memberId: string; alias: string; configuration: SessionConfig }
const download = (data: unknown, name: string) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `sparowtyping-class-${name.trim().replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-|-$/g, '') || 'report'}.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const NO_PRACTICE: Room = { centre: '', works: [], attempts: [], past: [] };
/** A link from a teacher opens the work itself, without the list of the classes on this device. */
export default function ClassroomPage() {
  const { hash } = useLocation();
  if (hash.startsWith('#work=')) return <div className="forge-shell"><Header /><main id="main-content" className="forge-main space-y-6"><LinkedWork code={hash.slice(6)} /></main><Footer /></div>;
  return <TeacherPage />;
}
function TeacherPage() {
  const { hash } = useLocation(), navigate = useNavigate();
  const { user } = useAuth(), owner = user?.id ?? 'guest';
  const [mode, setMode] = useState<'local' | 'server'>('local');
  const [localRevision, setLocalRevision] = useState(0);
  const local = useMemo(() => {
    // A storage/clear event deliberately invalidates the owner-scoped adapter.
    void localRevision;
    return new LocalClassroomAdapter(owner);
  }, [owner, localRevision]);
  const [classes, setClasses] = useState<Classroom[]>([]), [title, setTitle] = useState('');
  const [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [privateCode, setPrivateCode] = useState('');
  const [code, setCode] = useState(''), [alias, setAlias] = useState(''), [student, setStudent] = useState<Student | null>(null);
  const [studentResult, setStudentResult] = useState<SessionResult | null>(null), [includeAlias, setIncludeAlias] = useState(false);
  const [editing, setEditing] = useState('');
  const scope = useRef(''), generation = useRef(0); scope.current = `${owner}:${mode}`;
  const shownScope = useRef('');
  useEffect(() => {
    const storage = (event: StorageEvent) => { if (event.key === practiceKey(owner)) setLocalRevision(value => value + 1); if (event.key === classroomStorageKey(owner) || event.key === null) { if (event.newValue === null) forgetClassroomMemory(owner); setLocalRevision(value => value + 1); } };
    const cleared = (event: Event) => { if ((event as CustomEvent<{ ownerId: string }>).detail?.ownerId === owner) setLocalRevision(value => value + 1); };
    const practised = () => setLocalRevision(value => value + 1);
    window.addEventListener(PRACTICE_EVENT, practised);
    window.addEventListener('storage', storage); window.addEventListener(CLASSROOM_CLEAR_EVENT, cleared);
    return () => { window.removeEventListener(PRACTICE_EVENT, practised); window.removeEventListener('storage', storage); window.removeEventListener(CLASSROOM_CLEAR_EVENT, cleared); };
  }, [owner]);
  useEffect(() => {
    const requestScope = scope.current, controller = new AbortController(), guard = generation; guard.current++;
    const requestGeneration = guard.current;
    if (shownScope.current !== requestScope) { shownScope.current = requestScope; setPrivateCode(''); setNotice(''); setStudent(null); setStudentResult(null); }
    setBusy(false);
    if (mode === 'local') { setClasses(local.snapshot().classes); if (local.error) setNotice(local.error); }
    else if (user) {
      setClasses([]);
      void apiRequest<{ ownerId: string; classes: Classroom[] }>('/classroom', { expectedOwner: owner, signal: controller.signal }).then(value => {
        if (scope.current === requestScope && guard.current === requestGeneration && value.ownerId === owner) setClasses(value.classes);
      }).catch(error => { if (!controller.signal.aborted && scope.current === requestScope && guard.current === requestGeneration) setNotice(error instanceof Error ? error.message : 'Classroom service is unavailable.'); });
    } else setClasses([]);
    return () => { controller.abort(); guard.current++; };
  }, [local, mode, owner, user]);
  const perform = async (operation: () => Promise<void>) => {
    const before = scope.current, request = ++generation.current; setBusy(true); setNotice('');
    try { await operation(); } catch (error) { if (scope.current === before && generation.current === request) setNotice(error instanceof Error ? error.message : 'The action could not be completed.'); }
    finally { if (scope.current === before && generation.current === request) setBusy(false); }
  };
  const create = () => void perform(async () => {
    if (mode === 'local') { local.create(title); setClasses(local.snapshot().classes); setNotice('The class is ready. Add your learners below.'); }
    else {
      const current = scope.current;
      const value = await apiRequest<{ ownerId: string; class: Classroom; privateCode: string }>('/classroom/create', { method: 'POST', expectedOwner: owner, body: { title } });
      if (scope.current !== current || value.ownerId !== owner) return;
      setClasses(previous => [value.class, ...previous]); setPrivateCode(value.privateCode); setNotice('Write the class code down now. It cannot be shown again.');
    }
    setTitle('');
  });
  const refreshProgress = () => void perform(async () => {
    if (mode !== 'server' || !user) return;
    const current = scope.current, request = generation.current;
    const updated = await refreshTeacherProgress({ ownerId: owner,
      isCurrent: () => scope.current === current && generation.current === request,
      load: () => apiRequest<{ ownerId: string; classes: Classroom[] }>('/classroom', { expectedOwner: owner }),
      publish: setClasses,
    });
    if (updated) setNotice('Progress is up to date. You see only the results that learners have shared.');
  });
  const learners = (count: number) => `${count} ${count === 1 ? 'learner' : 'learners'}`;
  const remove = (room: Classroom) => window.confirm(`Delete the class “${room.title}”${room.members.length ? ` with ${learners(room.members.length)}` : ''}? This cannot be undone.`) && void perform(async () => {
    if (mode === 'local') { local.remove(room.id); changeRoom(owner, room.id, () => null); setClasses(local.snapshot().classes); }
    else {
      const current = scope.current;
      const value = await apiRequest<{ ownerId: string; deleted: boolean }>('/classroom/delete', { method: 'POST', expectedOwner: owner, body: { classId: room.id } });
      if (scope.current !== current || value.ownerId !== owner) return;
      setClasses(previous => previous.filter(item => item.id !== room.id));
    }
    setPrivateCode(''); setNotice('The class was deleted.');
  });
  const join = () => void perform(async () => {
    const current = scope.current;
    const value = await apiRequest<{ student: Student; privacy: string }>('/classroom/student/join', { method: 'POST', body: { code, alias } });
    if (scope.current !== current) return;
    setStudent(value.student); setStudentResult(null); setCode(''); setNotice(value.privacy);
  });
  const complete = (result: SessionResult) => {
    if (!student || result.ownerScope !== student.memberId) return;
    setStudentResult(result);
  };
  const report = () => void perform(async () => {
    if (!studentResult || !student) return;
    const current = scope.current, member = student.memberId;
    const value = await apiRequest<{ accepted: boolean; duplicate: boolean; verification: string; configuration: SessionConfig }>('/classroom/student/progress', { method: 'POST', body: { candidate: studentResult, shareConsent: true } });
    if (scope.current !== current || !value.accepted) return;
    setStudent(previous => previous?.memberId === member ? { ...previous, configuration: value.configuration } : previous); setStudentResult(null);
    setNotice('Your teacher can see this result now: the numbers, never what you typed.');
  });
  /** Changes the list of a class on this device. False when it could not be saved; the reason is on the page. */
  const setMembers = (room: Classroom, members: readonly ClassAggregate[], done: string) => {
    try { local.replaceMembers(room.id, members); setClasses(local.snapshot().classes); setNotice(local.error ?? done); setEditing(''); return true; }
    catch (error) { setNotice(error instanceof Error ? error.message : 'The list could not be saved.'); return false; }
  };
  const removeMember = (room: Classroom, member: Classroom['members'][number]) => {
    if (window.confirm(`Remove ${member.alias} and these results from “${room.title}”?`) && setMembers(room, room.members.filter(item => item.id !== member.id), `${member.alias} was removed.`)) renameLearner(owner, room.id, member.alias, null);
  };
  const openReport = (room: Classroom, input: HTMLInputElement) => {
    const file = input.files?.[0], current = scope.current; input.value = '';
    if (!file) return;
    if (file.size > LARGEST_FILE) { setNotice('This file is too large for a class list.'); return; }
    void file.text().then(text => {
      const { members, practice } = openClassFile(text);
      if (scope.current !== current || ((room.members.length || practiceOf(room).works.length) && !window.confirm(`Replace the ${learners(room.members.length)} and the work of “${room.title}” with the ${learners(members.length)} and the work from this file?`))) return;
      if (setMembers(room, members, `${learners(members.length)} opened from the file.`)) changeRoom(owner, room.id, () => practice);
    }).catch(error => setNotice(error instanceof Error && !(error instanceof SyntaxError) ? error.message : 'This is not a class file from SparowTyping.'));
  };
  const leave = () => window.confirm('Leave this class and delete the results you shared with it?') && void perform(async () => { const current = scope.current; await apiRequest('/classroom/student/leave', { method: 'POST' }); if (scope.current !== current) return; setStudent(null); setStudentResult(null); setNotice('You left the class. The results you shared with it were deleted.'); });
  const certificate = (member: ClassAggregate, type: 'png' | 'print') => {
    try { if (type === 'print') printCertificate(member, includeAlias); else void downloadCertificate(member, includeAlias).catch(error => setNotice(error instanceof Error ? error.message : 'Image export failed.')); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Printing is unavailable.'); }
  };
  const byHand = mode === 'local';
  const practiceOf = (room: Classroom): Room => { try { return roomOf(owner, room.id); } catch { return NO_PRACTICE; } };
  const desk = hash.startsWith('#learners=') && byHand ? classes.find(room => room.id === hash.slice(10)) : undefined;
  if (desk) return <div className="forge-shell"><Header /><main id="main-content" className="forge-main space-y-6"><LearnerDesk owner={owner} room={desk} onTeacher={() => navigate('/classroom')} /></main></div>;
  return <div className="forge-shell"><Header /><main id="main-content" className="forge-main space-y-6">
    <div><h1 className="text-4xl font-semibold">Typing class</h1><p className="text-sm text-muted-foreground mt-3 max-w-3xl">For coaching centres, schools and small groups: set work, let learners type, and print the results. Use names or nicknames, never email addresses. Results are numbers only, never what somebody typed, and are not official certificates.</p></div>
    {isBackendConfigured && <div role="group" aria-label="Where the class is kept" className="flex flex-wrap gap-3"><button className="forge-button-secondary" aria-pressed={byHand} disabled={busy} onClick={() => setMode('local')}>Class on this device</button><button className="forge-button-secondary" aria-pressed={!byHand} disabled={busy} onClick={() => setMode('server')}>Online class</button></div>}
    <p className="panel p-4 text-sm text-muted-foreground">{byHand ? 'Everything stays in this browser and nothing goes to our server. Learners can type here one after another, or on other computers with a link and send you a result code.' : 'The teacher signs in. Learners join with the class code and a nickname, without an email account. A result is shared only when the learner presses the button for it.'}</p>
    {!byHand && user && <div className="flex flex-wrap gap-3 items-center"><button className="forge-button-secondary" disabled={busy} onClick={refreshProgress} aria-label="Refresh progress" aria-busy={busy}>Refresh progress</button><p className="text-xs text-muted-foreground">Gets the latest results that your learners have shared. This does not happen by itself.</p></div>}
    {byHand && isUnsaved(owner) && <p role="alert" className="panel p-4 text-sm">This browser does not save the results. Save the class file before you close the page.</p>}
    {notice && <p role="status" className="panel p-4 text-sm">{notice}</p>}
    {privateCode && <section className="panel p-5" aria-label="New class code"><h2 className="font-medium">Your class code</h2><code className="block font-mono text-sm break-all mt-3">{privateCode}</code><p className="text-xs text-muted-foreground mt-3">Give it only to your learners. They need it to join.</p><button className="forge-button-secondary mt-3" onClick={() => setPrivateCode('')}>Hide code</button></section>}
    {(byHand || user) ? <form className="panel p-5 flex flex-wrap items-end gap-4" onSubmit={event => { event.preventDefault(); create(); }}><label className="text-sm grow">Name of the class<input className="forge-input mt-2" value={title} onChange={event => setTitle(event.target.value)} minLength={2} maxLength={80} required disabled={busy} /></label><button className="forge-button" disabled={busy || title.trim().length < 2}>Create class</button></form> : <p className="text-sm"><Link className="forge-button-secondary" to="/auth">Teacher sign in</Link> Learners can join below without an email address.</p>}
    {!byHand && !student && <form className="panel p-5 space-y-4" onSubmit={event => { event.preventDefault(); join(); }}><h2 className="text-xl font-medium">Join as a learner</h2><p className="text-xs text-muted-foreground">Use a nickname that only your class knows. You stay in the class until you close this browser or leave the class.</p><div className="grid sm:grid-cols-2 gap-4"><label className="text-sm">Class code<input className="forge-input mt-2 font-mono" autoComplete="off" value={code} onChange={event => setCode(event.target.value)} maxLength={64} required /></label><label className="text-sm">Your nickname<input className="forge-input mt-2" autoComplete="off" value={alias} onChange={event => setAlias(event.target.value)} minLength={2} maxLength={32} required /></label></div><button className="forge-button" disabled={busy}>Join the class</button></form>}
    {student && !byHand && <section className="panel p-5" aria-label="Practice for your class"><h2 className="text-xl font-medium">{student.classTitle} · {student.alias}</h2><p className="text-xs text-muted-foreground mt-2">Your teacher gets the result only when you share it: speed, accuracy and time, never what you typed. To check the numbers, your key presses are sent to our server and are not kept there.</p>{studentResult ? <div className="mt-5"><p>{studentResult.metrics.wpm?.toFixed(1) ?? '—'} WPM · {studentResult.metrics.inputAccuracy?.toFixed(1) ?? '—'}% accuracy · not shared yet</p><button className="forge-button mt-4" disabled={busy || studentResult.finishReason !== 'completed'} onClick={report}>Share this result</button><button className="forge-button-secondary mt-4 ml-3" disabled={busy} onClick={() => setStudentResult(null)}>Try again without sharing</button></div> : <TypingArea key={student.configuration.clientSessionId} configuration={student.configuration} onTestComplete={complete} autoFocus />}<button className="forge-button-secondary mt-4" disabled={busy} onClick={leave}>Leave the class and delete my results there</button></section>}
    {classes.some(room => room.members.length > 0) && <label className="min-h-11 flex items-center gap-3 text-sm"><input type="checkbox" checked={includeAlias} onChange={event => setIncludeAlias(event.target.checked)} /> Show the learner’s name on the PNG and on the print</label>}
    {classes.map(room => { const edited = byHand ? room.members.find(member => member.id === editing) : undefined, names = room.members.map(member => member.alias.toLocaleLowerCase()); return <section className="panel p-5 space-y-4" key={room.id} aria-label={`Class ${room.title}`}><div className="flex flex-wrap justify-between gap-4"><div><h2 className="text-xl font-medium">{room.title}</h2><p className="text-xs text-muted-foreground mt-1">{learners(room.members.length)} · {byHand ? 'kept on this device' : 'numbers checked by SparowTyping, not who typed'}</p></div><div className="flex flex-wrap gap-2"><button className="forge-button-secondary" disabled={!room.members.length && !(byHand && practiceOf(room).works.length)} onClick={() => download(classFile(room, practiceOf(room)), room.title)}>Save class file</button><button className="forge-button-secondary" disabled={busy} onClick={() => remove(room)}>Delete class</button></div></div>
      {byHand && <ClassPractice owner={owner} room={room} practice={practiceOf(room)} onNotice={setNotice} onOpen={() => navigate(`#learners=${room.id}`)} onNames={(added, note) => setMembers(room, [...room.members, ...added.map(newMember)], note)} />}
      {byHand && !edited && <ManualReportForm taken={names} onSave={report => setMembers(room, [...room.members, report], `${report.alias} was added.`)} />}
      {edited && <ManualReportForm key={edited.id} taken={names} editing={edited} onCancel={() => setEditing('')} onSave={report => { if (setMembers(room, room.members.map(member => member.id === edited.id ? report : member), `${report.alias} was changed.`) && report.alias !== edited.alias) renameLearner(owner, room.id, edited.alias, report.alias); }} />}
      {room.members.length > 0 ? <div className="relative overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Learners of {room.title} with their practice totals</caption><thead><tr>{['Learner', 'Tests', 'Minutes', 'Accuracy', 'Best WPM', byHand ? 'Summary and changes' : 'Summary'].map(label => <th scope="col" className="p-3 whitespace-nowrap" key={label}>{label}</th>)}</tr></thead><tbody>{room.members.map(member => <tr key={member.id}><th scope="row" className="p-3">{member.alias}</th><td className="p-3">{member.sessions}</td><td className="p-3">{(member.activeMs / 60000).toFixed(1)}</td><td className="p-3">{aggregateAccuracy(member) === null ? '—' : `${aggregateAccuracy(member)!.toFixed(1)}%`}</td><td className="p-3">{member.bestWpm.toFixed(1)}</td><td className="p-2"><div className="flex flex-wrap gap-2 min-w-[14rem]">{([['PNG', () => certificate(member, 'png')], ['Print / Save PDF', () => certificate(member, 'print')], ...(byHand ? [['Edit', () => setEditing(member.id)], ['Remove', () => removeMember(room, member)]] as const : [])] as const).map(([label, act]) => <button key={label} className="forge-button-secondary" aria-label={`${label}: ${member.alias}`} onClick={act}>{label}</button>)}</div></td></tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">{byHand ? 'No learners yet.' : 'No learner has joined yet.'}</p>}
      {byHand && <label className="block text-sm text-muted-foreground">Open a class file (it takes the place of the list above)<input className="forge-input mt-2 min-h-11" type="file" accept="application/json,.json" onChange={event => openReport(room, event.currentTarget)} /></label>}
    </section>; })}
    <p className="text-xs text-muted-foreground">{byHand ? 'The class stays in this browser. Whoever uses this computer can open it. Save the class file as a copy, or to open it on another device.' : 'We send no invitations. If you delete a class or your account, its results are deleted too.'}</p>
  </main><Footer /></div>;
}
