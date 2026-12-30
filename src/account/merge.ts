import type { Side } from './types'

/** Two devices changed the same work. These put both together with the help of the copy that both began with. */

type Thing = Record<string, unknown>
const isThing = (x: unknown): x is Thing => typeof x === 'object' && x !== null && !Array.isArray(x)
/** Large pictures. They are compared by a fingerprint, so that the copy which both began with stays small. */
const PICTURE = 2000, MARK = '\u0001'
const mark = (s: string) => {
  if (s.length <= PICTURE || !s.startsWith('data:')) return s
  let a = 7, b = 11
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  return `${MARK}${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${s.length}`
}
/** One text for the same content, whatever the order of its fields. Made-up ids do not count, unless `ids` says so. */
export const canon = (x: unknown, ids = false): string => JSON.stringify(x, (key, v: unknown) => {
  // Some tools make new ids for their rows whenever a page opens. A plain word such as "father" says what the row is.
  if (!ids && key === 'id' && typeof v === 'string' && (/\d/.test(v) || v.length > 24)) return undefined
  if (typeof v === 'string') return mark(v)
  return isThing(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v
}) ?? ''
/** The copy that both began with, small enough to be kept beside the work. */
export function squeeze(raw: string): string {
  if (raw.length <= PICTURE) return raw
  try { return JSON.stringify(JSON.parse(raw), (_, v: unknown) => (typeof v === 'string' ? mark(v) : v)) } catch { return raw }
}
export const alike = (a: unknown, b: unknown) => a === b || canon(a) === canon(b)

export interface Rules {
  /** Lists whose entries have a name of their own, by path such as "saved" or "teams.*.people". An entry that both have is put together field by field. */
  lists?: Record<string, (entry: never) => string>
  /** Lists of plain words, where only being in it counts. */
  sets?: string[]
  /** Parts that make sense only as a whole, such as the bill on the sheet. */
  whole?: string[]
  /** Parts that are not worth a question, such as a colour. The device that is worked on now wins. */
  either?: string[]
  /** Another way to settle a part that both changed. `undefined` leaves it to the question. */
  settle?: (path: string, here: unknown, there: unknown, was: unknown) => unknown
}
class Both extends Error {}

/**
 * Both parts in one: every part as the device left it that changed it. An edit wins over a removal. Where both changed the
 * same part, `side` decides, and without it the answer is null and the visitor is asked. `was` is what both began with, or
 * the tool's own empty work when they never had anything in common.
 */
export function mix<T>(here: T, there: T, was: unknown, rules: Rules = {}, side?: Side): T | null {
  const is = (all: string[] | undefined, path: string) => !!all?.includes(path)
  const pick = (a: unknown, b: unknown, w: unknown, path: string): unknown => {
    const own = rules.settle?.(path, a, b, w)
    if (own !== undefined) return own
    if (is(rules.either, path)) return a
    if (!side) throw new Both(path)
    return side === 'here' ? a : b
  }
  /** Above a list whose entries have names, two entries with the same content are still two: two payments of ₹500 on one day. */
  const lists = Object.keys(rules.lists ?? {}), over = (path: string) => lists.some((k) => !path || k === path || k.startsWith(`${path}.`))
  const go = (a: unknown, b: unknown, w: unknown, path: string): unknown => {
    const ids = over(path), same = (x: unknown, y: unknown) => x === y || canon(x, ids) === canon(y, ids)
    if (same(a, b)) return a
    if (w !== undefined) { if (same(a, w)) return b; if (same(b, w)) return a }
    if (a === undefined || b === undefined) return a ?? b
    const key = rules.lists?.[path] as ((x: unknown) => string) | undefined
    if (key && Array.isArray(a) && Array.isArray(b)) return rows(a, b, Array.isArray(w) ? w : [], key, path)
    if (is(rules.sets, path) && Array.isArray(a) && Array.isArray(b)) return rows(a, b, Array.isArray(w) ? w : [], (x) => JSON.stringify(x), path)
    if (isThing(a) && isThing(b) && !is(rules.whole, path)) {
      const all: Thing = {}, before = isThing(w) ? w : {}
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const v = go(a[k], b[k], before[k], under(path, k))
        if (v !== undefined) all[k] = v
      }
      return all
    }
    return pick(a, b, w, path)
  }
  /** The path of a part: names that the rules know stay, any other name in between can be written as "*". */
  const known = new Set([...Object.keys(rules.lists ?? {}), ...rules.sets ?? [], ...rules.whole ?? [], ...rules.either ?? []])
  const begins = (path: string) => [...known].some((k) => k === path || k.startsWith(`${path}.`))
  const under = (path: string, k: string) => { const own = path ? `${path}.${k}` : k, any = path ? `${path}.*` : '*'; return begins(own) || !begins(any) ? own : any }
  const rows = (a: unknown[], b: unknown[], w: unknown[], key: (x: unknown) => string, path: string) => {
    const named = (l: unknown[]) => { const m = new Map<string, unknown>(); for (const x of l) { const k = key(x); let n = k; for (let i = 2; m.has(n); i++) n = `${k}\u0000${i}`; m.set(n, x) } return m }
    const [x, y, z] = [named(a), named(b), named(w)]
    // In the order of this device. What only the other one has comes after what it came after there.
    const order = [...x.keys()]
    let last = -1
    for (const k of y.keys()) { const at = order.indexOf(k); if (at >= 0) last = at; else order.splice(++last, 0, k) }
    return order.map((k) => go(x.get(k), y.get(k), z.get(k), `${path}.*`)).filter((v) => v !== undefined)
  }
  try { return go(here, there, was, '') as T } catch (e) { if (e instanceof Both) return null; throw e }
}

/** The same for texts as they lie in the browser. `blank` is the tool's own empty work, for two devices that had nothing in common. */
export const mixer = (rules: Rules, blank?: unknown) => (here: string, there: string, base: string | null, side?: Side): string | null => {
  const all = mix(JSON.parse(here) as unknown, JSON.parse(there) as unknown, base === null ? blank : JSON.parse(base) as unknown, rules, side)
  return all === null ? null : JSON.stringify(all)
}
/** Adds a list of words up without a common copy, and takes removals over with one. */
export const words = mixer({ sets: [''] })
/** The colours that a person keeps in the design editor. */
export const colours = (here: string, there: string, base: string | null) => { const all = words(here, there, base); return all && JSON.stringify((JSON.parse(all) as unknown[]).slice(0, 24)) }
