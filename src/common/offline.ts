/**
 * One message for every part of the site that could not be fetched. Parts loaded with `part` or `lazy` of part.ts wait, and
 * come by themselves when the internet is back. After any other `import()` that failed and that nobody caught, "Try again"
 * presses the same button once more. The same file is in every Sparow product: change it in sparow-suite/fix-kit, then copy.
 */
type Said = [lost: string, again: string, bad: string, reload: string, back: string, close: string]
const en: Said = ['No internet. Try again when you are connected.', 'Try again', 'This part could not be loaded.', 'Load the page again', 'You are connected again.', 'Close']
const others: Partial<Record<string, Said>> = {
  hi: ['इंटरनेट नहीं है। जुड़ने के बाद फिर कोशिश करें।', 'फिर कोशिश करें', 'यह हिस्सा नहीं खुल सका।', 'पेज फिर से खोलें', 'इंटरनेट वापस आ गया है।', 'बंद करें'],
  gu: ['ઇન્ટરનેટ નથી. જોડાયા પછી ફરી પ્રયાસ કરો.', 'ફરી પ્રયાસ કરો', 'આ ભાગ ખૂલી શક્યો નહીં.', 'પેજ ફરી ખોલો', 'ઇન્ટરનેટ પાછું આવ્યું છે.', 'બંધ કરો'],
}
const LOST = /dynamically imported module|module script failed|preload CSS|ChunkLoadError|loading (css )?chunk|load chunk/i

type Asked = [load: () => Promise<unknown>, done: (part: unknown) => void]
/** Filled by part.ts, also before this file is here. */
const asked = () => ((window as { sparowAsked?: Asked[] }).sparowAsked ??= [])

let box: HTMLElement | undefined, timer: ReturnType<typeof setInterval> | undefined
/** The button that was pressed last, and when. */
let pressed: HTMLElement | undefined, at = 0
/** Failed although there is internet. Older browsers never ask twice for a file that failed: then only a new page helps. */
let tries = 0, last = 0
const count = () => { if (navigator.onLine && Date.now() - last > 1000) { tries++; last = Date.now() } }
const broken = new Set<HTMLLinkElement>()

function hide() { clearInterval(timer); box?.remove(); box = undefined }
function show(back = false) {
  hide()
  const w = others[document.documentElement.lang.slice(0, 2)] ?? en
  const again = navigator.onLine && tries > 1, el = (box = document.createElement('div')), said = document.createElement('p')
  el.className = 'sparow-offline no-print'
  el.popover = 'manual'
  el.style.cssText = 'position:fixed;inset:auto auto max(16px,env(safe-area-inset-bottom)) 50%;transform:translateX(-50%);z-index:2147483000;display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);margin:0;padding:8px 8px 8px 18px;border:1px solid #59636e;border-radius:14px;background:#1b2128;color:#fff;font-size:15px;line-height:1.4;box-shadow:0 8px 28px #0006'
  said.setAttribute('role', 'status')
  said.style.cssText = 'margin:0;flex:1 1 auto;color:inherit'
  const button = (text: string, run: () => void, look: string) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.style.cssText = `min-height:44px;padding:0 14px;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;${look}`
    b.addEventListener('click', (e) => { e.stopPropagation(); run() })
    return b
  }
  el.append(said, button(w[again ? 3 : 1], () => { if (again) location.reload(); else void retry(true) }, 'border:0;background:#fff;color:#1b2128'), button(w[5], hide, 'border:1px solid #59636e;background:none;color:#fff'))
  // Behind an open window nothing can be pressed, so the message stands in that window.
  const place = () => { const home = [...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body; if (el.parentNode !== home) { home.append(el); el.showPopover?.() } }
  place()
  timer = setInterval(place, 400)
  // Written after the box is on the page, or screen readers stay silent.
  setTimeout(() => { said.textContent = back ? w[4] : navigator.onLine ? w[2] : w[0] }, 30)
}

/** Styles that could not be fetched are never asked for again by the page itself. */
const mend = () => Promise.all([...broken].map((old) => new Promise<void>((done) => {
  broken.delete(old)
  // Next takes the failed link away and makes a new one itself.
  if (!old.isConnected) return done()
  const link = old.cloneNode() as HTMLLinkElement
  link.addEventListener('load', () => done())
  link.addEventListener('error', () => done())
  old.replaceWith(link)
})))

/** newly: the internet came back while the last try was still running. */
let busy = false, newly = false
async function retry(byHand = false, quiet = false): Promise<void> {
  if (busy) return
  busy = true
  newly = false
  const list = asked().splice(0), press = byHand && !list.length ? pressed : undefined
  await mend()
  await Promise.all(list.map(([load, done]) => load().then(done, () => { asked().push([load, done]) })))
  busy = false
  if (asked().length) { if (newly) return retry(); if (!quiet) { count(); show() } return }
  if (list.length) tries = 0
  if (list.length || byHand) hide()
  if (press?.isConnected) press.click()
}
/** With internet a lost file is asked for twice more, after a moment and without a word: a broken connection is soon a new one. */
let waiting = false
async function quietly() {
  if (waiting) return
  waiting = true
  for (const ms of [700, 2500]) if (navigator.onLine && asked().length) {
    await new Promise((go) => setTimeout(go, ms))
    await retry(false, true)
  }
  waiting = false
  if (asked().length) failed(60_000)
}
/** Something that nobody pressed for, such as a picture further down, waits without a word. */
const failed = (within: number) => { if (Date.now() - at > within) return; count(); show() }

if (typeof window !== 'undefined') {
  addEventListener('click', (e) => {
    const b = (e.target as Element | null)?.closest?.<HTMLElement>('button, a, label, summary, [role="button"]')
    if (!b || b.closest('.sparow-offline')) return
    pressed = b
    at = Date.now()
    if (broken.size) void mend()
  }, true)
  addEventListener('error', (e) => { if (e.target instanceof HTMLLinkElement && e.target.rel === 'stylesheet') broken.add(e.target) }, true)
  addEventListener('sparow:asked', () => void quietly())
  addEventListener('unhandledrejection', (e) => {
    const why = e.reason as { name?: string; message?: string } | undefined
    if (LOST.test(`${why?.name} ${why?.message}`)) failed(30_000)
  })
  addEventListener('online', () => {
    tries = 0
    newly = true
    if (busy) return
    if (asked().length) void retry()
    else { void mend(); if (box) { show(true); const now = box; setTimeout(() => { if (box === now) hide() }, 10_000) } }
  })
  // Something was pressed before this file was here.
  if (asked().length) { if (navigator.onLine) void quietly(); else show() }
}
