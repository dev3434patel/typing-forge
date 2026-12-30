import { parse, rawHistory } from './history'
import { print } from './print'
import type { Look, Row, State } from './desk-types'
import type { Lang, Text } from './types'

/** For the products' own desks: reading what is on this device, and numbers that all of them show. */
export function stored<T>(name: string): Partial<T> | null {
  try { const x: unknown = JSON.parse(localStorage.getItem(name) ?? 'null'); return x && typeof x === 'object' ? x as Partial<T> : null } catch { return null }
}
export const list = <T,>(x: T[] | undefined | null): T[] => (Array.isArray(x) ? x.filter((y) => y !== null && typeof y === 'object') : [])
export const plain = (n: number) => n.toLocaleString('en-IN')
export const rupee = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
export const say = (text: Text, lang: Lang) => text[lang] ?? text.en
/** Today on the person's own clock, as "2026-12-26". */
export const today = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const day = (iso: string, lang: Lang) => { const d = new Date(`${iso.slice(0, 10)}T00:00:00`); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'short', year: 'numeric', numberingSystem: 'latn' }) }
export const month = (key: string, lang: Lang) => { const d = new Date(`${key.slice(0, 7)}-01T00:00:00`); return Number.isNaN(d.getTime()) ? key : d.toLocaleDateString(`${lang}-IN`, { month: 'long', year: 'numeric', numberingSystem: 'latn' }) }
/** The end of a long text says little in a list. */
export const short = (text: string, most = 70) => { const one = text.replace(/\s+/g, ' ').trim(), all = [...one]; return all.length > most ? `${all.slice(0, most - 1).join('').trimEnd()}…` : one }

/** Work as the history keeps it: without its large pictures, which would fill the account. `pics` says which ones they were. */
export function lean<T>(work: T, most = 40_000): T {
  const pics: Record<string, string> = {}
  const go = (v: unknown, path: string): unknown => {
    if (typeof v === 'string') { if (v.length <= most || !v.startsWith('data:')) return v; pics[path] = print(v); return '' }
    if (Array.isArray(v)) return v.map((x, i) => go(x, path ? `${path}.${i}` : `${i}`))
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x, path ? `${path}.${k}` : k)])) : v
  }
  const all = JSON.parse(JSON.stringify(go(work, ''))) as T
  return Object.keys(pics).length && all && typeof all === 'object' && !Array.isArray(all) ? { ...all, pics } : all
}
/** Opens such work again. A picture that the history left out comes from the page, but only when it is the same one: never somebody else's. */
export function refill<T extends object>(kept: T, now: Partial<T> | null): T {
  const { pics, ...rest } = structuredClone(kept) as T & { pics?: Record<string, string> }
  for (const [path, mark] of Object.entries(pics ?? {})) {
    const keys = path.split('.'), last = keys.pop() ?? ''
    const at = (x: unknown) => keys.reduce<unknown>((y, k) => (y as Record<string, unknown> | undefined)?.[k], x) as Record<string, unknown> | undefined
    const has = at(now)?.[last], to = at(rest)
    if (to && typeof has === 'string' && print(has) === mark) to[last] = has
  }
  return rest as unknown as T
}
/** Whether such work had a picture that is not on the page any more, so that the tool can say so. */
export const bare = (kept: object, filled: object) => Object.keys((kept as { pics?: Record<string, string> }).pics ?? {}).some((path) => !path.split('.').reduce<unknown>((y, k) => (y as Record<string, unknown> | undefined)?.[k], filled))

export const past = () => parse(rawHistory()).list
/** How much was finished this month, for every product. */
export const finished = (): Look['numbers'][number] => {
  const now = new Date(), from = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  return { label: { en: 'Finished this month', hi: 'इस महीने पूरा किया', gu: 'આ મહિને પૂરું કર્યું' }, value: plain(past().filter((e) => e.at >= from && !e.aside).reduce((n, e) => n + (e.times ?? 1), 0)) }
}
/** What was used most, by name, from the history. */
export function mostUsed(kind: string, href: (name: string) => string | undefined): Row[] {
  const all = new Map<string, { n: number; at: number; open?: string }>()
  for (const e of past()) if (e.kind === kind && e.name && !e.aside) { const x = all.get(e.name); all.set(e.name, { n: (x?.n ?? 0) + (e.times ?? 1), at: Math.max(x?.at ?? 0, e.at) }) }
  return [...all].sort((a, b) => b[1].n - a[1].n || b[1].at - a[1].at).slice(0, 10).map(([name, x]) => ({ name, at: x.at, about: `${x.n}×`, href: href(name) }))
}
/** How far away a day is, such as the day of an event. */
export function away(iso: string): State | undefined {
  const n = Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00`) - Date.parse(`${today()}T00:00:00`)) / 864e5)
  if (Number.isNaN(n)) return
  if (n < 0) return { text: { en: n === -1 ? 'Was yesterday' : `Was ${plain(-n)} days ago`, hi: n === -1 ? 'कल था' : `${plain(-n)} दिन पहले था`, gu: n === -1 ? 'ગઈકાલે હતું' : `${plain(-n)} દિવસ પહેલાં હતું` } }
  return { text: n === 0 ? { en: 'Today', hi: 'आज', gu: 'આજે' } : n === 1 ? { en: 'Tomorrow', hi: 'कल', gu: 'આવતી કાલે' } : { en: `In ${plain(n)} days`, hi: `${plain(n)} दिन बाद`, gu: `${plain(n)} દિવસ પછી` }, tone: n < 8 ? 'care' : undefined }
}
