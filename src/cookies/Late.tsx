import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import type { createPortal } from 'react-dom'
import type { Lang } from '../account/types'
import { asking, choose, type AdChoice } from './choice'
import { giveWay } from './ask'
import { cookieWords } from './words'
import './cookies.css'

/** Without the network the privacy page may still be in the browser, and it says the same. */
const Lost = ({ lang }: { lang: Lang }) => <div className="spc"><p role="alert">{cookieWords(lang).lost} <a href={`${document.querySelector<HTMLAnchorElement>('a[href$="/privacy"]')?.href ?? '/privacy'}#cookies`}>{cookieWords(lang).page}</a></p></div>
const Panel = lazy<ComponentType<{ lang: Lang }>>(() => import('./Panel').catch(() => ({ default: Lost })))
const Cross = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>

/** The window with the choices, and the small notice for a first visit. */
export default function Late({ lang, open, close, note, portal }: { lang: Lang; open: boolean; close: () => void; note: boolean; portal: typeof createPortal }) {
  const w = cookieWords(lang)
  const [asked, setAsked] = useState(note), [more, setMore] = useState(false)
  // Two messages about cookies never stand on one page: Google's own one wins. Before the first paint, so that nothing flashes.
  useLayoutEffect(() => (asked ? giveWay(() => { asking(false); setAsked(false) }) : undefined), [asked])
  const pick = (ads: AdChoice) => { choose(ads); setAsked(false) }
  const show = open || more
  return portal(
    <div className="spc-root" lang={lang} onClick={(e) => e.stopPropagation()}>
      {asked && !show && <section className="spc-bar" aria-label={w.link}><p>{w.bar}</p><div><button type="button" onClick={() => pick('all')}>{w.all}</button><button type="button" onClick={() => pick('plain')}>{w.less}</button><button type="button" className="spc-link" onClick={() => setMore(true)}>{w.choose}</button></div></section>}
      {show && <Window lang={lang} close={() => { setMore(false); setAsked(false); close() }} />}
    </div>, document.body)
}

function Window({ lang, close }: { lang: Lang; close: () => void }) {
  const w = cookieWords(lang), box = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal() }, [])
  return (
    <dialog ref={box} className="spc-window" aria-labelledby="spc-head" onClose={close}>
      <header><h2 id="spc-head">{w.head}</h2><button type="button" className="spc-x" aria-label={w.close} onClick={() => box.current?.close()}><Cross /></button></header>
      <Suspense fallback={null}><Panel lang={lang} /></Suspense>
    </dialog>
  )
}
