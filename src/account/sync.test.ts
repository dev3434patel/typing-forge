import { beforeEach, describe, expect, it } from 'vitest'
import { Refused, type User } from './api'
import { MEMORY, recall } from './memory'
import { print, Sync, type World } from './sync'
import type { Item } from './types'

class Memo { data = new Map<string, string>(); getItem = (k: string) => this.data.get(k) ?? null; setItem = (k: string, v: string) => { this.data.set(k, v) }; removeItem = (k: string) => { this.data.delete(k) } }
let desk: Record<string, Record<string, { v: number; at: string; value: string | null }>>
let time: number
let down: boolean
beforeEach(() => { desk = {}; time = 1_800_000_000_000; down = false })

const list = (raw: string) => JSON.parse(raw) as string[]
const items: Item[] = [
  { name: 'work', mine: (raw) => raw !== 'sample' }, { name: 'liked', minor: true },
  { name: 'keys', merge: (a, b) => JSON.stringify([...new Set([...list(b), ...list(a)])]) },
]
/** A browser with one page open. The page writes "work" back as it had it in memory when it closes, like our tools do. */
class Device {
  store = new Memo(); session = new Memo(); user: User | null = null; opened = 0; touched = false
  sync!: Sync
  private screen: string | null = null
  constructor(readonly start: string | null = 'sample', private more: Item[] = []) { if (start !== null) this.store.setItem('work', start); this.make() }
  private make() { this.screen = this.store.getItem('work') ?? this.start; if (this.screen !== null) this.store.setItem('work', this.screen); this.touched = false; this.opened++; this.sync = new Sync({ name: 'Test', items: [...items, ...this.more], keeps: { en: '', hi: '' } }, this.world) }
  private world: World = {
    store: this.store, session: this.session, now: () => time, touched: () => this.touched,
    reload: (after) => { if (this.screen !== null) this.store.setItem('work', this.screen); after(); this.make() },
    ask: async <T,>(act: string, d: object = {}): Promise<T> => {
      if (down) throw new Refused('offline')
      const { name = '', names = [], base, value = null, uid } = d as { name?: string; names?: string[]; base?: number; value?: string | null; uid?: string }
      if (act === 'signout') { this.user = null; return {} as T }
      const mine = this.user && (desk[this.user.uid] ??= {})
      if (act === 'state') return { user: this.user, items: Object.fromEntries(Object.entries(mine ?? {}).map(([k, i]) => [k, { v: i.v, at: i.at, gone: i.value === null }])) } as T
      if (!mine) throw new Refused('signin')
      if (act === 'load') return { uid: this.user?.uid, items: Object.fromEntries(names.filter((n) => mine[n]).map((n) => [n, { ...mine[n] }])) } as T
      if (uid !== this.user?.uid) throw new Refused('signin')
      if ((mine[name]?.v ?? 0) !== base) throw new Refused('newer')
      mine[name] = { v: base! + 1, at: new Date(time).toISOString(), value }
      return { v: base! + 1 } as T
    },
  }
  /** The person signs in on this page. */
  async signIn(uid: string) { this.user = { uid, email: `${uid}@example.in` }; this.touched = true; await this.sync.start({ user: this.user, items: (await this.world.ask<{ items: never }>('state')).items }); await this.settle() }
  /** After a reload the page starts the account by itself. */
  async settle() { for (let i = 0; i < 4; i++) { const n = this.opened; await this.sync.start(); if (n === this.opened) return } throw new Error('the page opens again and again') }
  async open() { time += 30_000; this.make(); await this.settle() }
  type(text: string) { this.touched = true; this.screen = text; this.store.setItem('work', text) }
  get work() { return this.store.getItem('work') }
}
const far = (uid: string, name = 'work') => desk[uid]?.[name]?.value

describe('one person, two devices', () => {
  it('saves the work of the first and brings it to the second, whose sample goes', async () => {
    const a = new Device(); a.type('bill 1'); await a.signIn('asha')
    expect(far('asha')).toBe('bill 1')
    const b = new Device(); await b.signIn('asha')
    expect(b.work).toBe('bill 1'); expect(b.sync.status).toBe('saved'); expect(b.opened).toBe(2)
  })
  it('does not save a sample as work', async () => {
    const a = new Device(); await a.signIn('asha')
    expect(far('asha')).toBeUndefined(); time += 10_000; await a.sync.tick(); time += 10_000; await a.sync.tick()
    expect(far('asha')).toBeUndefined()
  })
  it('sends a change after a few seconds, and the other device gets it when it opens', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha')
    const b = new Device(); await b.signIn('asha')
    a.type('2'); await a.sync.tick(); expect(far('asha')).toBe('1')
    time += 7000; await a.sync.tick(); expect(far('asha')).toBe('2')
    await b.open(); expect(b.work).toBe('2')
    b.type('3'); time += 7000; await b.sync.tick(true); await a.open(); expect(a.work).toBe('3')
  })
  it('takes no new row ids for work: some tools make them whenever a page opens', async () => {
    const a = new Device(); a.type('{"id":"x1","n":1}'); await a.signIn('asha'); const b = new Device(); await b.signIn('asha')
    a.type('{"id":"x1","n":2}'); await a.sync.tick(true)
    b.type('{"id":"y7","n":1}'); await b.open(); expect(b.sync.clash).toEqual([]); expect(b.work).toBe('{"id":"x1","n":2}')
  })
  it('does not change a page under the hands of its user, but offers the newer work', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); const b = new Device(); await b.signIn('asha')
    a.type('2'); await a.sync.tick(true)
    b.touched = true; await b.sync.start(); expect(b.sync.status).toBe('newer'); expect(b.work).toBe('1')
    await b.sync.show(); expect(b.work).toBe('2')
  })
  it.each(['here', 'account'] as const)('asks when both changed, and keeps: %s', async (side) => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); const b = new Device(); await b.signIn('asha')
    a.type('from a'); await a.sync.tick(true); b.type('from b'); await b.sync.tick(true)
    expect(b.sync.status).toBe('choose'); expect(b.sync.clash[0]?.there).toBe('from a')
    expect([b.work, far('asha')]).toEqual(['from b', 'from a'])
    time += 90_000; await b.sync.tick(); expect(far('asha')).toBe('from a')
    await b.sync.choose(side); await b.settle(); await a.open()
    const want = side === 'here' ? 'from b' : 'from a'
    expect([a.work, b.work, far('asha')]).toEqual([want, want, want]); expect(b.sync.status).toBe('saved')
  })
  it('puts lists of both together, and takes favourites from the account', async () => {
    const a = new Device(); a.store.setItem('keys', '["k1"]'); a.store.setItem('liked', 'x'); await a.signIn('asha')
    const b = new Device(); b.store.setItem('keys', '["k2"]'); b.store.setItem('liked', 'y'); await b.signIn('asha')
    expect(b.store.getItem('keys')).toBe('["k1","k2"]'); expect(far('asha', 'keys')).toBe('["k1","k2"]'); expect(b.store.getItem('liked')).toBe('x')
    await a.open(); expect(a.store.getItem('keys')).toBe('["k1","k2"]')
  })
  it('removes on the other device what was removed here, but not what was worked on there', async () => {
    const a = new Device(null); a.store.setItem('keys', '["k"]'); await a.signIn('asha'); const b = new Device(null); await b.signIn('asha'); const c = new Device(null); await c.signIn('asha')
    a.store.removeItem('keys'); await a.sync.tick(true); expect(far('asha', 'keys')).toBeNull()
    await b.open(); expect(b.store.getItem('keys')).toBeNull()
    c.store.setItem('keys', '["k","new"]'); await c.sync.tick(true); expect(far('asha', 'keys')).toBe('["k","new"]')
  })
  it('keeps the newer work of the device when the account was put back from an older copy', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); const old = structuredClone(desk)
    a.type('2'); await a.sync.tick(true); a.type('3'); time += 7000; await a.sync.tick(true); desk = old
    await a.open(); expect(a.work).toBe('3'); expect(far('asha')).toBe('3')
  })
})

describe('two people on one device', () => {
  it('asks before the work of the first goes to the second, also after the page was opened again', async () => {
    const a = new Device(); a.type('of asha'); await a.signIn('asha'); await a.sync.leave(false); a.user = null
    expect(a.work).toBe('of asha')
    desk.ravi = { liked: { v: 1, at: '', value: 'z' } }
    await a.signIn('ravi'); expect(a.sync.status).toBe('choose'); expect(far('ravi')).toBeUndefined()
    await a.open(); expect(a.sync.status).toBe('choose'); expect(far('ravi')).toBeUndefined()
    await a.sync.choose('account'); await a.settle()
    expect(a.work).toBe('sample'); expect(far('ravi')).toBeUndefined(); expect(far('asha')).toBe('of asha'); expect(a.sync.status).toBe('saved')
    a.type('of ravi'); await a.sync.tick(true); expect(far('ravi')).toBe('of ravi')
  })
  it('puts it into the second account only when told to', async () => {
    const a = new Device(); a.type('of asha'); await a.signIn('asha'); await a.sync.leave(false)
    await a.signIn('ravi'); await a.sync.choose('here'); expect(far('ravi')).toBe('of asha')
    await a.open(); expect(a.sync.status).toBe('saved')
  })
  it('takes the work off the device, but only when the account has all of it', async () => {
    const a = new Device(null); a.store.setItem('work', 'pay'); await a.signIn('asha')
    a.store.setItem('work', 'pay 2'); down = true
    expect(await a.sync.leave(true)).toBe(false); expect(a.work).toBe('pay 2')
    down = false; expect(await a.sync.leave(true)).toBe(true)
    expect(far('asha')).toBe('pay 2'); expect(a.work).toBeNull(); expect(a.store.getItem(MEMORY)).toBeNull()
  })
})

describe('a key to work on the server of the product', () => {
  /** What the server holds: the work behind each key. Joined keys share one list. */
  let cards: Record<string, string[]>
  const phone = (first: string | null) => {
    const jar = { key: first }
    const device = new Device('sample', [{ name: 'owner', key: true, read: async () => jar.key && cards[jar.key] ? jar.key : null, write: async (raw, join) => {
      if (raw === null) { jar.key = null; return }
      const [mine, theirs] = [jar.key ? cards[jar.key] : undefined, cards[raw]]
      if (!theirs) return
      if (join && mine && mine !== theirs) { theirs.push(...mine); for (const k of Object.keys(cards)) if (cards[k] === mine) cards[k] = theirs }
      jar.key = raw
    } }])
    return { jar, device, get cards() { return jar.key ? [...cards[jar.key] ?? []].sort() : null } }
  }
  beforeEach(() => { cards = { ka: ['a'], kb: ['b'], kc: ['c'] } })
  it('goes to a device that has none, and makes one of two', async () => {
    const a = phone('ka'); await a.device.signIn('asha'); expect(far('asha', 'owner')).toBe('ka')
    const b = phone(null); await b.device.signIn('asha'); expect(b.cards).toEqual(['a'])
    const c = phone('kc'); await c.device.signIn('asha')
    expect(c.cards).toEqual(['a', 'c']); expect(c.device.sync.status).toBe('saved'); expect(far('asha', 'owner')).toBe('ka')
    await a.device.open(); expect(a.cards).toEqual(['a', 'c'])
  })
  it('is not lost when a device forgets it, and does not come back there by itself', async () => {
    const a = phone('ka'); await a.device.signIn('asha')
    a.jar.key = null; await a.device.open(); expect(far('asha', 'owner')).toBe('ka'); expect(a.jar.key).toBeNull()
    const b = phone(null); await b.device.signIn('asha'); expect(b.cards).toEqual(['a'])
  })
  it('follows a replaced key, and starts again after a dead one', async () => {
    const a = phone('ka'), b = phone(null); await a.device.signIn('asha'); await b.device.signIn('asha')
    cards.k2 = cards.ka!; delete cards.ka; a.jar.key = 'k2'
    await a.device.open(); expect(far('asha', 'owner')).toBe('k2')
    await b.device.open(); expect(b.jar.key).toBe('k2')
    // Everything erased: the key opens nothing, on no device. New work brings a new key.
    cards = { kn: ['n'] }; const c = phone(null); await c.device.signIn('asha'); expect(c.jar.key).toBeNull()
    c.jar.key = 'kn'; await c.device.open(); expect(far('asha', 'owner')).toBe('kn')
  })
  it('of a device with new work replaces a dead one in the account', async () => {
    const a = phone('ka'); await a.device.signIn('asha'); delete cards.ka
    const b = phone('kb'); await b.device.signIn('asha'); expect(b.jar.key).toBe('kb')
    await b.device.open(); expect(far('asha', 'owner')).toBe('kb')
  })
  it('of another person asks first, and the key of the account is never lost', async () => {
    const r = phone('kb'); await r.device.signIn('ravi')
    const a = phone('ka'); await a.device.signIn('asha'); await a.device.sync.leave(false)
    await a.device.signIn('ravi'); expect(a.device.sync.status).toBe('choose'); expect(a.cards).toEqual(['a'])
    await a.device.sync.choose('here'); await a.device.settle()
    expect(far('ravi', 'owner')).toBe('kb'); expect(a.cards).toEqual(['a', 'b'])
    const b = phone('kc'); await b.device.signIn('asha'); await b.device.sync.leave(false)
    await b.device.signIn('ravi'); await b.device.sync.choose('account'); await b.device.settle()
    expect(b.jar.key).toBe('kb')
  })
  it('leaves with the account', async () => {
    const a = phone('ka'); await a.device.signIn('asha'); expect(await a.device.sync.leave(true)).toBe(true)
    expect(a.jar.key).toBeNull(); expect(far('asha', 'owner')).toBe('ka')
  })
})

describe('when something is wrong', () => {
  it('waits without a line and sends everything later', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); down = true
    a.type('2'); await a.sync.tick(true); expect(a.sync.status).toBe('offline')
    down = false; time += 31_000; await a.sync.tick(); expect(far('asha')).toBe('2'); expect(a.sync.status).toBe('saved')
  })
  it('stops when the sign-in has ended, and goes on after a new one', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); a.user = null
    a.type('2'); await a.sync.tick(true); expect(a.sync.status).toBe('signin'); expect(recall(a.store)?.on).toBe(false)
    await a.signIn('asha'); expect(far('asha')).toBe('2'); expect(a.sync.status).toBe('saved')
  })
  it('sees that a text changed', () => { expect(print('a')).not.toBe(print('b')); expect(print(null)).toBe(''); expect(print('')).not.toBe('') })
})
