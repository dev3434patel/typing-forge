import { useState, type ReactNode } from 'react'
import { ask, type State } from './api'
import { Big, Go, Secret, type Send } from './Fields'
import type { Sync } from './sync'
import type { Lang, Side } from './types'
import type { Words } from './words'

export const save = (name: string, data: unknown) => saveText(name, JSON.stringify(data, null, 2))
function saveText(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  // The day of the person's own clock: in India the UTC day is still yesterday until 05:30.
  a.download = `${name}-${new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

/** Both sides have work of their own. The visitor chooses, and can take a copy of both first. */
export function Choice({ sync, t, lang, done }: { sync: Sync; t: Words; lang: Lang; done: () => void }) {
  const [busy, setBusy] = useState(false)
  const choose = async (side: Side) => { if (busy) return; setBusy(true); await sync.choose(side); setBusy(false); done() }
  const real = sync.clash.filter((c) => !c.item.minor), about = real.length ? real : sync.clash
  const last = about.map((c) => c.at).sort().at(-1), nothing = about.every((c) => c.there === null)
  /** Both stay, and only what both changed has to be settled. */
  const part = sync.reason !== 'stranger' && about.every((c) => c.item.merge && !c.item.one && c.here !== null && c.there !== null)
  const what = [...new Set(about.map((c) => c.item.what?.[lang] ?? c.item.what?.en))].filter(Boolean).join(', ')
  const both = () => {
    const all = sync.clash.flatMap((c) => [['this-device', c.here] as const, ['account', c.there] as const].filter(([, raw]) => raw !== null).map(([side, raw]) => {
      let text = raw as string
      try { text = c.item.file?.(text) ?? text } catch { /* as it lies in the browser */ }
      return [`${c.item.name.replace(/[^\w.-]+/g, '-')}-${side}`, text] as const
    }))
    // Browsers drop downloads that begin in the same moment.
    all.forEach(([name, text], i) => setTimeout(() => saveText(name, text), i * 400))
  }
  return (
    <div className="spa-body">
      {what && <p className="spa-who">{what}</p>}
      <p>{part ? t.part[sync.reason === 'both' ? 'both' : 'before'] : { both: t.whichAbout, before: t.whose, stranger: t.whoseNew }[sync.reason]}</p>
      <Big title={part ? t.part.here : t.here} about={part ? '' : t.hereAbout} busy={busy} onClick={() => void choose('here')} />
      <Big title={nothing ? t.empty : part ? t.part.there : t.there} about={nothing ? '' : part ? t.part.at(when(last, lang)) : t.thereAbout(when(last, lang))} busy={busy} onClick={() => void choose('account')} />
      <button type="button" className="spa-link" onClick={both}>{t.both}</button>
    </div>
  )
}

export function ChangePassword({ t, lang, email, busy, trouble, send, done }: { t: Words; lang: Lang; email: string; busy: boolean; trouble: ReactNode; send: Send; done: (state: State) => Promise<void> }) {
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
export function Sure({ t, email, busy, trouble, send, about, label, danger, work }: { t: Words; email: string; busy: boolean; trouble: ReactNode; send: Send; about: string; label: string; danger?: boolean; work: (old: string) => Promise<void> }) {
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
