import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import type { createPortal } from 'react-dom'
import { Cross } from './Fields'
import { theSync } from './desk'
import { early } from './early'
import { add, WORK_DONE, type Done } from './history'
import { BEFORE, recall, type Before } from './memory'
import { print } from './print'
import { HELLO } from './sync'
import type { Lang, Product } from './types'
import { words } from './words'
import './account.css'

/** The window itself comes when somebody opens it. A signed-in visit that never does needs only the rest. */
const Window = lazy(() => import('./Window'))

/** Read once for this page: a second look would find nothing. */
const arrived = (() => { try { const yes = sessionStorage.getItem(HELLO) === '1'; sessionStorage.removeItem(HELLO); return yes } catch { return false } })()

/** What the dashboard put away when it opened something else, as long as it was the person's own and is not here any more. */
async function putAway(product: Product): Promise<[bare: boolean, back: Before | null]> {
  let bare = false
  try {
    const b = JSON.parse(sessionStorage.getItem(BEFORE) ?? 'null') as Before | null
    if (!b || !recall()?.on || recall()?.uid !== b.uid) { sessionStorage.removeItem(BEFORE); return [false, null] }
    bare = !!b.bare
    for (const [name, raw] of Object.entries(b.all)) {
      const item = product.items.find((i) => i.name === name)
      if (raw !== null && print(raw) !== print(localStorage.getItem(name)) && (await item?.mine?.(raw) ?? true)) return [bare, b]
    }
  } catch { /* nothing to offer */ }
  return [bare, null]
}
function bringBack(b: Before) {
  // Somebody else may have signed in since.
  if (recall()?.uid !== b.uid) { sessionStorage.removeItem(BEFORE); return }
  const put = () => { for (const [name, raw] of Object.entries(b.all)) if (raw === null) localStorage.removeItem(name); else localStorage.setItem(name, raw); sessionStorage.removeItem(BEFORE) }
  try { put() } catch { return }
  // The page writes its own text once more while it closes.
  addEventListener('pagehide', put)
  document.addEventListener('visibilitychange', put)
  const to = new URL(b.from, location.origin)
  if (to.pathname !== location.pathname) location.assign(to)
  else { history.replaceState(null, '', to); location.reload() }
}

/** The account window, and a small bar for what cannot wait until somebody opens it. */
export default function Account({ product, lang, portal, open, show, changed }: { product: Product; lang: Lang; portal: typeof createPortal; open: boolean; show: (open: boolean) => void; changed: () => void }) {
  const [sync] = useState(() => theSync(product))
  const status = useSyncExternalStore(sync.subscribe, () => sync.status)
  const [hello, setHello] = useState(arrived)
  const [before, setBefore] = useState<Before | null>(null), [bare, setBare] = useState(false)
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
  useEffect(() => { let on = true; void putAway(product).then(([no, b]) => { if (on) { setBare(no); setBefore(b) } }); return () => { on = false } }, [product])
  // Whoever signs out or in here takes the offer away with them.
  const mine = before && recall()?.on && recall()?.uid === before.uid ? before : null
  const enough = () => { sessionStorage.removeItem(BEFORE); setBefore(null); setBare(false) }
  useEffect(() => { if (!before && !bare) return; const w = setTimeout(enough, 90_000); return () => clearTimeout(w) }, [before, bare])
  useEffect(() => { if (!hello) return; const w = setTimeout(() => setHello(false), 7000); return () => clearTimeout(w) }, [hello])
  // The button in the header follows what happens here.
  useEffect(changed, [status, open]) // eslint-disable-line react-hooks/exhaustive-deps
  // Somebody who never signed in here only looked at the window: they are not told that they are signed out.
  const say: '' | 'newer' | 'choose' | 'signin' = open || away === status ? '' : status === 'newer' || status === 'choose' || status === 'signin' && !sync.left && recall() ? status : ''
  const note = say ? t.status[say]() : mine || bare ? [bare && t.bare, mine && t.before].filter(Boolean).join(' ') : hello ? t.hello : ''
  return portal(
    // A header may close its menu on every click. A click in here is not one of the page's.
    <div className="spa" lang={lang} onClick={(e) => e.stopPropagation()}>
      {open && <Suspense fallback={null}><Window product={product} lang={lang} sync={sync} close={() => show(false)} /></Suspense>}
      <div className="spa-bar" role="status" hidden={!note || open}>
        <p>{note}</p>
        {say === 'newer' && <button type="button" className="spa-main" onClick={() => void sync.show()}>{t.showNew}</button>}
        {(say === 'choose' || say === 'signin') && <button type="button" className="spa-main" onClick={() => show(true)}>{say === 'choose' ? t.choose : t.signin}</button>}
        {!say && mine && <button type="button" className="spa-main" onClick={() => bringBack(mine)}>{t.bring}</button>}
        <button type="button" className="spa-x" aria-label={t.close} onClick={() => { if (!say && (mine || bare)) return enough(); setHello(false); setAway(status) }}><Cross /></button>
      </div>
    </div>, document.body)
}

