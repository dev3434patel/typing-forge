import './offline'
/**
 * On a phone, Back closes what is open before it leaves the page. Every `showModal()` is covered by itself; a sheet made of
 * plain elements says so with `useBack` or `hold`. The same file is in every Sparow product: change it in
 * sparow-suite/fix-kit, then copy. Load it late, it only has to be here before somebody presses Back.
 *
 * Each open thing gets one step in the browser's history, and `history.state` holds how many. After every change the number
 * that is open is compared with the number of steps, a moment later, so a window that closes to open the next one costs nothing.
 */
const MARK = 'sparowOpen'
interface Layer { close: () => void; there: () => boolean; asked?: boolean }
const layers: Layer[] = []

type State = Record<string, unknown> | null
const markOf = (state: unknown) => { const n = (state as State)?.[MARK]; return typeof n === 'number' ? n : null }
let steps = 0
/** Where the browser stands in its list of pages, to tell Forward from Back. Older browsers do not say it, there every step counts as Back. */
const nav = (globalThis as { navigation?: { currentEntry?: { index: number } | null; canGoForward?: boolean; activation?: { from?: { index: number } | null; navigationType?: string } | null } }).navigation
const spot = () => nav?.currentEntry?.index ?? -1
let stood = spot(), ahead = false
/** Our own step back is on its way: its popstate is nobody's Back. */
let going: ReturnType<typeof setTimeout> | undefined
/** The site went to another page while that step was on its way. The step leads away from it, so it is written again. */
let missed: { state: unknown; url: string } | undefined
let leaving = false, own = false
let here = ''
let timer: ReturnType<typeof setTimeout> | undefined, look: ReturnType<typeof setInterval> | undefined

function open() {
  for (let i = layers.length; i--;) if (!layers[i]!.there()) layers.splice(i, 1)
  if (!layers.length) { clearInterval(look); look = undefined }
  return layers.filter((l) => !l.asked).length
}
const soon = (ms = 0) => { clearTimeout(timer); timer = setTimeout(settle, ms) }

function write(how: 'pushState' | 'replaceState', mark: number, url?: string) {
  own = true
  try { history[how]({ ...(history.state as State), [MARK]: mark }, '', url) } finally { own = false }
}
/** Closing things takes the address back too, but a tool may have written its work into it. */
function sameAddress(url: string) { if (url && location.href !== url) write('replaceState', steps, url); here = location.href }

function settle(sure = false) {
  if (going || leaving) return
  const now = open()
  // Forward came to a step that has nothing open any more: the page that was asked for lies behind it.
  const on = ahead && now < steps && nav?.canGoForward
  ahead = false
  if (on) { steps = now; history.go(1); return }
  if (now > steps) {
    if (markOf(history.state) === null) write('replaceState', steps)
    // The browser would scroll by itself on the way back.
    history.scrollRestoration = 'manual'
    while (steps < now) write('pushState', ++steps)
  } else if (now < steps) {
    // A link in a window closes it as well. A step back now would call that page off.
    if (!sure) { clearTimeout(timer); timer = setTimeout(() => settle(true), 60); return }
    const url = location.href, by = steps - now
    going = setTimeout(() => { going = undefined; missed = undefined }, 1000)
    steps = now
    here = url
    history.go(-by)
  }
  if (!steps && !now) history.scrollRestoration = 'auto'
}

function onPop(e: PopStateEvent) {
  // Some sites send this event themselves after pushState, to tell their router. That is no step of the browser.
  if (!e.isTrusted) return
  const mark = markOf(e.state), at = spot()
  ahead = !going && at > stood
  stood = at
  if (going) {
    clearTimeout(going)
    going = undefined
    e.stopImmediatePropagation()
    if (missed) {
      const { state, url } = missed
      missed = undefined
      own = true
      try { if (location.href !== url) history.pushState(state, '', url) } finally { own = false }
      steps = markOf(state) ?? 0
      soon()
      return
    }
    sameAddress(here)
    soon()
    return
  }
  // A step that is not ours, such as a link to a place on the page.
  if (mark === null) { steps = 0; ahead = false; here = location.href; return }
  const now = open()
  const before = steps
  steps = mark
  if (now > mark) {
    e.stopImmediatePropagation()
    const url = here
    const top = layers.filter((l) => !l.asked).slice(mark).reverse()
    for (const layer of top) { layer.asked = true; layer.close() }
    sameAddress(url)
    // A window may refuse, to ask about unsaved work. Then it counts again.
    setTimeout(() => { for (const layer of top) layer.asked = false; soon() }, 400)
  } else if (mark > now) {
    // Nothing is open for this step any more: walk over it. It can be the way back from another page, so the site's router
    // has to hear of it. This step has the address and the state of the page it lies on, and the walk itself stays silent.
    here = location.href
    soon()
  } else if (before) { e.stopImmediatePropagation(); sameAddress(here) } else here = location.href
}

/** Something is open now. Gives back a function that says it is closed. */
export function hold(close: () => void, there: () => boolean = () => true): () => void {
  const layer: Layer = { close, there }
  layers.push(layer)
  look ??= setInterval(() => { if (open() !== steps) soon() }, 400)
  soon()
  return () => { const at = layers.indexOf(layer); if (at >= 0) layers.splice(at, 1); soon() }
}

/** A window that has an address of its own, such as `#find`, is closed by Back already. It says so with `data-own-back`. */
function holdDialog(d: HTMLDialogElement) {
  if (d.dataset.ownBack !== undefined) return
  const done = hold(() => {
    // The same as the Esc key: the window may say no.
    if (d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.open) d.close()
  }, () => d.open && d.isConnected)
  d.addEventListener('close', () => done(), { once: true })
}

if (typeof window !== 'undefined' && !(window as { sparowBack?: boolean }).sparowBack) {
  (window as { sparowBack?: boolean }).sparowBack = true
  here = location.href
  addEventListener('popstate', onPop, true)
  addEventListener('hashchange', () => { here = location.href })
  addEventListener('beforeunload', () => { leaving = true; history.scrollRestoration = 'auto'; setTimeout(() => { leaving = false }, 8000) })
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; steps = markOf(history.state) ?? 0; soon(60) } })
  for (const how of ['pushState', 'replaceState'] as const) {
    const real = history[how].bind(history)
    history[how] = (state: unknown, title: string, url?: string | URL | null) => {
      // A tool that writes its address may drop our number. A page change by the site's own router starts again at none.
      if (!own && how === 'replaceState' && markOf(history.state) !== null) state = { ...(state as State), [MARK]: markOf(history.state) }
      if (!own && how === 'pushState') steps = 0
      real(state, title, url)
      here = location.href
      stood = spot()
      if (!own && going && (missed || how === 'pushState')) missed = { state, url: here }
    }
  }
  const show = HTMLDialogElement.prototype.showModal
  HTMLDialogElement.prototype.showModal = function () { const was = this.open; show.call(this); if (!was) holdDialog(this) }
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) if (d.matches(':modal')) holdDialog(d)
  // The page was opened again on a step of ours, with nothing open.
  steps = markOf(history.state) ?? 0
  const from = nav?.activation
  ahead = from?.navigationType === 'traverse' && !!from.from && from.from.index < stood
  if (steps) soon(300)
}
