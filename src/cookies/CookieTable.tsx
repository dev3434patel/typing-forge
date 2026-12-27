import type { Lang } from '../account/types'
import type { CookieSite } from './types'
import { cookieWords, listOf, say } from './words'
import './cookies.css'

/** Everything that a site keeps in the browser, by name. */
export function CookieTable({ site, lang = 'en' }: { site: CookieSite; lang?: Lang }) {
  const w = cookieWords(lang)
  return (
    <div className="spc-scroll" tabIndex={0} role="region" aria-label={w.table}>
      <table className="spc-table">
        <thead><tr>{w.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{listOf(site).map((k) => <tr key={k.name}><th scope="row"><span translate="no">{k.name}</span>{k.cookie && <small>{w.cookie}</small>}</th><td>{say(k.what, lang)}</td><td>{k.until ? say(k.until, lang) : w.until}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

/** The part of the privacy page about cookies. */
export function CookiePrivacy({ site, lang = 'en' }: { site: CookieSite; lang?: Lang }) {
  return <section id="cookies" style={{ scrollMarginTop: 80 }}><h2>{cookieWords(lang).head}</h2><CookieBody site={site} lang={lang} /></section>
}
/** The same without its heading, for pages that write their headings themselves. */
export function CookieBody({ site, lang = 'en' }: { site: CookieSite; lang?: Lang }) {
  const w = cookieWords(lang)
  return <><p>{(site.ads ? w.about : w.aboutPlain)(site.name)}</p><CookieTable site={site} lang={lang} /><p>{w.browser}</p></>
}
