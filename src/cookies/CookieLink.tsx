import { useEffect, useState, type ComponentProps, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { felt } from '../felt/on'
import { asking, chosen } from './choice'
import { likelyEurope } from './google'

type Late = ComponentType<ComponentProps<typeof import('./Late').default>>
const LINK: Record<string, string> = { en: 'Cookies', hi: 'कुकी', gu: 'કૂકી' }

/** The way to the cookie choices at the bottom of every page. On a first visit it also shows a small notice, where the page has ads. */
export function CookieLink({ lang = 'en', ads, className, start = false }: { lang?: string; /** Whether this build shows ads. Without them there is nothing to ask. */ ads: boolean; className?: string; /** For pages that load this button only after a click: open at once. */ start?: boolean }) {
  const [Part, setPart] = useState<Late | null>(null), [open, setOpen] = useState(start), [note, setNote] = useState(false)
  const load = (asked = true) => import('./Late').then((m) => setPart(() => m.default as Late), () => {
    if (asked) location.href = `${document.querySelector<HTMLAnchorElement>('a[href$="/privacy"]')?.href ?? '/privacy'}#cookies`
    // Nothing is asked now, so the guide need not wait. The next page asks again.
    else asking(false)
  })
  // This button is on every page, so the question after finished work starts from here too. In a file of its own, for a quick first load.
  useEffect(() => { if (felt && !navigator.webdriver) void import('../felt/watch').then((m) => m.watchFelt(), () => { /* nobody waits for it */ }) }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (start) void load() }, [])
  useEffect(() => {
    // Google asks in Europe. Test browsers are left alone, like the first-visit guide does it.
    if (!ads || navigator.webdriver || likelyEurope()) return
    if (chosen()) return
    try { localStorage.getItem('sparow-cookies') } catch { return }
    asking(true)
    // When the page is there, and never over the guide or another window.
    const wait = setInterval(() => { if (document.hidden || document.querySelector('.driver-active, .tour-card, dialog[open]')) return; clearInterval(wait); setNote(true); void load(false) }, 1500)
    return () => clearInterval(wait)
  }, [ads])
  return <><button type="button" className={className} aria-haspopup="dialog" onClick={() => { setOpen(true); if (!Part) void load() }}>{LINK[lang] ?? LINK.en}</button>{Part && (open || note) && <Part lang={(lang in LINK ? lang : 'en') as 'en'} open={open} note={note} close={() => { asking(false); setOpen(false); setNote(false) }} portal={createPortal} />}</>
}
