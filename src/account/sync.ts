import { ask as askServer, Refused, type Loaded, type State, type User, type Version } from './api'
import { MEMORY, recall, type Memory, type Store } from './memory'
import { touched } from './touched'
import type { Item, Product } from './types'

const PULLED = 'sparow-account-pulled'
/** Tells the page after the reload that the visitor asked for the account's work, so it can say that it is here. */
export const HELLO = 'sparow-account-hello'

export type Status = 'saved' | 'saving' | 'offline' | 'signin' | 'full' | 'big' | 'newer' | 'choose'
export type Side = 'here' | 'account'

export interface World { store: Store; session: Store; ask: typeof askServer; now: () => number; reload: (after: () => void) => void; touched: () => boolean }

/**
 * A short fingerprint of a text (cyrb53), to see that it changed without keeping it twice. Ids do not count: some tools
 * make new ones for their rows whenever a page opens, and that is no work of the visitor.
 */
export function print(text: string | null): string {
  if (text === null) return ''
  const raw = text.replace(/"id":"[^"]*"/g, '"id"')
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < raw.length; i++) { const c = raw.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}.${raw.length}`
}

/** One thing to put on this device: its text, the account's version, and the fingerprint of the account's text. */
type Put = [item: Item, text: string | null, version: number, print: string, join?: boolean]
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
  private asked = 0
  private busy = false
  private uid = ''
  /** Both parts of a list wait to be put together, so this device still has something that the account lacks. */
  private mixed = false

  constructor(readonly product: Product, private w: World) {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private say(s: Status) { if (this.clash.length && s === 'saved') s = 'choose'; this.status = s; this.listeners.forEach((f) => f()) }

  private get items() { return this.product.items }
  private async read(i: Item) { return i.read ? i.read() : this.w.store.getItem(i.name) }
  private remember(change: (m: Memory) => void) {
    const m = recall(this.w.store)
    // Another tab may have signed in as somebody else by now.
    if (!m || m.uid !== this.uid) return
    change(m)
    this.w.store.setItem(MEMORY, JSON.stringify(m))
  }
  /** Where nobody can tell, it counts as the visitor's own. */
  private async isMine(i: Item, raw: string | null) {
    if (raw === null) return false
    try { return await (i.mine?.(raw) ?? true) } catch { return true }
  }

  /** After signing in, or when a page opens and this device is signed in. */
  async start(state?: State, asked = !!state): Promise<void> {
    if (state) this.left = false
    await turn(async () => {
      try {
        const s = state ?? await this.w.ask<State>('state')
        this.asked = this.w.now()
        if (!s.user) { this.uid ||= recall(this.w.store)?.uid ?? ''; this.remember((m) => { m.on = false }); this.say('signin'); return }
        await this.compare(s.user, s.items ?? {}, asked)
      } catch (e) { this.fail(e) }
    })
  }

  private fail(e: unknown) {
    const why = e instanceof Refused ? e.why : 'offline'
    if (why === 'signin') this.remember((m) => { m.on = false })
    this.say(why === 'signin' || why === 'full' || why === 'big' ? why : 'offline')
  }

  private async compare(user: User, there: Record<string, Version>, asked: boolean) {
    const was = recall(this.w.store)
    this.uid = user.uid
    // Work of somebody else, or of another account of the same person, is never mixed in without a question.
    const switched = !!was && was.uid !== user.uid, other = switched || !!was?.strange
    const memory: Memory = switched || !was ? { uid: user.uid, email: user.email, on: true, at: '', seen: {} } : { ...was, email: user.email, on: true }
    const pull: Item[] = [], doubt: Item[] = [], push: [Item, string | null, number][] = []
    for (const i of this.items) {
      const here = await this.read(i)
      this.last.set(i.name, here)
      const seen = memory.seen[i.name], far = there[i.name]
      // An account that is behind this device was put back from a safety copy: this device has the newer work.
      const behind = !!seen && (far?.v ?? 0) < seen[0]
      const mine = await this.isMine(i, here)
      const changed = !(i.key && here === null) && (behind || (seen ? print(here) !== seen[1] : here !== null))
      const newer = !behind && !!far && far.v !== (seen?.[0] ?? 0)
      if (other && mine && !i.minor && !(seen && !changed)) doubt.push(i)
      else if (newer && (!changed || i.minor && !i.merge || !mine && !known(seen))) pull.push(i)
      else if (newer) doubt.push(i)
      else if (changed && (mine || known(seen))) push.push([i, here, far?.v ?? 0])
    }
    const names = [...pull, ...doubt].filter((i) => there[i.name]).map((i) => i.name)
    const got = names.length ? await this.w.ask<Loaded>('load', { names }) : { uid: user.uid, items: {} }
    if (got.uid !== user.uid) throw new Refused('signin')
    const write: Put[] = []
    this.clash = []
    this.mixed = false
    for (const i of pull) { const g = got.items[i.name]; if (g) write.push([i, g.value, g.v, print(g.value)]) }
    for (const i of doubt) {
      const g = got.items[i.name], here = this.last.get(i.name) ?? null
      if (g && print(g.value) === print(here)) memory.seen[i.name] = [g.v, print(here)]
      else if (i.key && here !== null && g?.value && !other) write.push([i, g.value, g.v, print(g.value), true])
      else if (i.merge && here !== null && g?.value && !other) {
        const both = i.merge(here, g.value)
        // First this device gets both parts. When the page is open again, they are a change that goes to the account.
        if (both !== here) { write.push([i, both, g.v, print(g.value)]); this.mixed ||= both !== g.value }
        else push.push([i, both, g.v])
      }
      // Removed there, but worked on here: the work stays.
      else if (!other && (!g || g.value === null)) push.push([i, here, g?.v ?? 0])
      else this.clash.push({ item: i, here, there: g?.value ?? null, v: g?.v ?? 0, at: g?.at ?? '' })
    }
    // The question outlives this page, so that the next one does not take the work for this account's.
    this.reason = other ? 'stranger' : this.clash.some((c) => known(memory.seen[c.item.name])) ? 'both' : 'before'
    if (other && this.clash.length) memory.strange = true; else delete memory.strange
    this.w.store.setItem(MEMORY, JSON.stringify(memory))
    for (const [i, value, base] of push) await this.save(user.uid, i, value, base)
    if (write.length) await this.take(write, asked)
    else this.say('saved')
  }

  private async save(uid: string, i: Item, value: string | null, base: number) {
    this.say('saving')
    const { v } = await this.w.ask<{ v: number }>('save', { uid, name: i.name, base, value: whole(value) })
    this.remember((m) => { m.seen[i.name] = [v, print(value)]; m.at = new Date(this.w.now()).toISOString() })
  }

  /** Puts the account's work on this device. The page reads it when it opens, so it has to open again. */
  private async take(all: Put[], asked: boolean, answered = false) {
    const soon = Number(this.w.session.getItem(PULLED)) > this.w.now() - 20_000
    if (!asked && (this.w.touched() || soon)) { this.say('newer'); return }
    for (const [i, value, , , join] of all) if (i.write) await i.write(value, join)
    const put = () => {
      for (const [i, value] of all) if (!i.write) { if (value === null) this.w.store.removeItem(i.name); else this.w.store.setItem(i.name, value) }
    }
    try { put() } catch { this.say('big'); return }
    this.remember((m) => {
      for (const [i, , v, p] of all) m.seen[i.name] = [v, p]
      m.pulled = this.w.now()
      m.at ||= new Date(m.pulled).toISOString()
      if (answered) delete m.strange
    })
    this.w.session.setItem(PULLED, String(this.w.now()))
    if (asked) this.w.session.setItem(HELLO, '1')
    // The page writes its old text once more while it closes. This comes after it.
    this.w.reload(put)
  }

  /** Another tab has taken newer work over, and this page still shows the old. */
  outdated(): void { this.say('newer') }

  /** Shows the newer work of the other device now, at the visitor's own wish. */
  async show(): Promise<void> { await this.start(undefined, true) }

  /** The answer to the question which copy stays. */
  async choose(side: Side): Promise<void> {
    const clash = this.clash
    this.clash = []
    if (side === 'account') await this.settle(clash)
    else await turn(async () => {
      const m = recall(this.w.store)
      if (!m) return
      // The account's key is never lost: its work and that of this device become one.
      const two = clash.filter((c) => c.item.key && c.there)
      try {
        for (const c of clash) if (!two.includes(c)) await this.save(m.uid, c.item, await this.read(c.item), c.v)
        this.remember((x) => { delete x.strange })
        if (two.length) await this.take(two.map((c): Put => [c.item, c.there, c.v, print(c.there), true]), true, true); else this.say('saved')
      } catch (e) { this.clash = clash; this.fail(e) }
    })
  }
  private async settle(clash: Sync['clash']) {
    await turn(async () => {
      const m = recall(this.w.store)
      if (!m) return
      try {
        const got = await this.w.ask<Loaded>('load', { names: clash.map((c) => c.item.name) })
        if (got.uid !== m.uid) throw new Refused('signin')
        await this.take(clash.map(({ item }): Put => { const g = got.items[item.name]; return [item, g?.value ?? null, g?.v ?? 0, print(g?.value ?? null)] }), true, true)
      } catch (e) { this.clash = clash; this.fail(e) }
    })
  }

  /** Runs every few seconds, and at once when the page is put away. */
  async tick(now = false): Promise<void> {
    if (this.busy || this.status === 'signin') return
    const m = recall(this.w.store)
    if (!m?.on) { this.say('signin'); return }
    if (m.uid !== this.uid) return this.start()
    const t = this.w.now()
    for (const i of this.items) {
      if (i.read) continue
      const raw = this.w.store.getItem(i.name)
      if (raw !== this.last.get(i.name)) { this.last.set(i.name, raw); if (!this.changed.has(i.name)) this.changed.set(i.name, t) }
    }
    const failed = this.status === 'offline' && t - this.asked > 30_000
    if (failed) { this.asked = t; this.changed.clear(); return this.start() }
    if (!this.changed.size || this.status === 'newer' || this.status === 'full') return
    if (this.status === 'saved') this.say('saving')
    // Short texts go after a few seconds, long ones with pictures in them at most once a minute.
    const size = Math.max(...[...this.changed.keys()].map((n) => this.last.get(n)?.length ?? 0))
    if (!now && t - Math.max(this.sent, Math.min(...this.changed.values())) < (size > 200_000 ? 60_000 : 6_000)) return
    this.busy = true
    this.sent = t
    try {
      await turn(async () => {
        for (const name of [...this.changed.keys()]) {
          this.changed.delete(name)
          const i = this.items.find((x) => x.name === name), seen = recall(this.w.store)?.seen[name], raw = this.w.store.getItem(name)
          if (!i || this.clash.some((c) => c.item === i) || seen?.[1] === print(raw) || !known(seen) && !await this.isMine(i, raw)) continue
          await this.save(m.uid, i, raw, seen?.[0] ?? 0)
        }
        this.say('saved')
      })
    } catch (e) {
      if (e instanceof Refused && e.why === 'newer') await this.start(); else this.fail(e)
    } finally { this.busy = false }
  }

  /** The account is deleted. The work on this device stays. */
  forget(): void { this.left = true; this.w.store.removeItem(MEMORY); this.say('signin') }

  /** When the visitor comes back to this tab after a while. */
  async back(): Promise<void> { if (this.w.now() - this.asked > 60_000 && this.status !== 'signin' && !this.busy) await this.start() }

  /** Signs out. `remove` also takes the work off this device, but only once all of it is in the account. */
  async leave(remove: boolean): Promise<boolean> {
    if (remove) {
      await this.start()
      if (this.status !== 'saved' && (this.status !== 'newer' || this.mixed)) return false
    }
    try { await this.w.ask('signout') } catch { if (remove) return false }
    this.left = true
    if (!remove) { this.remember((m) => { m.on = false }); this.say('signin'); return true }
    for (const i of this.items) if (i.write) await i.write(null)
    const wipe = () => { for (const i of this.items) if (!i.write) this.w.store.removeItem(i.name); this.w.store.removeItem(MEMORY) }
    wipe()
    this.w.reload(wipe)
    return true
  }
}


/** What another tab did to the account. A page that nobody has used yet opens again, any other one offers it. */
export function watch(sync: Sync): () => void {
  const heard = (e: StorageEvent) => {
    if (e.key !== MEMORY) return
    const then = e.oldValue ? JSON.parse(e.oldValue) as Memory : null, now = e.newValue ? JSON.parse(e.newValue) as Memory : null
    if (then && (!now || now.uid !== then.uid)) location.reload()
    else if (now?.pulled !== then?.pulled) { if (touched()) sync.outdated(); else location.reload() }
  }
  addEventListener('storage', heard)
  return () => removeEventListener('storage', heard)
}

export const browser = (): World => ({
  store: localStorage, session: sessionStorage, ask: askServer, now: () => Date.now(), touched,
  reload: (after) => { addEventListener('pagehide', after); document.addEventListener('visibilitychange', after); location.reload() },
})
