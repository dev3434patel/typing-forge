/**
 * The first-visit guide. On the first visit a small card offers a walk over the page, and the footer link opens it again
 * at any time. This file is all that a page loads at the start. The same files are in every Sparow product, only steps.ts differs.
 */
export const HASH = '#tour'
/** What the browser remembers: "done", or how often the card was shown without an answer. */
export const KEY = 'sparow-tour'
const MOST = 3

/** The link for the footer. */
export const tourLink = { en: { href: '/' + HASH, label: 'Show me around' }, hi: { href: '/hi' + HASH, label: 'परिचय देखें' } }

export function remember(value?: string) {
  try {
    if (value === undefined) return localStorage.getItem(KEY)
    localStorage.setItem(KEY, value)
    return value
  } catch {
    // No storage: then the card is never offered, or it would come on every page.
    return 'done'
  }
}

/** Starts to listen. Call it once, in the browser. */
export function watchTour() {
  const load = () => import('./guide')
  let busy = false
  // An answer to the cookie notice is no work yet.
  for (const act of ['pointerdown', 'keydown']) addEventListener(act, (e) => { if (!(e.target as Partial<Element> | null)?.closest?.('.spc-root')) busy = true }, true)

  /** The address asks for the guide. The tool may still be on its way. */
  const asked = async (tries = 30) => {
    if (location.hash !== HASH) return
    const guide = await load().catch(() => null)
    if (!guide || await guide.start()) { history.replaceState(history.state, '', location.pathname + location.search); return }
    if (tries) setTimeout(() => void asked(tries - 1), 250)
  }
  addEventListener('hashchange', () => void asked())
  document.addEventListener('click', (e) => {
    const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(`a[href$="${HASH}"]`)
    if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    // A page without the tool cannot show it, so the link goes to the page that can.
    void load().then((guide) => guide.start()).catch(() => false).then((shown) => { if (!shown) location.assign(link.href) })
  }, true)

  if (location.hash === HASH) {
    // The page is first taken over by its code. Marks that the guide sets before that would be lost, and in Next the address too.
    const ready = () => setTimeout(() => void asked(), 600)
    if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true })
    return
  }
  // The card stays away from the browser tests and the scripts that take pictures. They can open the guide with its link.
  if (navigator.webdriver) return
  const before = remember()
  if (before === 'done' || Number(before) >= MOST) return
  // Not before the page is at rest, and not when somebody has already begun to work.
  const greet = async (tries = 4): Promise<void> => {
    // First the cookie notice, ours or Google's, then this card. Two of them at once would cover the page.
    if (document.documentElement.dataset.cookies || document.querySelector('.fc-consent-root, .fc-message-root')) { setTimeout(() => void greet(tries), 700); return }
    const guide = busy ? null : await load().catch(() => null)
    // The tool can come later than the page. A page without one stays quiet.
    if (guide && !busy && !guide.offer() && tries) setTimeout(() => void greet(tries - 1), 1500)
  }
  setTimeout(() => void greet(), 1500)
}
