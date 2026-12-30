import { lazy, Suspense, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ask, Refused, type State } from './api'
import type { Part } from './Dashboard'
import { Big, Cross, Field, Go, Secret, Tick, type Send } from './Fields'
import { keepStep, recall, waiting } from './memory'
import { Quiet } from './Quiet'
import type { Sync } from './sync'
import type { Lang, Product } from './types'
import { words, type Words } from './words'

/** A file of its own: only people who are signed in and open their account need it. */
const Dashboard = lazy(() => import('./Dashboard'))
/** Steps that few visits need, in a file of their own as well. */
const steps = () => import('./Steps')
const Choice = lazy(() => steps().then((m) => ({ default: m.Choice }))), ChangePassword = lazy(() => steps().then((m) => ({ default: m.ChangePassword }))), Sure = lazy(() => steps().then((m) => ({ default: m.Sure })))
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

/** Signing in, and what a signed-in person can do. */
export default function Window({ product, lang, sync, close }: { product: Product; lang: Lang; sync: Sync; close: () => void }) {
  const t = words(lang)
  const box = useRef<HTMLDialogElement>(null), top = useRef<HTMLHeadingElement>(null)
  const status = useSyncExternalStore(sync.subscribe, () => sync.status)
  const [step] = useState(waiting)
  const [view, setView] = useState<View>(() => (recall()?.on ? 'account' : step ? 'code' : 'signin'))
  const [email, setEmail] = useState(() => step?.email ?? recall()?.email ?? '')
  const [purpose, setPurpose] = useState<'join' | 'reset'>(step?.purpose ?? 'join')
  /** The page was opened again since the password was typed, and it is kept nowhere. */
  const [asked, setAsked] = useState(step?.purpose === 'join')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [keep, setKeep] = useState(step?.keep ?? true)
  /** News and offers by email. Never ticked for anybody. */
  const [news, setNews] = useState(step?.news ?? false)
  const [said, setSaid] = useState('')
  const [part, setPart] = useState<Part>('home')
  const { busy, bad, setBad, act } = useAct(t)
  const title = useId()

  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal() }, [])
  // Whoever opens the window wants to see that all is saved, so nothing waits any longer.
  useEffect(() => { void sync.tick(true) }, [sync])
  useEffect(() => { const s = waiting(); if (s && !s.open) keepStep({ ...s, open: true }) }, [])
  const shut = () => { const s = waiting(); if (s) keepStep({ ...s, open: false }); close() }
  const go = (to: View) => { if (to !== 'code' && to !== 'fresh') keepStep(null); setView(to); setBad(''); setSaid(''); requestAnimationFrame(() => (box.current?.querySelector<HTMLElement>('[data-first]') ?? top.current)?.focus()) }
  // Here before somebody asks for it, so that the first field can take the focus.
  useEffect(() => { if (view === 'account') steps().catch(() => { /* asked again when it is needed */ }) }, [view])
  // The sign-in can end while the window is open, for example from another device.
  const shown = view === 'account' && status === 'signin' ? 'signin' : view
  const asks = status === 'choose' && shown === 'account'

  // The page comes back at once. The window stays only for what somebody has to decide or know.
  const leave = () => { if (sync.clash.length || ['offline', 'signin', 'full', 'big'].includes(sync.status)) go('account'); else box.current?.close() }
  const entered = async (state: State) => {
    setPassword(''); setCode(''); setAsked(false); keepStep(null)
    await sync.start(state)
    leave()
  }
  const send = (e: FormEvent, work: () => Promise<void>, own?: Partial<Words['why']>) => { e.preventDefault(); void act(work, own) }
  const signIn = (e: FormEvent) => send(e, async () => entered(await ask<State>('signin', { email, password, keep })))
  const mailed = (what: 'join' | 'reset') => { setPurpose(what); setAsked(false); keepStep({ purpose: what, email, keep, news, at: Date.now(), open: true }); go('code') }
  const join = (agree: boolean) => async () => { if (!agree) throw new Refused('agree'); await ask('join', { email, password, agree, news, lang }); mailed('join') }
  const forgot = async () => { await ask('forgot', { email, lang }); setPassword(''); mailed('reset') }
  const again = () => (purpose === 'join' ? ask('join', { email, password, agree: true, news, lang }) : ask('forgot', { email, lang }))

  const heads: Record<View, string> = { signin: t.signin, join: t.join, code: t.mailed, reset: t.reset, fresh: t.fresh, account: asks ? t.which : t.account, out: t.out, password: t.change, take: t.take, remove: t.remove }
  const inside = shown === 'out' || shown === 'password' || shown === 'take' || shown === 'remove'
  const wide = (shown === 'account' || inside) && !asks
  const mail = <Field label={t.email}><input data-first={email ? undefined : ''} type="email" name="email" autoComplete="username" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
  const trouble = <p className="spa-bad" role="alert">{bad}</p>

  return (
    <dialog ref={box} className="spa-window" data-wide={wide || undefined} aria-labelledby={title} onClose={shut} onCancel={(e) => { if (busy) e.preventDefault() }}>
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
        <form onSubmit={(e) => send(e, async () => { if (purpose === 'reset') { if (code.replace(/\D/g, '').length !== 8) throw new Refused('code'); go('fresh') } else await entered(await ask<State>('confirm', { email, password, code, keep })) }, asked ? { code: t.codeOrPassword, short: t.codeOrPassword } : undefined)}>
          <p>{t.enter(email)}</p>
          <Code t={t} code={code} setCode={setCode} />
          {asked && purpose === 'join' && <Secret t={t} label={t.password} name="current-password" value={password} set={setPassword} hint={t.passwordAgain} />}
          {trouble}
          <Go busy={busy} t={t}>{t.check}</Go>
          <Again t={t} busy={busy} send={() => void act(async () => { await again(); keepStep({ purpose, email, keep, news, at: Date.now(), open: true }); setSaid(t.sentAgain) })} />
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

      {asks && <Quiet said={DESK[lang][1]}><Suspense fallback={<p className="spd-wait">{t.wait}</p>}><Choice sync={sync} t={t} lang={lang} done={leave} /></Suspense></Quiet>}
      {wide && <Quiet said={DESK[lang][1]}><Suspense fallback={<p className="spd-wait">{t.wait}</p>}>
        <Dashboard {...{ sync, t, lang, product, part, go, busy, act, said, trouble }} close={() => box.current?.close()} step={inside} show={(p) => { setPart(p); go('account') }} done={setSaid}>
          {shown === 'out' && (
            <div className="spa-body">
              <p>{t.outAbout}</p>
              <Big title={t.outKeep} about={t.outKeepAbout} busy={busy} onClick={() => void act(async () => { if (!await sync.leave(false)) throw new Refused('offline'); box.current?.close() })} />
              <Big title={t.outWipe} about={t.outWipeAbout} busy={busy} onClick={() => void act(async () => { if (!await sync.leave(true)) throw new Refused('notYet') }, { notYet: t.notYet } as object)} />
              {trouble}
            </div>
          )}
          {shown === 'password' && <ChangePassword {...{ t, email, busy, trouble, send }} done={async (state) => { await sync.start(state); go('account'); setSaid(t.changed) }} lang={lang} />}
          {shown === 'take' && <Sure {...{ t, email, busy, trouble, send }} about={t.takeAbout} label={t.download} work={async (old) => { (await steps()).save('sparow-account', await ask('export', { old })); go('account'); setSaid(t.taken) }} />}
          {shown === 'remove' && <Sure {...{ t, email, busy, trouble, send }} danger about={t.removeAbout} label={t.removeSure} work={async (old) => { await ask('delete', { old, lang }); sync.forget(); setEmail(''); go('signin'); setSaid(t.removed) }} />}
        </Dashboard>
      </Suspense></Quiet>}
    </dialog>
  )
}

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

