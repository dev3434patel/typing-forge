import type { Store } from './memory'
import type { Item } from './types'

export const HISTORY = 'sparow-history'
/** Tools send this on window when a piece of work is finished. With a detail it can go into the history. */
export const WORK_DONE = 'sparow:work-done'

/** What a tool tells about a finished piece of work. `more` is whatever the product's own desk understands. */
export interface Done { how: 'download' | 'print' | 'share' | 'copy' | 'make'; file?: string; more?: Record<string, unknown> }
/** What the history keeps of it. Never a password, and nothing that the product promises not to keep. */
export interface Note {
  /** One of the desk's `kinds`. */
  kind: string
  name?: string
  about?: string
  /** An address on this site where the work opens again. */
  open?: string
  /** The last day on which it works, as "2027-01-30", or "never" for things that have no end. */
  ends?: string
  /** What the product needs to open it again. */
  data?: unknown
}
export interface Entry extends Note { i: string; at: number; how: Done['how']; times?: number; /** Put here by the tool itself, before something else took its place on the page. */ aside?: true }
export interface History { v: 1; /** The visitor wants no history. */ off: boolean; /** When that was chosen. */ set: number; cleared: number; gone: string[]; list: Entry[] }

const MOST = 400, SOON = 600_000
/** Removed lines are remembered much longer, because a device that was away for long may still have them. */
const GONE = 2000
const none = (): History => ({ v: 1, off: false, set: 0, cleared: 0, gone: [], list: [] })
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

export function parse(raw: string | null): History {
  try {
    const h = JSON.parse(raw ?? 'null') as Partial<History> | null
    if (!h || typeof h !== 'object' || !Array.isArray(h.list)) return none()
    return { v: 1, off: h.off === true, set: num(h.set), cleared: num(h.cleared), gone: Array.isArray(h.gone) ? h.gone.filter((x) => typeof x === 'string') : [], list: h.list.filter((e) => e && typeof e.i === 'string' && typeof e.kind === 'string' && num(e.at) > 0) }
  } catch { return none() }
}
/** Newest first, without what was removed. */
const tidy = (h: History): History => {
  const gone = new Set(h.gone)
  return { ...h, gone: [...gone].slice(-GONE), list: h.list.filter((e) => !gone.has(e.i) && e.at > h.cleared).sort((a, b) => b.at - a.at || (a.i < b.i ? 1 : -1)).slice(0, MOST) }
}
/** What is needed to open a thing again can be long, such as a text. The newest things keep theirs. */
const light = (h: History): History => {
  let left = 250_000
  return { ...h, list: h.list.map((e) => {
    if (e.data === undefined) return e
    left -= JSON.stringify(e.data).length
    if (left >= 0) return e
    const rest = { ...e }
    delete rest.data
    delete rest.open
    return rest
  }) }
}
/** The history of two devices. What was removed on one of them stays away. */
export function together(here: string, there: string): string {
  const a = parse(here), b = parse(there), late = a.set > b.set ? a : b
  const all = new Map(b.list.map((e) => [e.i, e]))
  for (const e of a.list) { const x = all.get(e.i); if (!x || x.at < e.at) all.set(e.i, e) }
  return JSON.stringify(light(tidy({ v: 1, off: late.off, set: late.set, cleared: Math.max(a.cleared, b.cleared), gone: [...new Set([...b.gone, ...a.gone])], list: [...all.values()] })))
}
/** Every product with an account keeps it. It belongs to the account alone, so it leaves the device with the person. */
export const historyItem: Item = { name: HISTORY, minor: true, quiet: true, merge: together, mine: (raw) => { const h = parse(raw); return h.list.length > 0 || h.gone.length > 0 || h.set > 0 || h.cleared > 0 } }

const watchers = new Set<() => void>()
export const watchHistory = (f: () => void) => {
  // Another tab of this browser can change the list too.
  const other = (e: StorageEvent) => { if (e.key === HISTORY || e.key === null) f() }
  watchers.add(f)
  addEventListener('storage', other)
  return () => { watchers.delete(f); removeEventListener('storage', other) }
}
export const rawHistory = () => { try { return localStorage.getItem(HISTORY) } catch { return null } }
export const saidHistory = () => watchers.forEach((f) => f())
function change(work: (h: History) => History, store: Store = localStorage) {
  // Without room the work itself matters more than the list of it.
  try { store.setItem(HISTORY, JSON.stringify(light(tidy(work(parse(store.getItem(HISTORY))))))) } catch { /* the list stays as it was */ }
  saidHistory()
}

const cut = (s: string | undefined, n: number) => { const x = s?.trim(); return x ? [...x].slice(0, n).join('') : undefined }
/** Puts one more line into the history. The same thing done again within ten minutes stays one line. */
export function add(note: Note, how: Done['how'], now = Date.now(), store?: Store, aside = false): void {
  const n: Note = { ...note, name: cut(note.name, 120), about: cut(note.about, 200) }
  change((h) => {
    if (h.off) return h
    const text = JSON.stringify(n.data), same = h.list.find((e) => now - e.at < SOON && !e.aside && e.how === how && e.kind === n.kind && e.name === n.name && e.about === n.about && e.open === n.open && JSON.stringify(e.data) === text)
    // What the history can open already needs no second line.
    if (aside && h.list.some((e) => e.kind === n.kind && JSON.stringify(e.data) === text)) return h
    const entry: Entry = { ...n, how, i: same?.i ?? `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`, at: now, ...(same ? { times: (same.times ?? 1) + 1 } : {}), ...(aside ? { aside } : {}) }
    return { ...h, list: [entry, ...h.list.filter((e) => e !== same)] }
  }, store)
}
/** For a desk's `again`: keeps what is on the page now, before something older takes its place. It is not counted as finished work. */
export const stash = (note: Note) => add(note, 'make', undefined, undefined, true)
export const drop = (i: string) => change((h) => ({ ...h, gone: [...h.gone, i] }))
export const clear = (now = Date.now()) => change((h) => ({ ...h, cleared: now, gone: [], list: [] }))
export const keepHistory = (on: boolean, now = Date.now()) => change((h) => ({ ...h, off: !on, set: now }))
