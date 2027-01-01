import { SITES } from '../account/sites'
import './tools.css'

const HEAD: Record<string, string> = { en: 'More Sparow tools', hi: 'Sparow के और टूल', gu: 'Sparow ના બીજા ટૂલ' }
/** The order of the footer, the same on every site. */
const ORDER = ['invoice', 'payslip', 'biodata', 'esign', 'qr', 'visitingcard', 'invite', 'link', 'calculator', 'time', 'hr', 'desk', 'grammar', 'hindi', 'guru', 'converter', 'typing']

/** The other Sparow tools, for the footer of every page. `here` is this site's id in account/sites.ts. */
export function AllTools({ here, lang = 'en', className = '' }: { here: string; lang?: string; className?: string }) {
  const head = HEAD[lang] ?? HEAD.en
  return (
    <nav aria-label={head} className={`all-tools ${className}`}>
      <span>{head}</span>
      {ORDER.filter((id) => id !== here).map((id) => { const s = SITES.find((x) => x[0] === id)!; return <a key={id} href={s[2]} lang="en" translate="no">{s[1]}</a> })}
    </nav>
  )
}
