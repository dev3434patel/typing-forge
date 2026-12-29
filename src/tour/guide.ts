import 'driver.js/dist/driver.css'
import './tour.css'
import { remember } from './index'
import { bar, hello, steps } from './steps'
import { words, type Lang } from './words'

const speak = (): Lang => { const l = document.documentElement.lang.slice(0, 2); return l in hello ? l as Lang : 'en' }

/** On the page and not put away. A closed sheet on a phone waits below the edge of the screen. */
function visible(el: Element) {
  const box = el.getBoundingClientRect()
  if (box.width < 2 || box.height < 2 || !(el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true)) return false
  for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') return box.top < innerHeight && box.bottom > 0 && box.left < innerWidth && box.right > 0
  return true
}
/** The first of these places that this screen shows. */
function find(on: string | string[] = []) {
  for (const place of [on].flat()) for (const el of document.querySelectorAll(place)) if (visible(el)) return el
  return null
}

let card: HTMLElement | null = null
let running = false
/** Where the visitor was writing before the card took the click. */
let place: HTMLElement | null = null
/** Goes back there, so a typing page is ready at once. Not on a phone, where the keyboard would jump up. */
const goBack = () => { if (place?.isConnected && matchMedia('(pointer: fine)').matches) place.focus({ preventScroll: true }); place = null }

/** The small line of the first visit: one sentence and one button in the corner. It takes no focus, and leaves at the first touch of the page. False when the tool is not on the page. */
export function offer(): boolean {
  if (card || running) return true
  if (document.querySelector('dialog[open], [aria-modal="true"]') || !find(steps[0]?.on)) return false
  const lang = speak(), w = words[lang], [title] = hello[lang] ?? hello.en
  const make = <T extends keyof HTMLElementTagNameMap>(tag: T, name: string, say = '') => { const el = document.createElement(tag); el.className = name; el.textContent = say; return el }
  const box = make('aside', 'tour tour-card no-print')
  box.setAttribute('aria-label', title)
  const go = make('button', 'tour-go', w.go), no = make('button', 'tour-no')
  no.setAttribute('aria-label', w.no)
  no.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>'
  box.append(make('p', 'tour-title', title), go, no)
  const lift = () => {
    const low = bar ? find(bar)?.getBoundingClientRect() : null
    box.style.setProperty('--tour-lift', `${low && low.top > innerHeight * 0.6 && low.top < innerHeight ? innerHeight - low.top : 0}px`)
  }
  // Somebody who starts to work needs no introduction now. It comes again on the next visit.
  const work = (e: Event) => { if (!box.contains(e.target as Node) && (e.type !== 'keydown' || (e as KeyboardEvent).key.length === 1)) close() }
  const signs = ['input', 'keydown', 'pointerdown']
  const close = () => { box.remove(); card = null; removeEventListener('resize', lift); for (const sign of signs) document.removeEventListener(sign, work, true) }
  go.addEventListener('click', () => { close(); void start() })
  no.addEventListener('click', () => { close(); remember('done'); if (!running) goBack() })
  box.addEventListener('pointerdown', () => { const now = document.activeElement; if (now instanceof HTMLElement && now !== document.body && !box.contains(now)) place = now }, true)
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') no.click() })
  addEventListener('resize', lift)
  for (const sign of signs) document.addEventListener(sign, work, true)
  lift()
  document.documentElement.dataset.said = String(Date.now())
  document.body.append(card = box)
  remember(String(Number(remember()) + 1 || 1))
  return true
}

/** Walks over the page. False when the tool is not on it. */
export async function start(): Promise<boolean> {
  if (running) return true
  const lang = speak(), w = words[lang]
  const here = steps.filter((s) => find(s.on))
  if (here[0] !== steps[0]) return false
  running = true
  card?.querySelector<HTMLElement>('.tour-no')?.click()
  try {
    const { driver } = await import('driver.js')
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    // The page listens to keys too, some of them type. While the guide is open they end here. Tab, Enter and the arrows still work in it.
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') guide.destroy()
      else if (e.key.length === 1 && e.key !== ' ') e.preventDefault()
    }
    const guide = driver({
      steps: here.map((s, i) => {
        const [title, text] = s[lang] ?? s.en
        return { element: () => find(s.on)!, popover: { title, description: i === here.length - 1 ? `${text}<small>${w.again}</small>` : text, side: s.side, align: s.align } }
      }),
      animate: !calm, smoothScroll: false, skipMissingElement: true, disableActiveInteraction: true,
      overlayColor: '#0b1020', overlayOpacity: 0.55, stagePadding: 6, stageRadius: 8, popoverOffset: 12, popoverClass: 'tour',
      showProgress: true, progressText: w.count, nextBtnText: w.next, prevBtnText: w.back, doneBtnText: w.done, closeBtnLabel: w.close,
      onDestroyed: () => { running = false; removeEventListener('keydown', keys, true); goBack() },
    })
    addEventListener('keydown', keys, true)
    guide.drive()
    remember('done')
    return true
  } catch (e) { running = false; throw e }
}
