import { useEffect, useId, useState } from 'react'
import type { Lang } from '../account/types'
import { site } from '../cookie-items'
import { choose, personal } from './choice'
import { CookieTable } from './CookieTable'
import { askAgain, whenGoogleAsks } from './google'
import { cookieWords } from './words'
import './cookies.css'

/** What this browser keeps for this site, and what the visitor can change about it. */
export default function Panel({ lang }: { lang: Lang }) {
  const w = cookieWords(lang), ads = useId()
  const [person, setPerson] = useState(personal), [europe, setEurope] = useState(false), [said, setSaid] = useState('')
  useEffect(() => { if (site.ads) whenGoogleAsks(() => setEurope(true)) }, [])
  const pick = (on: boolean) => { choose(on ? 'all' : 'plain'); setPerson(on); setSaid(w.saved) }
  const forget = () => {
    try { for (const name of Object.keys(localStorage)) if (site.forget.test(name)) localStorage.removeItem(name) } catch { /* there is nothing to forget */ }
    for (const { name, cookie } of site.looks) if (cookie) document.cookie = `${name}=; path=/; max-age=0; samesite=lax`
    setSaid(w.forgot)
  }
  return (
    <div className="spc">
      <p>{(site.ads ? w.about : w.aboutPlain)(site.name)}</p>
      <ul>
        <li><div><h3>{w.need}</h3><p>{w.needAbout}</p></div><span>{w.always}</span></li>
        <li><div><h3>{w.looks}</h3><p>{w.looksAbout}</p></div><button type="button" onClick={forget}>{w.forget}</button></li>
        {site.ads && <li><div><h3 id={ads}>{w.ads}</h3><p>{europe ? w.europe : w.adsAbout} <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">{w.google}</a></p></div>
          {europe ? <button type="button" onClick={askAgain}>{w.again}</button> : <label><input type="checkbox" role="switch" checked={person} onChange={(e) => pick(e.target.checked)} /><span>{w.person}</span></label>}</li>}
      </ul>
      <p role="status" className="spc-said">{said}</p>
      <details><summary>{w.table}</summary><CookieTable site={site} lang={lang} /><p>{w.browser}</p></details>
    </div>
  )
}
