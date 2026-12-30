import { ask as askServer, Refused, type Loaded, type State, type User, type Version } from './api'
import { BASE, BEFORE, MEMORY, recall, type Memory, type Store } from './memory'
import { HISTORY, historyItem, saidHistory } from './history'
import { calm, touched } from './touched'
import { squeeze } from './merge'
import { fits, print, seenAs } from './print'
import type { Item, Product, Side } from './types'

const PULLED = 'sparow-account-pulled'
/** Tells the page after the reload that the visitor asked for the account's work, so it can say that it is here. */
export const HELLO = 'sparow-account-hello'

export type Status = 'saved' | 'saving' | 'offline' | 'signin' | 'full' | 'big' | 'newer' | 'choose'
export interface World {
  store: Store
  /** Every name in the store. */
  names: () => string[]
  session: Store
  sessionNames?: () => string[]
  /** A thing as it stood when the page opened, and as the page left it before somebody touched anything. */
  calm?: (name: string) => { was: string | null; now: string | null } | undefined
  ask: typeof askServer
  now: () => number
  reload: (after: () => void) => void
  touched: () => boolean
}

/** One thing to put on this device: its text, the account's version, and the account's text. */
type Put = [item: Item, text: string | null, version: number, there: string | null, join?: boolean]
/** Whether device and account ever had something in common. An empty print means that both had nothing. */
const known = (seen: Memory['seen'][string] | undefined) => !!seen && seen[1] !== ''

/** Half of a letter pair cannot be sent as UTF-8. Older browsers do not know toWellFormed and send it as it is. */
const whole = (raw: string | null) => (raw as { toWellFormed?: () => string } | null)?.toWellFormed?.() ?? raw

/** Two tabs of one site take turns. */
const turn = <T>(work: () => Promise<T>): Promise<T> => typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('sparow-account', work) as Promise<T> : work()

/**
 * Keeps the things of one product the same on this device and in the account. It never overwrites work that the other side
 * does not know: where both sides changed, it stops and asks.
 */
export class Sync {
  status: Status = 'saving'
  /** Things that changed on both sides, with the account's version and the time of it. */
  clash: { item: Item; here: string | null; there: string | null; v: number; at: string }[] = []
  /** Why it asks: worked on in two places, work from before the first sign-in, or work of another account. */
  reason: 'both' | 'before' | 'stranger' = 'both'
  private listeners = new Set<() => void>()
  /** The visitor signed out by choice, so nothing has to be said about it. */
  left = false
  /** The text as it was looked at last, to notice a change cheaply. */
  private last = new Map<string, string | null>()
  private changed = new Map<string, number>()
  private sent = 0
  /** The person takes their own work in place of somebody else's, so nothing of the other one stays here. */
  private sweep = false
  private asked = 0
  private busy = false
  private uid = ''
  /** Counts the sign-outs. What was asked for before one of them no longer belongs on this device. */
  private era = 0
  /** Both parts of a list wait to be put together, so this device still has something that the account lacks. */
  private mixed = false
  /** What the account did not take, and why: "full" or "big". */
  private stuck = new Map<string, 'full' | 'big'>()
  /** This browser has no room for it. The person's work goes on without it. */
  private tight = new Set<string>()
  /** Another tab has put newer work on this device, and this page still shows the old. */
  private stale = false
  /** What that tab changed: the text as another tab wrote it last, and what this page had in common with the account before. */
  private old = new Map<string, { raw: string | null; seen: Memory['seen'][string] | undefined }>()
  /** Things without a fixed name, as they were found. */
  private found = new Map<string, Item>()
  /** Things that could not be read this time, for example because the product's own server is down. */
  private blind = new Set<string>()
  /** When the things outside of localStorage were looked at. */
  private looked = 0

  constructor(readonly product: Product, private w: World) {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private say(s: Status) {
    if (s === 'saved') s = this.clash.length ? 'choose' : this.stale ? 'newer' : [...this.stuck.values()][0] ?? s
    this.status = s
    this.listeners.forEach((f) => f())
  }

  private get items() { return [...this.product.items, historyItem, ...this.found.values()] }
  private find(names: string[]) {
    const { many, manyAs } = this.product
    if (many) for (const name of names) if (many.test(name) && !this.found.has(name)) this.found.set(name, { ...manyAs, name })
  }
  private async read(i: Item) { return i.read ? i.read() : this.w.store.getItem(i.name) }
  private remember(change: (m: Memory) => void) {
    const m = recall(this.w.store)
    // Another tab may have signed in as somebody else by now.
    if (!m || m.uid !== this.uid) return
    change(m)
    this.w.store.setItem(MEMORY, JSON.stringify(m))
  }
  /** The whole text that this device last had in common with the account, for things that need it to be put together. */
  private base(i: Item, v: number | undefined): string | null {
    const kept = i.base ? this.w.store.getItem(BASE + i.name) : null, cut = kept?.indexOf(' ') ?? 0
    return kept && Number(kept.slice(0, cut)) === v ? kept.slice(cut + 1) : null
  }
  private common(m: Memory, i: Item, v: number, text: string | null) {
    m.seen[i.name] = seenAs(v, text)
    if (!i.base) return
    // Without room for it the visitor is asked, where otherwise both would be put together.
    try { if (text === null) throw 0; this.w.store.setItem(BASE + i.name, `${v} ${squeeze(text)}`) } catch { this.w.store.removeItem(BASE + i.name) }
  }
  /** Pages tidy their work when they open: a new date, a field that is new. What nobody touched is nobody's change. */
  private settled(seen: Memory['seen'], i: Item): boolean {
    const s = seen[i.name], c = i.read || i.quiet ? undefined : this.w.calm?.(i.name)
    if (!s || !s[1] || !c || c.now === null || !fits(c.was, s) || fits(c.now, s)) return false
    seen[i.name] = seenAs(s[0], c.now)
    return true
  }
  /** What the account never holds, and what belongs to the person all the same. */
  private wipeLocal() {
    const { local } = this.product
    this.w.session.removeItem(BEFORE)
    if (!local) return
    for (const name of this.w.names()) if (local.test(name)) this.w.store.removeItem(name)
    for (const name of this.w.sessionNames?.() ?? []) if (local.test(name)) this.w.session.removeItem(name)
  }
  private unbase() { for (const i of this.items) if (i.base) this.w.store.removeItem(BASE + i.name) }
  /** Where nobody can tell, it counts as the visitor's own. */
  private async isMine(i: Item, raw: string | null) {
    if (raw === null) return false
    try { return await (i.mine?.(raw) ?? true) } catch { return true }
  }

  /** After signing in, or when a page opens and this device is signed in. */
  async start(state?: State, asked = !!state): Promise<void> {
    if (state) this.left = false
    const era = this.era
    await turn(async () => {
      try {
        for (let round = 0; round < 3; round++) {
          if (era !== this.era) return
          this.rewind()
          const s = (round ? undefined : state) ?? await this.w.ask<State>('state')
          if (era !== this.era) return
          this.asked = this.w.now()
          if (!s.user) { this.uid ||= recall(this.w.store)?.uid ?? ''; this.out(); this.say('signin'); return }
          this.left = false
          if (await this.compare(s.user, s.items ?? {}, asked)) return
        }
        // Somebody works on it without a pause.
        this.say('newer')
      } catch (e) { if (era === this.era) this.fail(e) }
    })
  }

  private fail(e: unknown) {
    const why = e instanceof Refused ? e.why : 'offline'
    if (why === 'signin') this.out()
    this.say(why === 'signin' || why === 'full' || why === 'big' ? why : 'offline')
  }

  /** False when the work on this device changed meanwhile, so that all has to be looked at again. */
  private async compare(user: User, there: Record<string, Version>, asked: boolean): Promise<boolean> {
    const was = recall(this.w.store), era = this.era
    this.find([...this.w.names(), ...Object.keys(there), ...Object.keys(was?.seen ?? {})])
    this.uid = user.uid
    // Work of somebody else, or of another account of the same person, is never mixed in without a question.
    const switched = !!was && was.uid !== user.uid, other = switched || !!was?.strange
    /** Not known to be this person's own. */
    const odd = (i: Item) => other || !!was?.unsure?.includes(i.name)
    const memory: Memory = switched || !was ? { uid: user.uid, email: user.email, on: true, at: '', seen: {} } : { ...was, email: user.email, on: true }
    if (switched) { this.unbase(); this.hush() }
    // From here on it is clear who is signed in, whatever goes wrong below.
    if (switched || !was) { if (other) memory.strange = true; this.w.store.setItem(MEMORY, JSON.stringify(memory)) }
    this.stuck.clear()
    this.blind.clear()
    this.looked = this.w.now()
    /** Habits of somebody else that this account does not know. */
    const habits: { item: Item; here: string | null; safe: boolean }[] = []
    const pull: Item[] = [], doubt: Item[] = [], push: [Item, string | null, number][] = []
    for (const i of this.items) {
      let here: string | null
      try { here = await this.read(i) } catch { this.blind.add(i.name); continue }
      this.last.set(i.name, here)
      this.settled(memory.seen, i)
      const seen = memory.seen[i.name], far = there[i.name]
      // An account that is behind this device was put back from a safety copy: this device has the newer work.
      const behind = !!seen && (far?.v ?? 0) < seen[0]
      const mine = await this.isMine(i, here)
      const changed = !(i.key && here === null) && (behind || (seen ? !fits(here, seen) : here !== null))
      const newer = !behind && !!far && far.v !== (seen?.[0] ?? 0)
      if (odd(i) && mine && !i.minor && !(seen && !changed)) doubt.push(i)
      else if (odd(i) && mine && i.minor && !i.quiet && !far && !seen) habits.push({ item: i, here, safe: !!was?.seen[i.name] && fits(here, was.seen[i.name]!) })
      else if (newer && (!changed || i.minor && !i.merge || !mine && !known(seen))) pull.push(i)
      else if (newer) doubt.push(i)
      else if (changed && (mine || known(seen))) push.push([i, here, far?.v ?? 0])
    }
    const names = [...pull, ...doubt].filter((i) => there[i.name]).map((i) => i.name)
    const got = names.length ? await this.w.ask<Loaded>('load', { names }) : { uid: user.uid, items: {} }
    if (era !== this.era) return true
    if (got.uid !== user.uid) throw new Refused('signin')
    // Loading can take long, and the page can be used all the time.
    if (names.length && await this.moved([...pull, ...doubt])) return false
    const write: Put[] = []
    this.clash = []
    this.mixed = false
    for (const i of pull) { const g = got.items[i.name]; if (g && print(g.value) === print(this.last.get(i.name) ?? null)) this.common(memory, i, g.v, g.value); else if (g) write.push([i, g.value, g.v, g.value]) }
    for (const i of doubt) {
      const g = got.items[i.name], here = this.last.get(i.name) ?? null
      const both = i.merge && here !== null && g?.value && !odd(i) ? i.merge(here, g.value, this.base(i, memory.seen[i.name]?.[0])) : null
      if (g && print(g.value) === print(here) && (both === null || print(both) === print(here))) this.common(memory, i, g.v, here)
      else if (i.key && here !== null && g?.value && !odd(i)) write.push([i, g.value, g.v, g.value, true])
      else if (g && both !== null) {
        // First this device gets both parts. When the page is open again, they are a change that goes to the account.
        if (both !== here) { write.push([i, both, g.v, g.value]); this.mixed ||= !i.quiet && both !== g.value }
        else push.push([i, both, g.v])
      }
      // Removed there, but worked on here: the work stays.
      else if (!odd(i) && (!g || g.value === null)) push.push([i, here, g?.v ?? 0])
      else this.clash.push({ item: i, here, there: g?.value ?? null, v: g?.v ?? 0, at: g?.at ?? '' })
    }
    // They go where the work goes. Without a question they stay with the account that has them.
    if (this.clash.length || habits.some((h) => !h.safe)) this.clash.push(...habits.map(({ item, here }) => ({ item, here, there: null, v: 0, at: '' })))
    else for (const { item } of habits) write.push([item, null, 0, null])
    // The question outlives this page, so that the next one does not take the work for this account's.
    this.reason = this.clash.some((c) => odd(c.item)) ? 'stranger' : this.clash.some((c) => known(memory.seen[c.item.name])) ? 'both' : 'before'
    if (this.reason === 'stranger') memory.strange = true; else delete memory.strange
    const unsure = this.items.filter((i) => this.blind.has(i.name) && odd(i)).map((i) => i.name)
    if (unsure.length) memory.unsure = unsure; else delete memory.unsure
    this.w.store.setItem(MEMORY, JSON.stringify(memory))
    for (const [i, value, base] of push) await this.offer(user.uid, i, value, base)
    if (write.length) return this.take(write, asked)
    if (asked && this.stale && !this.clash.length) this.reopen()
    else this.say('saved')
    return true
  }
  /** What belongs to the account alone goes off this device. */
  private hush() { this.w.session.removeItem(BEFORE); for (const i of this.items) if (i.quiet) { this.w.store.removeItem(i.name); this.last.set(i.name, null); this.changed.delete(i.name) } saidHistory() }
  /** The sign-in is over. The next one brings back what goes off this device now. */
  private out() {
    // Somebody else may have signed in here meanwhile. What lies here then is theirs.
    if ((recall(this.w.store)?.uid ?? this.uid) !== this.uid) return
    this.hush()
    this.remember((m) => { m.on = false; for (const i of this.items) if (i.quiet) delete m.seen[i.name] })
  }
  private async moved(all: Item[]) { for (const i of all) if (await this.read(i) !== this.last.get(i.name)) return true; return false }

  private async save(uid: string, i: Item, value: string | null, base: number) {
    this.say('saving')
    const { v } = await this.w.ask<{ v: number }>('save', { uid, name: i.name, base, value: whole(value) })
    this.remember((m) => { this.common(m, i, v, value); m.at = new Date(this.w.now()).toISOString() })
  }
  /** The same, but what does not fit waits for a change and does not hold up the rest. */
  private async offer(uid: string, i: Item, value: string | null, base: number) {
    try { await this.save(uid, i, value, base) } catch (e) {
      if (e instanceof Refused && (e.why === 'full' || e.why === 'big')) this.stuck.set(i.name, e.why); else throw e
    }
  }

  /** Puts the account's work on this device. The page reads it when it opens, so it has to open again. False as in `compare`. */
  private async take(every: Put[], asked: boolean, answered = false): Promise<boolean> {
    // The page does not read these when it opens, so nobody has to wait for them.
    for (const [i, value, v, there] of every) if (i.quiet) {
      if (this.w.store.getItem(i.name) !== this.last.get(i.name)) return false
      try { if (value === null) this.w.store.removeItem(i.name); else this.w.store.setItem(i.name, value) } catch { this.tight.add(i.name); this.changed.delete(i.name); continue }
      this.tight.delete(i.name)
      this.last.set(i.name, value)
      this.remember((m) => { this.common(m, i, v, there) })
      if (print(value) !== print(there)) this.changed.set(i.name, this.w.now())
      if (i.name === HISTORY) saidHistory()
    }
    const all = every.filter(([i]) => !i.quiet)
    if (!all.length) { this.mixed = false; this.say('saved'); return true }
    const soon = Number(this.w.session.getItem(PULLED)) > this.w.now() - 20_000
    if (!asked && (this.w.touched() || soon)) { this.say('newer'); return true }
    if (!answered && await this.moved(all.map(([i]) => i))) return false
    for (const [i, value, , , join] of all) if (i.write) await i.write(value, join)
    const drops = all.flatMap(([i, value]) => { try { return i.drops?.(this.last.get(i.name) ?? null, value) ?? [] } catch { return [] } })
    const sweep = answered && this.sweep
    this.sweep = false
    const put = () => {
      if (sweep) this.wipeLocal()
      for (const name of drops) this.w.store.removeItem(name)
      for (const [i, value] of all) if (!i.write) { if (value === null) this.w.store.removeItem(i.name); else this.w.store.setItem(i.name, value) }
    }
    if (!answered && all.some(([i]) => !i.write && this.w.store.getItem(i.name) !== this.last.get(i.name))) return false
    try { put() } catch { this.say('big'); return true }
    this.remember((m) => {
      for (const [i, , v, there] of all) this.common(m, i, v, there)
      m.pulled = this.w.now()
      m.at ||= new Date(m.pulled).toISOString()
      if (answered) delete m.strange
    })
    this.w.session.setItem(PULLED, String(this.w.now()))
    if (asked) this.w.session.setItem(HELLO, '1')
    // The page writes its old text once more while it closes. This comes after it.
    this.w.reload(put)
    return true
  }

  /** Another tab has taken newer work over, and this page still shows the old. */
  outdated(before: Memory | null): void {
    const now = recall(this.w.store)
    this.stale = true
    for (const i of this.items) if (!i.read && before?.seen[i.name]?.[0] !== now?.seen[i.name]?.[0] && !this.old.has(i.name)) this.old.set(i.name, { raw: this.w.store.getItem(i.name), seen: before?.seen[i.name] })
    this.say('newer')
  }
  /** Another tab wrote this. What this page writes itself is not heard. */
  heard(name: string, raw: string | null): void { const o = this.old.get(name); if (o) o.raw = raw }
  /** Whoever works on in an outdated page writes over newer work. Then this device counts as one that never saw it, and the visitor is asked. */
  private rewind(): boolean {
    const over = [...this.old].filter(([name, o]) => this.w.store.getItem(name) !== o.raw)
    if (over.length) this.remember((m) => { for (const [name, o] of over) { if (o.seen) m.seen[name] = o.seen; else delete m.seen[name]; this.old.delete(name) } })
    return over.length > 0
  }
  /** Opens the page again with what other tabs have put on this device. */
  private reopen() {
    const all = this.items.filter((i) => !i.read).map((i) => [i.name, this.w.store.getItem(i.name)] as const)
    this.w.session.setItem(HELLO, '1')
    this.w.reload(() => { for (const [name, raw] of all) if (raw === null) this.w.store.removeItem(name); else this.w.store.setItem(name, raw) })
  }

  /** Shows the newer work of the other device now, at the visitor's own wish. */
  async show(): Promise<void> { await this.start(undefined, true) }

  /** The answer to the question which copy stays. Where both can be put together, it settles only what both changed. */
  async choose(side: Side): Promise<void> {
    const clash = this.clash, mix = this.reason !== 'stranger'
    this.clash = []
    const one = (c: Sync['clash'][number], here: string | null, there: string | null): string | null => {
      try { return mix && c.item.merge && here !== null && there !== null ? c.item.merge(here, there, this.base(c.item, recall(this.w.store)?.seen[c.item.name]?.[0]), side) : null } catch { return null }
    }
    if (side === 'account') { this.sweep = !mix; await this.settle(clash, one) }
    else await turn(async () => {
      const m = recall(this.w.store)
      if (!m) return
      try {
        // The account's key is never lost: its work and that of this device become one.
        const two: Put[] = clash.filter((c) => c.item.key && c.there).map((c) => [c.item, c.there, c.v, c.there, true])
        for (const c of clash) {
          if (two.some(([i]) => i === c.item)) continue
          const here = await this.read(c.item), both = one(c, here, c.there)
          if (both !== null && print(both) !== print(here)) two.push([c.item, both, c.v, c.there]); else await this.save(m.uid, c.item, here, c.v)
        }
        this.remember((x) => { delete x.strange })
        if (two.length) await this.take(two, true, true); else this.say('saved')
      } catch (e) { this.clash = clash; this.fail(e) }
    })
  }
  private async settle(clash: Sync['clash'], one: (c: Sync['clash'][number], here: string | null, there: string | null) => string | null) {
    await turn(async () => {
      const m = recall(this.w.store)
      if (!m) return
      try {
        const got = await this.w.ask<Loaded>('load', { names: clash.map((c) => c.item.name) })
        if (got.uid !== m.uid) throw new Refused('signin')
        const put: Put[] = []
        for (const c of clash) { const g = got.items[c.item.name], there = g?.value ?? null; put.push([c.item, one(c, await this.read(c.item), there) ?? there, g?.v ?? 0, there]) }
        await this.take(put, true, true)
      } catch (e) { this.clash = clash; this.fail(e) }
    })
  }

  /** Runs every few seconds, and at once when the page is put away. */
  async tick(now = false): Promise<void> {
    if (this.busy || this.status === 'signin') return
    const m = recall(this.w.store)
    if (!m?.on) { this.say('signin'); return }
    if (m.uid !== this.uid || this.rewind()) return this.start()
    this.busy = true
    try { await this.round(m.uid, now) } finally { this.busy = false }
  }
  private async round(uid: string, now: boolean) {
    const t = this.w.now(), far = now || t - this.looked > 60_000
    if (far) this.looked = t
    this.find(this.w.names())
    for (const i of this.items) {
      if (i.read && !far) continue
      let raw: string | null
      try { raw = await this.read(i) } catch { continue }
      // It can be read again. Whose it is and which side is newer has to be looked at before anything of it goes out.
      if (this.blind.has(i.name)) { this.changed.delete(i.name); return this.start() }
      if (raw === this.last.get(i.name) || i.key && raw === null) continue
      this.last.set(i.name, raw)
      const m = recall(this.w.store)
      if (m?.uid === uid && this.settled(m.seen, i)) { this.w.store.setItem(MEMORY, JSON.stringify(m)); if (fits(raw, m.seen[i.name]!)) continue }
      if (!this.changed.has(i.name)) this.changed.set(i.name, t)
      // Whatever changes can make room, but what is too large itself has to change itself.
      for (const [name, why] of this.stuck) if (why === 'full' || name === i.name) { this.stuck.delete(name); if (!this.changed.has(name)) this.changed.set(name, t) }
    }
    if (this.status === 'offline') {
      if (t - this.asked > 30_000) { this.asked = t; this.changed.clear(); return this.start() }
      if (!now) return
    }
    // A page with older work on it holds that back. What the page does not show, such as the history, can go.
    const held = this.status === 'newer' && !this.stale, may = (name: string) => !held || !!this.items.find((x) => x.name === name)?.quiet
    if (![...this.changed.keys()].some(may)) return
    if (this.status === 'saved') this.say('saving')
    // Short texts go after a few seconds, long ones with pictures in them at most once a minute.
    const size = Math.max(...[...this.changed.keys()].map((n) => this.last.get(n)?.length ?? 0))
    if (!now && t - Math.max(this.sent, Math.min(...this.changed.values())) < (size > 200_000 ? 60_000 : 6_000)) return
    this.sent = t
    try {
      await turn(async () => {
        for (const [name, since] of [...this.changed]) if (may(name)) {
          this.changed.delete(name)
          const i = this.items.find((x) => x.name === name)
          if (!i) continue
          try {
            const raw = await this.read(i), seen = recall(this.w.store)?.seen[name]
            if (i.key && raw === null || this.clash.some((c) => c.item.name === name) || seen && fits(raw, seen) || !known(seen) && !await this.isMine(i, raw)) continue
            await this.offer(uid, i, raw, seen?.[0] ?? 0)
          } catch (e) { this.changed.set(name, since); throw e }
        }
        this.say(held ? 'newer' : 'saved')
      })
    } catch (e) {
      if (e instanceof Refused && e.why === 'newer') await this.start(); else this.fail(e)
    }
  }

  /** The account is deleted. The work on this device stays. */
  forget(): void { this.left = true; this.era++; this.unbase(); this.hush(); this.w.store.removeItem(MEMORY); this.say('signin') }

  /** When the visitor comes back to this tab after a while. */
  async back(): Promise<void> { if (this.w.now() - this.asked > 60_000 && !this.busy && (this.status !== 'signin' || recall(this.w.store)?.on)) await this.start() }

  /** Saves what leaves the device with the account. True when the account has it, or never takes it because it is full. */
  private async flush(): Promise<boolean> {
    const waits = async () => {
      const seen = recall(this.w.store)?.seen
      for (const i of this.items) if (i.quiet && !this.stuck.has(i.name) && !this.tight.has(i.name)) { const raw = await this.read(i); if (raw !== null && !(seen?.[i.name] && fits(raw, seen[i.name]!)) && await this.isMine(i, raw)) return true }
      return false
    }
    for (let n = 0; n < 4; n++) {
      await this.tick(true)
      if (this.status === 'signin' || !await waits()) return true
      await this.start()
    }
    return false
  }

  /** Signs out. `remove` also takes the work off this device, but only once all of it is in the account. False when it did not happen. */
  async leave(remove: boolean): Promise<boolean> {
    // A round that is under way ends first, because a second one would do nothing.
    for (let n = 0; this.busy && n < 100; n++) await new Promise((done) => setTimeout(done, 100))
    if (!remove) {
      // The history leaves this device now, so what is new in it has to be in the account. Another device may have
      // saved its own meanwhile: then the first round only puts both together.
      if (!await this.flush()) return false
    } else {
      await this.start()
      if (!await this.flush()) return false
      if (this.clash.length || this.stuck.size || this.blind.size || this.mixed || this.status !== 'saved' && this.status !== 'newer') return false
    }
    // Only the server can end a sign-in: the cookie cannot be reached from here.
    try { await this.w.ask('signout') } catch (e) { if (!(e instanceof Refused && e.why === 'signin')) return false }
    this.left = true
    this.era++
    if (!remove) { this.out(); this.say('signin'); return true }
    for (const i of this.items) if (i.write) await i.write(null)
    const wipe = () => { this.wipeLocal(); for (const i of this.items) if (!i.write) this.w.store.removeItem(i.name); this.unbase(); this.w.store.removeItem(MEMORY) }
    wipe()
    this.w.reload(wipe)
    return true
  }
}

/** What another tab did to the account. A page that nobody has used yet opens again, any other one offers it. */
export function watch(sync: Sync): () => void {
  const heard = (e: StorageEvent) => {
    if (e.key !== MEMORY) { if (e.key) sync.heard(e.key, e.newValue); return }
    const then = e.oldValue ? JSON.parse(e.oldValue) as Memory : null, now = e.newValue ? JSON.parse(e.newValue) as Memory : null
    if (then && (!now || now.uid !== then.uid)) location.reload()
    else if (now?.pulled !== then?.pulled) { if (touched()) sync.outdated(then); else location.reload() }
    // Somebody signed in again over there.
    else if (now?.on && !then?.on) void sync.start()
  }
  addEventListener('storage', heard)
  return () => removeEventListener('storage', heard)
}

export const browser = (): World => ({
  store: localStorage, names: () => Object.keys(localStorage), session: sessionStorage, sessionNames: () => Object.keys(sessionStorage), calm, ask: askServer, now: () => Date.now(), touched,
  reload: (after) => { addEventListener('pagehide', after); document.addEventListener('visibilitychange', after); location.reload() },
})
