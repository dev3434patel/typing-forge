import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import type { createPortal } from 'react-dom'
import { signedInAs, tell, waiting, watchMemory } from './memory'
import { Quiet } from './Quiet'
import './early'
import './touched'
import type { Lang, Product } from './types'
import './button.css'

const Account = lazy(() => import('./Account'))
const BUTTON: Record<Lang, [signIn: string, account: string]> = { en: ['Sign in', 'Account'], hi: ['साइन इन', 'अकाउंट'], gu: ['સાઇન ઇન', 'એકાઉન્ટ'] }

const LOST: Record<Lang, string> = { en: 'The account window did not load. Check your internet and open this page again.', hi: 'अकाउंट की विंडो नहीं खुली। इंटरनेट जाँचें और यह पेज फिर से खोलें।', gu: 'એકાઉન્ટની વિન્ડો ખૂલી નહીં. ઇન્ટરનેટ તપાસો અને આ પેજ ફરી ખોલો.' }

/** The button in the header. It shows nothing where accounts are switched off, and loads the window only when it is needed. */
export function AccountButton({ product, portal, lang = 'en', className = '', start = false }: { product: Product | null; /** React's own `createPortal`. The page has it already, so the late files need no second copy. */ portal: typeof createPortal; lang?: string; className?: string; /** Opens the window at once. */ start?: boolean }) {
  return product ? <Button product={product} portal={portal} lang={(lang in BUTTON ? lang : 'en') as Lang} className={className} start={start} /> : null
}

function Button({ product, portal, lang, className, start }: { product: Product; portal: typeof createPortal; lang: Lang; className: string; start: boolean }) {
  // The page from the server knows nobody.
  const email = useSyncExternalStore(watchMemory, signedInAs, () => ''), on = email !== ''
  const [open, setOpen] = useState(start)
  /** Once needed, the window stays: when the sign-in ends, somebody has to say so. */
  const [used, setUsed] = useState(false)
  if ((on || open) && !used) setUsed(true)
  // Whoever was in the middle of the code from the mail goes on there after a reload.
  // On a slow connection the button can be pressed before this code is here. The page's first script remembers that.
  useEffect(() => {
    const page = window as { sparowTap?: number }
    const look = setTimeout(() => { if (page.sparowTap === 1 || waiting()?.open) setOpen(true); page.sparowTap = 2 })
    return () => clearTimeout(look)
  }, [])
  return (
    <>
      <button type="button" className={`spa-button ${className}`} data-on={on || undefined} aria-haspopup="dialog" aria-label={BUTTON[lang][on ? 1 : 0]} onClick={(e) => { e.stopPropagation(); setOpen(true) }}>
        {on ? <i aria-hidden="true" translate="no">{email[0]?.toUpperCase()}</i> : <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="7" r="3.25" /><path d="M3.75 17c.6-3.3 3-5 6.25-5s5.65 1.7 6.25 5" /></svg>}
        <span>{BUTTON[lang][on ? 1 : 0]}</span>
      </button>
      {used && <Quiet said={open ? LOST[lang] : ''} bar><Suspense fallback={null}><Account product={product} portal={portal} lang={lang} open={open} show={setOpen} changed={tell} /></Suspense></Quiet>}
    </>
  )
}
