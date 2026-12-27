import { lazy, Suspense, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import type { createPortal } from 'react-dom'
import { ask, Refused, type State } from './api'
import type { Part } from './Dashboard'
import { theSync } from './desk'
import { early } from './early'
import { Quiet } from './Quiet'
import { add, WORK_DONE, type Done } from './history'
import { recall } from './memory'
import { HELLO, type Side, type Sync } from './sync'
import type { Lang, Product } from './types'
import { words, type Words } from './words'
import './account.css'

/** A file of its own: only people who are signed in and open their account need it. */
const Dashboard = lazy(() => import('./Dashboard'))
const DESK: Record<Lang, [title: string, lost: string]> = { en: ['your dashboard', 'Your dashboard did not load. Check your internet and open this page again.'], hi: ['आपका डैशबोर्ड', 'आपका डैशबोर्ड नहीं खुला। इंटरनेट जाँचें और यह पेज फिर से खोलें।'], gu: ['તમારું ડેશબોર્ડ', 'તમારું ડેશબોર્ડ ખૂલ્યું નહીં. ઇન્ટરનેટ તપાસો અને આ પેજ ફરી ખોલો.'] }

type View = 'signin' | 'join' | 'code' | 'reset' | 'fresh' | 'account' | 'out' | 'password' | 'take' | 'remove'

/** Runs one request at a time and keeps what went wrong. */
function useAct(t: Words) {
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState('')
  const act = async (work: () => Promise<void>, own?: Partial<Words['why']>) => {
    if (busy) return
    setBusy(true); setBad('')
    try { await work() } catch (e) {
      const why = e instanceof Refused ? e.why : 'other'
      setBad({ ...t.why, ...own }[why as keyof Words['why']] ?? t.why.other)
    } finally { setBusy(false) }
  }
  return { busy, bad, setBad, act }
}

function save(name: string, data: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

/** The account window, and a small bar for what cannot wait until somebody opens it. */
export default function Account({ product, lang, portal, open, show, changed }: { product: Product; lang: Lang; portal: typeof createPortal; open: boolean; show: (open: boolean) => void; changed: () => void }) {
  const [sync] = useState(() => theSync(product))
  const status = useSyncExternalStore(sync.subscribe, () => sync.status)
  const [hello, setHello] = useState(() => { const yes = sessionStorage.getItem(HELLO) === '1'; sessionStorage.removeItem(HELLO); return yes })
  const [away, setAway] = useState('')
  const t = words(lang)
  useEffect(() => { if (recall()?.on) void sync.start() }, [sync])
  // The desk is here before the first work is done, so that it sees the page as it was at that moment.
  useEffect(() => { if (!recall()?.on) return; const w = setTimeout(() => { product.desk().catch(() => { /* asked again when it is needed */ }) }, 1500); return () => clearTimeout(w) }, [product, status])
  // What a signed-in person finishes goes into the history. The product decides what is worth a line.
  useEffect(() => {
    const keep = (done: Done | null, path = location.pathname + location.search) => {
      const who = recall()
      // While the desk loads, somebody can sign out, or somebody else in. The line belongs only to the person who did the work.
      if (done && who?.on) product.desk().then(({ desk }) => { const now = recall(), note = now?.on && now.uid === who.uid ? desk.note(done, path) : null; if (note) add(note, done.how) }).catch(() => { /* the work itself is done */ })
    }
    const heard = (e: Event) => keep((e as CustomEvent<Done | null>).detail)
    early().forEach(([done, path]) => keep(done, path))
    addEventListener(WORK_DONE, heard)
    return () => removeEventListener(WORK_DONE, heard)
  }, [product])
  useEffect(() => { if (!hello) return; const w = setTimeout(() => setHello(false), 7000); return () => clearTimeout(w) }, [hello])
  // The button in the header follows what happens here.
  useEffect(changed, [status, open]) // eslint-disable-line react-hooks/exhaustive-deps
  const say: '' | 'newer' | 'choose' | 'signin' = open || away === status ? '' : status === 'newer' || status === 'choose' || status === 'signin' && !sync.left ? status : ''
  const note = say ? t.status[say]() : hello ? t.hello : ''
  return portal(
    // A header may close its menu on every click. A click in here is not one of the page's.
    <div className="spa" lang={lang} onClick={(e) => e.stopPropagation()}>
      {open && <Window key="window" product={product} lang={lang} sync={sync} close={() => show(false)} />}
      <div className="spa-bar" role="status" hidden={!note || open}>
        <p>{note}</p>
        {say === 'newer' && <button type="button" className="spa-main" onClick={() => void sync.show()}>{t.showNew}</button>}
        {(say === 'choose' || say === 'signin') && <button type="button" className="spa-main" onClick={() => show(true)}>{say === 'choose' ? t.choose : t.signin}</button>}
        <button type="button" className="spa-x" aria-label={t.close} onClick={() => { setHello(false); setAway(status) }}><Cross /></button>
      </div>
    </div>, document.body)
}

const Cross = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>

function Window({ product, lang, sync, close }: { product: Product; lang: Lang; sync: Sync; close: () => void }) {
  const t = words(lang)
  const box = useRef<HTMLDialogElement>(null), top = useRef<HTMLHeadingElement>(null)
  const status = useSyncExternalStore(sync.subscribe, () => sync.status)
  const [view, setView] = useState<View>(() => (recall()?.on ? 'account' : 'signin'))
  const [email, setEmail] = useState(() => recall()?.email ?? '')
  const [purpose, setPurpose] = useState<'join' | 'reset'>('join')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [keep, setKeep] = useState(true)
  /** News and offers by email. Never ticked for anybody. */
  const [news, setNews] = useState(false)
  const [said, setSaid] = useState('')
  const [part, setPart] = useState<Part>('home')
  const { busy, bad, setBad, act } = useAct(t)
  const title = useId()

  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal() }, [])
  // Whoever opens the window wants to see that all is saved, so nothing waits any longer.
  useEffect(() => { void sync.tick(true) }, [sync])
  const go = (to: View) => { setView(to); setBad(''); setSaid(''); requestAnimationFrame(() => (box.current?.querySelector<HTMLElement>('[data-first]') ?? top.current)?.focus()) }
  // The sign-in can end while the window is open, for example from another device.
  const shown = view === 'account' && status === 'signin' ? 'signin' : view
  const asks = status === 'choose' && shown === 'account'

  // The page comes back at once. The window stays only for what somebody has to decide or know.
  const leave = () => { if (sync.clash.length || ['offline', 'signin', 'full', 'big'].includes(sync.status)) go('account'); else box.current?.close() }
  const entered = async (state: State) => {
    setPassword(''); setCode('')
    await sync.start(state)
    leave()
  }
  const send = (e: FormEvent, work: () => Promise<void>, own?: Partial<Words['why']>) => { e.preventDefault(); void act(work, own) }
  const signIn = (e: FormEvent) => send(e, async () => entered(await ask<State>('signin', { email, password, keep })))
  const join = (agree: boolean) => async () => { if (!agree) throw new Refused('agree'); await ask('join', { email, password, agree, news, lang }); setPurpose('join'); go('code') }
  const forgot = async () => { await ask('forgot', { email, lang }); setPurpose('reset'); setPassword(''); go('code') }
  const again = () => (purpose === 'join' ? ask('join', { email, password, agree: true, news, lang }) : ask('forgot', { email, lang }))

  const heads: Record<View, string> = { signin: t.signin, join: t.join, code: t.mailed, reset: t.reset, fresh: t.fresh, account: asks ? t.which : t.account, out: t.out, password: t.change, take: t.take, remove: t.remove }
  const inside = shown === 'out' || shown === 'password' || shown === 'take' || shown === 'remove'
  const wide = (shown === 'account' || inside) && !asks
  const mail = <Field label={t.email}><input data-first={email ? undefined : ''} type="email" name="email" autoComplete="username" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
  const trouble = <p className="spa-bad" role="alert">{bad}</p>

  return (
    <dialog ref={box} className="spa-window" data-wide={wide || undefined} aria-labelledby={title} onClose={close} onCancel={(e) => { if (busy) e.preventDefault() }}>
      <header>
        {(inside || shown === 'join' || shown === 'reset' || shown === 'code') && <button type="button" className="spa-x" aria-label={t.back} onClick={() => go(inside ? 'account' : shown === 'code' ? (purpose === 'join' ? 'join' : 'reset') : 'signin')}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg></button>}
        <h2 id={title} ref={top} tabIndex={-1}>{wide && !inside ? <>{product.name}: {DESK[lang][0]}</> : heads[shown]}</h2>
        <button type="button" className="spa-x" aria-label={t.close} onClick={() => box.current?.close()}><Cross /></button>
      </header>

      {shown === 'signin' && (
        <form onSubmit={signIn}>
          {said && <p className="spa-good" role="status">{said}</p>}
          <p>{t.about} {t.keeps(product.name, product.keeps[lang] ?? product.keeps.en)}</p>
          {mail}
          <Secret t={t} label={t.password} name="current-password" value={password} set={setPassword} first={!!email} />
          <Tick checked={keep} set={setKeep}>{t.stay}</Tick>
          {trouble}
          <Go busy={busy} t={t}>{t.signin}</Go>
          <button type="button" className="spa-link" onClick={() => go('reset')}>{t.forgot}</button>
          <button type="button" className="spa-plain" onClick={() => { setPassword(''); go('join') }}>{t.join}</button>
        </form>
      )}

      {shown === 'join' && <Join {...{ t, lang, product, mail, password, setPassword, news, setNews, busy, trouble, send, join }} have={() => go('signin')} />}

      {shown === 'reset' && (
        <form onSubmit={(e) => send(e, forgot)}>
          <p>{t.resetAbout}</p>
          {mail}
          {trouble}
          <Go busy={busy} t={t}>{t.send}</Go>
        </form>
      )}

      {shown === 'code' && (
        <form onSubmit={(e) => send(e, async () => { if (purpose === 'reset') { if (code.replace(/\D/g, '').length !== 8) throw new Refused('code'); go('fresh') } else await entered(await ask<State>('confirm', { email, password, code, keep })) })}>
          <p>{t.enter(email)}</p>
          <Code t={t} code={code} setCode={setCode} />
          {trouble}
          <Go busy={busy} t={t}>{t.check}</Go>
          <Again t={t} busy={busy} send={() => void act(async () => { await again(); setSaid(t.sentAgain) })} />
          <p className="spa-small" role="status">{said || t.spam}</p>
        </form>
      )}

      {shown === 'fresh' && (
        <form onSubmit={(e) => send(e, async () => entered(await ask<State>('reset', { email, code, password, keep, lang })))}>
          <input className="spa-off" type="email" name="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
          <Secret t={t} label={t.fresh} name="new-password" value={password} set={setPassword} hint={t.least} first />
          {bad === t.why.code && <Code t={t} code={code} setCode={setCode} />}
          {trouble}
          <Go busy={busy} t={t}>{t.setNew}</Go>
        </form>
      )}

      {asks && <Choice sync={sync} t={t} lang={lang} product={product} done={leave} />}
      {wide && <Quiet said={DESK[lang][1]}><Suspense fallback={<p className="spd-wait">{t.wait}</p>}>
        <Dashboard {...{ sync, t, lang, product, part, go, busy, act, said, trouble }} step={inside} show={(p) => { setPart(p); go('account') }} done={setSaid}>
          {shown === 'out' && (
            <div className="spa-body">
              <p>{t.outAbout}</p>
              <Big title={t.outKeep} about={t.outKeepAbout} busy={busy} onClick={() => void act(async () => { if (!await sync.leave(false)) throw new Refused('offline'); box.current?.close() })} />
              <Big title={t.outWipe} about={t.outWipeAbout} busy={busy} onClick={() => void act(async () => { if (!await sync.leave(true)) throw new Refused('notYet') }, { notYet: t.notYet } as object)} />
              {trouble}
            </div>
          )}
          {shown === 'password' && <ChangePassword {...{ t, email, busy, trouble, send }} done={async (state) => { await sync.start(state); go('account'); setSaid(t.changed) }} lang={lang} />}
          {shown === 'take' && <Sure {...{ t, email, busy, trouble, send }} about={t.takeAbout} label={t.download} work={async (old) => { save('sparow-account', await ask('export', { old })); go('account'); setSaid(t.taken) }} />}
          {shown === 'remove' && <Sure {...{ t, email, busy, trouble, send }} danger about={t.removeAbout} label={t.removeSure} work={async (old) => { await ask('delete', { old, lang }); sync.forget(); setEmail(''); go('signin'); setSaid(t.removed) }} />}
        </Dashboard>
      </Suspense></Quiet>}
    </dialog>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="spa-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

function Secret({ t, label, name, value, set, hint, first }: { t: Words; label: string; name: 'current-password' | 'new-password'; value: string; set: (v: string) => void; hint?: string; first?: boolean }) {
  const [seen, setSeen] = useState(false)
  return (
    <div>
      <Field label={label} hint={hint}><input data-first={first ? '' : undefined} type={seen ? 'text' : 'password'} name={name} autoComplete={name} required maxLength={200} spellCheck={false} autoCapitalize="none" value={value} onChange={(e) => set(e.target.value)} /></Field>
      <Tick checked={seen} set={setSeen}>{t.show}</Tick>
    </div>
  )
}

function Tick({ checked, set, children }: { checked: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return <label className="spa-tick"><input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} /><span>{children}</span></label>
}

function Go({ busy, t, danger, children }: { busy: boolean; t: Words; danger?: boolean; children: ReactNode }) {
  return <button type="submit" className={danger ? 'spa-main spa-danger' : 'spa-main'} aria-disabled={busy || undefined}>{busy ? t.wait : children}</button>
}

function Big({ title, about, busy, onClick }: { title: string; about: string; busy: boolean; onClick: () => void }) {
  return <button type="button" className="spa-big" aria-disabled={busy || undefined} onClick={onClick}><b>{title}</b><span>{about}</span></button>
}

type Send = (e: FormEvent, work: () => Promise<void>, own?: Partial<Words['why']>) => void

function Join({ t, lang, product, mail, password, setPassword, news, setNews, busy, trouble, send, join, have }: { t: Words; lang: Lang; product: Product; mail: ReactNode; password: string; setPassword: (v: string) => void; news: boolean; setNews: (v: boolean) => void; busy: boolean; trouble: ReactNode; send: Send; join: (agree: boolean) => () => Promise<void>; have: () => void }) {
  const [agree, setAgree] = useState(false)
  return (
    <form onSubmit={(e) => send(e, join(agree))}>
      <p>{t.about} {t.keeps(product.name, product.keeps[lang] ?? product.keeps.en)}</p>
      {mail}
      <Secret t={t} label={t.password} name="new-password" value={password} set={setPassword} hint={t.least} />
      {product.note && <p className="spa-note">{product.note[lang] ?? product.note.en}</p>}
      <Tick checked={agree} set={setAgree}>{t.agree}</Tick>
      <Tick checked={news} set={setNews}>{t.news}</Tick>
      <p className="spa-small"><a href={product.privacy?.[lang] ?? '/privacy'} target="_blank" rel="noopener">{t.privacy}</a>. {t.young}</p>
      {trouble}
      <Go busy={busy} t={t}>{t.join}</Go>
      <button type="button" className="spa-link" onClick={have}>{t.have}</button>
    </form>
  )
}

const Code = ({ t, code, setCode }: { t: Words; code: string; setCode: (v: string) => void }) => (
  <Field label={t.code}><input data-first="" className="spa-code" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={12} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} /></Field>
)

function Again({ t, busy, send }: { t: Words; busy: boolean; send: () => void }) {
  const [round, setRound] = useState(0), [ready, setReady] = useState(false)
  useEffect(() => { const w = setTimeout(() => setReady(true), 60_000); return () => clearTimeout(w) }, [round])
  return ready ? <button type="button" className="spa-link" aria-disabled={busy || undefined} onClick={() => { setReady(false); setRound(round + 1); send() }}>{t.again}</button> : <p className="spa-small">{t.again60}</p>
}

/** Both sides have work of their own. The visitor chooses, and can take a copy of both first. */
function Choice({ sync, t, lang, product, done }: { sync: Sync; t: Words; lang: Lang; product: Product; done: () => void }) {
  const [busy, setBusy] = useState(false)
  const choose = async (side: Side) => { if (busy) return; setBusy(true); await sync.choose(side); setBusy(false); done() }
  const last = sync.clash.map((c) => c.at).sort().at(-1), nothing = sync.clash.every((c) => c.there === null)
  return (
    <div className="spa-body">
      <p>{{ both: t.whichAbout, before: t.whose, stranger: t.whoseNew }[sync.reason]}</p>
      <Big title={t.here} about={t.hereAbout} busy={busy} onClick={() => void choose('here')} />
      <Big title={nothing ? t.empty : t.there} about={nothing ? '' : t.thereAbout(when(last, lang))} busy={busy} onClick={() => void choose('account')} />
      <button type="button" className="spa-link" onClick={() => save(product.name, Object.fromEntries(sync.clash.map((c) => [c.item.name, { device: c.here, account: c.there }])))}>{t.both}</button>
    </div>
  )
}

function ChangePassword({ t, lang, email, busy, trouble, send, done }: { t: Words; lang: Lang; email: string; busy: boolean; trouble: ReactNode; send: Send; done: (state: State) => Promise<void> }) {
  const [old, setOld] = useState(''), [password, setPassword] = useState('')
  return (
    <form onSubmit={(e) => send(e, async () => done(await ask<State>('password', { old, password, lang })), { wrong: t.why.old })}>
      <input className="spa-off" type="email" name="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
      <Secret t={t} label={t.old} name="current-password" value={old} set={setOld} first />
      <Secret t={t} label={t.fresh} name="new-password" value={password} set={setPassword} hint={t.least} />
      {trouble}
      <Go busy={busy} t={t}>{t.setNew}</Go>
    </form>
  )
}

/** For steps that reach the work on all sites: the password is asked once more. */
function Sure({ t, email, busy, trouble, send, about, label, danger, work }: { t: Words; email: string; busy: boolean; trouble: ReactNode; send: Send; about: string; label: string; danger?: boolean; work: (old: string) => Promise<void> }) {
  const [old, setOld] = useState('')
  return (
    <form onSubmit={(e) => send(e, () => work(old), { wrong: t.why.old })}>
      <input className="spa-off" type="email" name="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
      <p>{about}</p>
      <Secret t={t} label={t.old} name="current-password" value={old} set={setOld} first />
      {trouble}
      <Go busy={busy} t={t} danger={danger}>{label}</Go>
    </form>
  )
}

const when = (at: string | undefined, lang: Lang) => (at ? new Date(at).toLocaleString(`${lang}-IN`, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')
