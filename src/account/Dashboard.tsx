import { Fragment, lazy, Suspense, useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { ask } from './api'
import { deskWords, type DeskWords } from './desk-words'
import type { Desk, Look, Row, Shelf } from './desk-types'
import { clear, drop, keepHistory, parse, rawHistory, watchHistory, type Entry } from './history'
import { recall } from './memory'
import { SITES, siteName } from './sites'
import type { Sync } from './sync'
import type { Lang, Product, Text } from './types'
import type { Words } from './words'
import './dashboard.css'

const CookiePanel = lazy(() => import('../cookies/Panel').catch(() => ({ default: ({ lang }: { lang: Lang }) => <p role="alert">{deskWords(lang).lost}</p> })))

export type Part = 'home' | 'history' | 'saved' | 'safe' | 'tools' | 'cookies'
export type Step = 'out' | 'password' | 'take' | 'remove'
interface Session { id: string; site: string; since: string; seen: string; here: boolean }
/** What the server tells about the account. A server from before the dashboard does not know the question. */
interface About { since: string; size: number; most: number; sites: Record<string, { n: number; at: string }>; sessions: Session[]; /** Whether news and offers may come by email. */ news?: boolean }

const say = (text: Text | undefined, lang: Lang) => text?.[lang] ?? text?.en ?? ''
/** "2026-12-26" is a day everywhere on earth, so it is not read as midnight in London. */
const time = (at: number | string) => new Date(typeof at === 'string' && /^\d{4}-\d\d-\d\d$/.test(at) ? `${at}T00:00:00` : at)
const dates = (lang: Lang) => {
  const f = (o: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat(`${lang}-IN`, { ...o, numberingSystem: 'latn' }); return (at: number | string) => { const d = time(at); return Number.isNaN(d.getTime()) ? '' : x.format(d) } }
  return { day: f({ day: 'numeric', month: 'short', year: 'numeric' }), clock: f({ hour: 'numeric', minute: '2-digit' }), both: f({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) }
}
type Dates = ReturnType<typeof dates>
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const mega = (n: number) => `${(n / 1_000_000).toLocaleString('en-IN', { maximumFractionDigits: n < 1_000_000 ? 2 : 1 })} MB`

function Ends({ ends, w, d }: { ends?: string; w: DeskWords; d: Dates }) {
  if (!ends) return null
  if (ends === 'never') return <span>{w.never}</span>
  const over = ends < dayKey(new Date())
  return <span data-tone={over ? 'bad' : 'good'}>{over ? w.over(d.day(ends)) : w.until(d.day(ends))}</span>
}

const big = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1)

export default function Dashboard({ sync, t, lang, product, part, show, step, go, children, busy, act, said, done, trouble }: {
  sync: Sync; t: Words; lang: Lang; product: Product; part: Part; show: (part: Part) => void; /** A step such as a new password, shown in place of the part. */ step: boolean; go: (step: Step) => void; children?: ReactNode
  busy: boolean; act: (work: () => Promise<void>) => Promise<void>; said: string; done: (said: string) => void; trouble: ReactNode
}) {
  const w = deskWords(lang), d = useMemo(() => dates(lang), [lang])
  const status = useSyncExternalStore(sync.subscribe, () => sync.status)
  const raw = useSyncExternalStore(watchHistory, rawHistory)
  const history = useMemo(() => parse(raw), [raw])
  const [desk, setDesk] = useState<Desk | null>(null), [look, setLook] = useState<Look | null>(null), [lost, setLost] = useState(false)
  const [about, setAbout] = useState<About | null>(null)
  const me = recall()

  useEffect(() => { let on = true; product.desk().then((x) => { if (on) setDesk(x.desk) }, () => { if (on) setLost(true) }); return () => { on = false } }, [product])
  // Read again when something was saved, and when somebody comes back to these parts.
  const at = me?.at
  useEffect(() => {
    if (!desk) return
    let on = true
    Promise.resolve().then(() => desk.look(lang)).then((x) => { if (on) { setLook(x); setLost(false) } }, () => { if (on) setLost(true) })
    return () => { on = false }
  }, [desk, lang, at, part, raw])
  const learn = useCallback(() => ask<About>('about').then(setAbout, () => { /* The rest works without it. */ }), [])
  useEffect(() => { void learn() }, [learn])

  const line = t.status[status](me?.at ? d.both(me.at) : '')
  const parts: Part[] = ['home', 'history', 'saved', 'safe', 'tools', 'cookies']
  const tell = <><p className="spa-good" role="status">{said}</p>{trouble}</>
  const names = { w, d, lang, desk }
  return (
    <div className="spd">
      <div className="spd-side">
        <div className="spd-me"><i aria-hidden="true" translate="no">{me?.email[0]?.toUpperCase()}</i><p translate="no">{me?.email.split('@').map((x, i) => i ? <Fragment key={i}><wbr />@{x}</Fragment> : x)}</p></div>
        <nav aria-label={t.account}><ul>{parts.map((p) => <li key={p}><button type="button" aria-current={p === part && !step ? 'page' : undefined} onClick={() => show(p)}>{w.parts[p]}</button></li>)}</ul></nav>
        <button type="button" className="spa-plain" onClick={() => go('out')}>{t.out}</button>
      </div>
      <div className="spd-pane" data-part={step ? 'step' : part}>
        {step ? children : <>
          {part === 'home' && <>
            <p className="spa-state" data-state={status} role="status">{line}</p>
            {status === 'newer' && <button type="button" className="spa-main" onClick={() => void sync.show()}>{t.showNew}</button>}
            {tell}
            {look && look.numbers.length > 0 && <dl className="spd-numbers">{look.numbers.map((n) => <div key={n.label.en}><dt>{say(n.label, lang)}</dt><dd>{n.value}</dd></div>)}</dl>}
            {look?.note && <p className="spa-note">{say(look.note, lang)}</p>}
            {look?.report && <p><a href={look.report}>{w.report}</a></p>}
            {lost && <p role="alert">{w.lost}</p>}
            <section><Head title={w.latest} more={history.list.length > 5 ? w.all : ''} onMore={() => show('history')} />
              {history.list.length ? <ul className="spd-list">{history.list.slice(0, 5).map((e) => <Line key={e.i} e={e} {...names} dated />)}</ul> : <p>{history.off ? w.off : w.quiet}</p>}
            </section>
            {look?.shelves.filter((s) => s.rows.length).map((s) => <Rows key={s.title.en} shelf={s} most={3} {...names} more={() => show('saved')} />)}
          </>}
          {part === 'history' && <Past history={history} {...names} product={product} said={said} done={done} />}
          {part === 'saved' && <>
            {!look && !lost && <p>{w.loading}</p>}{lost && <p role="alert">{w.lost}</p>}
            {look?.note && <p className="spa-note">{say(look.note, lang)}</p>}
            {look && !look.shelves.length && !look.note && <p>{w.noSaved}</p>}
            {look?.shelves.map((s) => <Rows key={s.title.en} shelf={s} most={20} {...names} />)}
          </>}
          {part === 'safe' && <>
            {tell}
            <dl className="spd-facts"><div><dt>{t.email}</dt><dd translate="no">{me?.email}</dd></div>{about && <div><dt>{w.since}</dt><dd>{d.day(about.since)}</dd></div>}{about && <div><dt>{w.space}</dt><dd>{w.of(mega(about.size), mega(about.most))}</dd></div>}</dl>
            <p><button type="button" className="spa-plain" onClick={() => go('password')}>{t.change}</button></p>
            {about && <section><Head title={w.where} />
              <ul className="spd-list">{about.sessions.map((s) => <li key={s.id}><div><b translate="no">{siteName(s.site)}</b><small>{s.here ? w.here : w.used(d.both(s.seen))}</small></div>
                {!s.here && <button type="button" className="spa-link" aria-disabled={busy || undefined} aria-label={`${siteName(s.site)}: ${w.end}`} onClick={() => void act(async () => { await ask('end', { id: s.id }); await learn(); done(w.ended) })}>{w.end}</button>}</li>)}</ul>
            </section>}
            {(!about || about.sessions.length > 1) && <p><button type="button" className="spa-link" aria-disabled={busy || undefined} onClick={() => void act(async () => { await ask('everywhere'); await learn(); done(t.othersDone) })}>{t.others}</button></p>}
            {about?.news !== undefined && <section><Head title={w.news} />
              <label className="spa-tick"><input type="checkbox" checked={about.news} disabled={busy} onChange={(e) => { const on = e.target.checked; void act(async () => { await ask('news', { on }); setAbout({ ...about, news: on }); done(on ? w.newsOn : w.newsOff) }) }} /><span>{w.newsTick}<small>{w.newsAbout}</small></span></label>
            </section>}
            <section><Head title={w.data} /><ul className="spa-list">
              <li><button type="button" onClick={() => go('take')}>{t.take}</button></li>
              <li><a href={product.privacy?.[lang] ?? '/privacy'} target="_blank" rel="noopener">{t.privacy}</a></li>
              <li><button type="button" onClick={() => go('remove')}>{t.remove}</button></li>
            </ul></section>
          </>}
          {part === 'tools' && <><p>{w.toolsAbout}</p>
            <ul className="spd-list spd-tools">{SITES.map(([id, name, address]) => { const own = name === product.name, has = about?.sites[id]; return <li key={id}><div>{own ? <b translate="no">{name}</b> : <a href={address} target="_blank" rel="noopener" translate="no">{name}</a>}<small>{own ? w.this : about ? has ? w.has(d.day(has.at)) : w.hasNot : ''}</small></div></li> })}</ul></>}
          {part === 'cookies' && <Suspense fallback={<p>{w.loading}</p>}><CookiePanel lang={lang} /></Suspense>}
        </>}
      </div>
    </div>
  )
}

function Head({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  return <div className="spd-head"><h3>{title}</h3>{more && <button type="button" className="spa-link" onClick={onMore}>{more}</button>}</div>
}

interface Names { w: DeskWords; d: Dates; lang: Lang; desk: Desk | null }

/** One line of the history. */
function Line({ e, w, d, lang, desk, dated, remove }: Names & { e: Entry; dated?: boolean; remove?: () => void }) {
  const kind = say(desk?.kinds[e.kind], lang)
  const name = e.name || kind
  // Where only the page is known and not the work itself, the link must not promise more.
  const open = e.data !== undefined || /[?#]|\/(links|my)\//.test(e.open ?? '') ? w.open : w.page
  return (
    <li>
      <div><b translate="no">{name}</b><small>{big([name !== kind && kind, w.how[e.how], e.times && w.times(e.times)].filter(Boolean).join(', '))}</small>{e.about && <small translate="no">{e.about}</small>}</div>
      <div className="spd-when"><time dateTime={new Date(e.at).toISOString()}>{dated ? d.both(e.at) : d.clock(e.at)}</time><Ends ends={e.ends} w={w} d={d} /></div>
      {(e.open || remove) && <div className="spd-do">{e.open && <a href={e.open} aria-label={`${name}: ${open}`} onClick={(x) => { sessionStorage.setItem(AGAIN, e.i); reopen(x, desk, e.data) }}>{open}</a>}{remove && <button type="button" className="spa-x" aria-label={w.removeOne(name)} title={w.removeOne(name)} onClick={remove}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9M14.5 5.5l-9 9" /></svg></button>}</div>}
    </li>
  )
}
/** Puts the asked work where the tool reads it, and opens its page. Tools write their old text once more while they close, so this comes after it too. */
function reopen(e: MouseEvent<HTMLAnchorElement>, desk: Desk | null, data: unknown) {
  if (data === undefined || !desk?.again || e.metaKey || e.ctrlKey || e.shiftKey) return
  const all = desk.again(data)
  if (!all) return
  e.preventDefault()
  const put = () => { for (const [name, raw] of Object.entries(all)) localStorage.setItem(name, raw) }
  try { put() } catch { return }
  addEventListener('pagehide', put)
  document.addEventListener('visibilitychange', put)
  const to = new URL(e.currentTarget.href)
  if (to.pathname !== location.pathname) location.assign(to)
  else { history.replaceState(null, '', to); location.reload() }
}
/** Tells the page that opens which line of the history was asked for. Its `data` is in localStorage under "sparow-history". */
export const AGAIN = 'sparow-again'

function Past({ history, w, d, lang, desk, product, said, done }: Names & { history: ReturnType<typeof parse>; product: Product; said: string; done: (said: string) => void }) {
  const [find, setFind] = useState(''), [kind, setKind] = useState(''), [most, setMost] = useState(30), [sure, setSure] = useState(false)
  const tick = useId()
  const kinds = [...new Set(history.list.map((e) => e.kind))]
  const words = find.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const fits = history.list.filter((e) => (!kind || e.kind === kind) && words.every((x) => `${e.name ?? ''} ${e.about ?? ''} ${say(desk?.kinds[e.kind], lang)} ${d.day(e.at)}`.toLocaleLowerCase().includes(x)))
  const now = new Date(), today = dayKey(now), yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const days = new Map<string, Entry[]>()
  for (const e of fits.slice(0, most)) { const k = dayKey(new Date(e.at)); days.set(k, [...days.get(k) ?? [], e]) }
  const table = () => {
    // A cell that begins like a formula must stay a text in Excel.
    const cell = (x: string) => `"${(/^[=+\-@\t\r]/.test(x) ? `'${x}` : x).replace(/"/g, '""')}"`
    const rows = [w.cols, ...fits.map((e) => [dayKey(new Date(e.at)), d.clock(e.at), say(desk?.kinds[e.kind], lang), e.name ?? '', e.about ?? '', big(w.how[e.how]), e.ends === 'never' ? w.never : e.ends ?? ''])]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }))
    a.download = `${product.name}-history-${today}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  return <>
    {history.off && <p className="spa-note">{w.off}</p>}
    <p className="spa-good" role="status">{said}</p>
    {history.list.length > 5 && <div className="spd-find">
      <label className="spa-field"><span>{w.find}</span><input type="search" value={find} onChange={(e) => { setFind(e.target.value); setMost(30) }} /></label>
      {kinds.length > 1 && <label className="spa-field"><span>{w.kind}</span><select value={kind} onChange={(e) => { setKind(e.target.value); setMost(30) }}><option value="">{w.every}</option>{kinds.map((k) => <option key={k} value={k}>{say(desk?.kinds[k], lang) || k}</option>)}</select></label>}
    </div>}
    {!history.list.length ? !history.off && <p>{w.quiet}</p> : !fits.length ? <p>{w.noneFound}</p> : [...days].map(([day, list]) => (
      <section key={day}><Head title={day === today ? w.today : day === yesterday ? w.yesterday : d.day(day)} /><ul className="spd-list">{list.map((e) => <Line key={e.i} e={e} {...{ w, d, lang, desk }} remove={() => drop(e.i)} />)}</ul></section>
    ))}
    {fits.length > most && <button type="button" className="spa-plain" onClick={() => setMost(most + 60)}>{w.more}</button>}
    <div className="spd-foot">
      <label className="spa-tick" htmlFor={tick}><input id={tick} type="checkbox" checked={!history.off} onChange={(e) => keepHistory(e.target.checked)} /><span>{w.keep}<small>{w.keepAbout}</small></span></label>
      {history.list.length > 0 && (sure
        ? <div className="spd-sure" role="group" aria-label={w.clearSure}><p>{w.clearSure}</p><button type="button" className="spa-main spa-danger" onClick={() => { clear(); setSure(false); done(w.cleared) }}>{w.yes}</button><button type="button" className="spa-plain" onClick={() => setSure(false)}>{w.no}</button></div>
        : <p><button type="button" className="spa-link" onClick={table}>{w.csv}</button><button type="button" className="spa-link" onClick={() => setSure(true)}>{w.clear}</button></p>)}
    </div>
  </>
}

/** Things of one sort that are saved, such as bills. */
function Rows({ shelf, most, w, d, lang, desk, more }: Names & { shelf: Shelf; most: number; more?: () => void }) {
  const [all, setAll] = useState(false)
  const rows = all ? shelf.rows : shelf.rows.slice(0, most)
  const one = (r: Row, i: number) => (
    <li key={`${i} ${r.name}`}>
      <div>{r.href ? <a href={r.href} translate="no" onClick={(x) => { if (r.i) sessionStorage.setItem(AGAIN, r.i); reopen(x, desk, r.data) }}>{r.name}</a> : <b translate="no">{r.name}</b>}{r.about && <small>{r.about}</small>}</div>
      <div className="spd-when">{r.at !== undefined && r.at !== '' && <time dateTime={time(r.at).toISOString()}>{d.day(r.at)}</time>}{r.state && <span data-tone={r.state.tone}>{say(r.state.text, lang)}</span>}<Ends ends={r.ends} w={w} d={d} /></div>
    </li>
  )
  return (
    <section>
      <Head title={`${say(shelf.title, lang)}${shelf.rows.length ? ` (${shelf.rows.length})` : ''}`} more={more && shelf.rows.length > most ? w.all : ''} onMore={more} />
      {rows.length ? <ul className="spd-list">{rows.map(one)}</ul> : <p>{say(shelf.empty, lang)}</p>}
      {!more && shelf.rows.length > rows.length && <button type="button" className="spa-link" onClick={() => setAll(true)}>{w.rows(shelf.rows.length)}</button>}
      {!more && shelf.href && <p><a href={shelf.href}>{say(shelf.open, lang) || say(shelf.title, lang)}</a></p>}
    </section>
  )
}
