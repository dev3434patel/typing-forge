import { accountParts } from './privacy-words'
import type { Lang, Product } from './types'

/** The part of the privacy page about accounts. Shows nothing where they are switched off. */
export function AccountPrivacy({ product, lang = 'en' }: { product: Product | null; lang?: Lang }) {
  return <>{accountParts(product, lang).map(({ h, p }) => <section key={h} style={{ display: 'contents' }}><h2>{h}</h2>{p.map((t) => <p key={t}>{t}</p>)}</section>)}</>
}
