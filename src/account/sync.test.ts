import { beforeEach, describe, expect, it } from 'vitest'
import { Refused, type User } from './api'
import { add, HISTORY, parse } from './history'
import { BEFORE, MEMORY, recall, type Memory } from './memory'
import { mixer } from './merge'
import { fits, print } from './print'
import { Sync, type World } from './sync'
import type { Item } from './types'

class Memo { data = new Map<string, string>(); names = () => [...this.data.keys()]; getItem = (k: string) => this.data.get(k) ?? null; setItem = (k: string, v: string) => { this.data.set(k, v) }; removeItem = (k: string) => { this.data.delete(k) } }
let desk: Record<string, Record<string, { v: number; at: string; value: string | null }>>
let time: number
let down: boolean
/** What the server refuses, and what happens while it loads something. */
let refuse: (name: string, value: string | null) => string
let meanwhile: () => void
beforeEach(() => { desk = {}; time = 1_800_000_000_000; down = false; refuse = () => ''; meanwhile = () => {} })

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
  /** How the page tidies the work whenever it opens. The other tests write into the store without a touch, so they go without. */
  tidy: ((raw: string | null) => string | null) | null = null
  private was = new Map<string, string | null>(); private left = new Map<string, string | null>()
  constructor(readonly start: string | null = 'sample', private more: Item[] = [], beside?: Device) { if (beside) { this.store = beside.store; this.user = beside.user } else if (start !== null) this.store.setItem('work', start); this.make() }
  private make() { this.world.store = this.store; this.was = new Map(this.store.names().map((n) => [n, this.store.getItem(n)])); this.left.clear(); this.screen = this.store.getItem('work') ?? this.start; if (this.tidy) this.screen = this.tidy(this.screen); if (this.screen !== null) this.store.setItem('work', this.screen); this.touched = false; this.opened++; this.sync = new Sync({ name: 'Test', items: [...items, ...this.more], keeps: { en: '', hi: '' }, desk: () => Promise.reject(new Error('no desk')), many: /^card-/, local: /^only-/ }, this.world) }
  private world: World = {
    store: null as never, names: () => this.store.names(), session: this.session, sessionNames: () => this.session.names(), calm: (n) => (this.tidy && this.was.has(n) ? { was: this.was.get(n)!, now: this.left.get(n) ?? this.store.getItem(n) } : undefined), now: () => time, touched: () => this.touched,
    reload: (after) => { if (this.screen !== null) this.store.setItem('work', this.screen); after(); this.make() },
    ask: async <T,>(act: string, d: object = {}): Promise<T> => {
      if (down) throw new Refused('offline')
      const { name = '', names = [], base, value = null, uid } = d as { name?: string; names?: string[]; base?: number; value?: string | null; uid?: string }
      if (act === 'signout') { this.user = null; return {} as T }
      const mine = this.user && (desk[this.user.uid] ??= {})
      if (act === 'state') return { user: this.user, items: Object.fromEntries(Object.entries(mine ?? {}).map(([k, i]) => [k, { v: i.v, at: i.at, gone: i.value === null }])) } as T
      if (!mine) throw new Refused('signin')
      if (act === 'load') { const then = meanwhile; meanwhile = () => {}; then() }
      if (act === 'load') return { uid: this.user?.uid, items: Object.fromEntries(names.filter((n) => mine[n]).map((n) => [n, { ...mine[n] }])) } as T
      if (uid !== this.user?.uid) throw new Refused('signin')
      if ((mine[name]?.v ?? 0) !== base) throw new Refused('newer')
      if (refuse(name, value)) throw new Refused(refuse(name, value))
      mine[name] = { v: base! + 1, at: new Date(time).toISOString(), value }
      return { v: base! + 1 } as T
    },
  }
  /** The person signs in on this page. */
  async signIn(uid: string) { this.user = { uid, email: `${uid}@example.in` }; this.touched = true; await this.sync.start({ user: this.user, items: (await this.world.ask<{ items: never }>('state')).items }); await this.settle() }
  /** After a reload the page starts the account by itself. */
  async settle() { for (let i = 0; i < 4; i++) { const n = this.opened; await this.sync.start(); if (n === this.opened) return } throw new Error('the page opens again and again') }
  async open() { time += 30_000; this.make(); await this.settle() }
  type(text: string) { if (!this.touched) for (const n of this.store.names()) this.left.set(n, this.store.getItem(n)!); this.touched = true; this.screen = text; this.store.setItem('work', text) }
  /** What another tab wrote comes here as a storage event. */
  hears(before: string | null) { this.sync.outdated(before ? JSON.parse(before) as Memory : null) }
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
  it('saves the history also while newer work waits, before all of it leaves the device', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); const b = new Device(); await b.signIn('asha')
    a.type('2'); await a.sync.tick(true)
    b.touched = true; await b.sync.start(); expect(b.sync.status).toBe('newer')
    add({ kind: 'file', name: 'mine' }, 'download', time, b.store)
    expect(await b.sync.leave(true)).toBe(true)
    expect(parse(far('asha', HISTORY) ?? null).list.map((e) => e.name)).toEqual(['mine']); expect(far('asha')).toBe('2')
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

describe('two tabs of one browser', () => {
  /** The second tab was used before the first one took newer work over. */
  const tabs = async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha')
    const one = new Device(); await one.signIn('asha'); const two = new Device('sample', [], one); await two.settle(); two.touched = true
    a.type('2'); await a.sync.tick(true)
    const before = one.store.getItem(MEMORY); await one.open(); expect(one.work).toBe('2'); two.hears(before)
    return { a, one, two }
  }
  it('opens the old page again when the visitor wants to see the newer work', async () => {
    const { two } = await tabs(); const n = two.opened
    expect(two.sync.status).toBe('newer'); await two.sync.start(); expect(two.sync.status).toBe('newer'); expect(two.opened).toBe(n)
    await two.sync.show(); expect(two.opened).toBe(n + 1); expect(two.work).toBe('2'); await two.settle(); expect(two.sync.status).toBe('saved'); expect(far('asha')).toBe('2')
  })
  it('asks when somebody works on in the old page, whichever tab looks first', async () => {
    const { one, two } = await tabs()
    two.type('1 and more'); await two.sync.tick(true)
    expect(two.sync.status).toBe('choose'); expect(far('asha')).toBe('2')
    time += 90_000; await one.sync.back(); expect(one.sync.status).toBe('choose'); expect(far('asha')).toBe('2')
    await two.sync.choose('here'); expect(far('asha')).toBe('1 and more')
  })
  it('takes the work of the other tab for no change of its own', async () => {
    const { one, two } = await tabs()
    one.type('3'); two.sync.heard('work', '3'); await two.sync.tick(true); expect(two.sync.clash).toEqual([])
    await one.sync.tick(true); expect(far('asha')).toBe('3')
  })
  it('goes on when somebody signs in again in the other tab', async () => {
    const one = new Device(); one.type('1'); await one.signIn('asha'); const two = new Device('sample', [], one); await two.settle()
    await one.sync.leave(false); two.user = null; await two.sync.tick(); expect(two.sync.status).toBe('signin')
    await one.signIn('asha'); two.user = one.user; time += 61_000; await two.sync.back(); expect(two.sync.status).toBe('saved')
    two.type('2'); await two.sync.tick(true); expect(far('asha')).toBe('2')
  })
})

describe('things that change while the account answers', () => {
  it.each(['shown on request', 'signed in'])('are not written over: %s', async (how) => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); const b = new Device(); if (how !== 'signed in') await b.signIn('asha')
    a.type('2'); await a.sync.tick(true)
    meanwhile = () => b.type('mine')
    if (how === 'signed in') await b.signIn('asha'); else await b.sync.show()
    expect(b.work).toBe('mine'); expect(b.sync.status).toBe('choose'); expect(b.sync.clash[0]?.there).toBe('2')
  })
  it('count also where they do not lie in localStorage', async () => {
    let runs = '["r1"]'
    const a = new Device('sample', [{ name: 'runs', read: async () => runs, write: async (raw) => { runs = raw ?? '' } }]); await a.signIn('asha'); expect(far('asha', 'runs')).toBe('["r1"]')
    runs = '["r1","r2"]'; await a.sync.tick(); expect(far('asha', 'runs')).toBe('["r1"]')
    await a.sync.tick(true); expect(far('asha', 'runs')).toBe('["r1","r2"]')
    runs = '["r3"]'; time += 61_000; await a.sync.tick(); time += 7000; await a.sync.tick(); expect(far('asha', 'runs')).toBe('["r3"]')
  })
})

describe('things without a fixed name', () => {
  it('go to the other device, and leave a shared one', async () => {
    const a = new Device(); await a.signIn('asha'); a.store.setItem('card-7', 'draft'); a.store.setItem('theme', 'dark'); await a.sync.tick(true)
    expect(far('asha', 'card-7')).toBe('draft'); expect(far('asha', 'theme')).toBeUndefined()
    const b = new Device(); await b.signIn('asha'); expect(b.store.getItem('card-7')).toBe('draft')
    await a.sync.leave(true); expect(a.store.names().sort()).toEqual(['theme', 'work'])
    b.store.removeItem('card-7'); await b.sync.tick(true); expect(far('asha', 'card-7')).toBeNull()
    const c = new Device(null); await c.signIn('asha'); expect(c.opened).toBe(1)
  })
})

describe('a list that knows what both began with', () => {
  const lines: Item = { name: 'lines', base: true, merge: (here, there, base) => (base === null ? null : JSON.stringify([...list(there).filter((x) => list(here).includes(x) || !list(base).includes(x)), ...list(here).filter((x) => !list(there).includes(x) && !list(base).includes(x))])) }
  it('loses neither an edit nor a removal, and asks where it cannot tell', async () => {
    const a = new Device(null, [lines]), b = new Device(null, [lines])
    a.store.setItem('lines', '["x","y"]'); await a.signIn('asha'); await b.signIn('asha')
    a.store.setItem('lines', '["x"]'); await a.sync.tick(true); b.store.setItem('lines', '["x","y","z"]'); await b.sync.tick(true); await b.open()
    expect(b.store.getItem('lines')).toBe('["x","z"]'); expect(far('asha', 'lines')).toBe('["x","z"]')
    const c = new Device(null, [lines]); c.store.setItem('lines', '["c"]'); await c.signIn('asha'); expect(c.sync.status).toBe('choose')
    await b.sync.leave(true); expect(b.store.names()).toEqual([])
  })
})

describe('when something is wrong', () => {
  it('sends the rest when one thing is too large, and says so until that one changes', async () => {
    const a = new Device(); await a.signIn('asha'); refuse = (_, value) => ((value?.length ?? 0) > 9 ? 'big' : '')
    a.type('far too large'); a.store.setItem('liked', 'x'); await a.sync.tick(true)
    expect(a.sync.status).toBe('big'); expect(far('asha', 'liked')).toBe('x')
    a.store.setItem('liked', 'y'); await a.sync.tick(true); expect(far('asha', 'liked')).toBe('y'); expect(a.sync.status).toBe('big'); expect(await a.sync.leave(true)).toBe(false)
    a.type('small'); await a.sync.tick(true); expect(far('asha')).toBe('small'); expect(a.sync.status).toBe('saved')
  })
  it('tries again when something made room in a full account', async () => {
    const a = new Device(); a.store.setItem('keys', '["old"]'); await a.signIn('asha')
    refuse = (name) => (name === 'work' && far('asha', 'keys') !== '[]' ? 'full' : ''); a.type('new'); await a.sync.tick(true); expect(a.sync.status).toBe('full')
    a.store.setItem('keys', '[]'); await a.sync.tick(true); await a.sync.tick(true); expect(far('asha')).toBe('new'); expect(a.sync.status).toBe('saved')
  })
  it('does not say saved when only the later of two changes arrived', async () => {
    const a = new Device(); await a.signIn('asha'); down = true; a.type('1'); await a.sync.tick(true); down = false
    a.store.setItem('liked', 'x'); await a.sync.tick(true); expect([far('asha'), far('asha', 'liked'), a.sync.status]).toEqual(['1', 'x', 'saved'])
  })
  it('does not sign out without the server', async () => {
    const a = new Device(); await a.signIn('asha'); down = true
    expect(await a.sync.leave(false)).toBe(false); expect(recall(a.store)?.on).toBe(true)
  })
  it('removes nothing while the visitor still has to choose, also when other newer work waits', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); const b = new Device(); await b.signIn('asha')
    a.type('from a'); a.store.setItem('liked', 'x'); await a.sync.tick(true); b.type('from b'); await b.sync.start()
    expect(b.sync.status).toBe('newer'); expect(await b.sync.leave(true)).toBe(false); expect(b.work).toBe('from b')
  })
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

describe('what is no question', () => {
  const two = async (first: string) => { const a = new Device(); a.type(first); await a.signIn('asha'); const b = new Device(); await b.signIn('asha'); return [a, b] as const }
  it('is another order of the fields', async () => {
    const [a, b] = await two('{"x":1,"y":2}')
    a.type('{"x":1,"y":3}'); await a.sync.tick(true)
    b.tidy = (raw) => (raw === '{"x":1,"y":2}' ? '{"y":2,"x":1}' : raw)
    await b.open(); expect(b.sync.clash).toEqual([]); expect(b.work).toBe('{"x":1,"y":3}')
  })
  it('is what the page tidies up by itself, also when somebody works on afterwards', async () => {
    const [a, b] = await two('{"n":1}')
    a.tidy = (raw) => raw && JSON.stringify({ day: 'today', ...JSON.parse(raw) as object })
    await a.open(); const before = desk.asha!.work!.v
    time += 10_000; await a.sync.tick(true); expect(desk.asha!.work!.v).toBe(before)
    a.type('{"day":"today","n":2}'); await a.sync.tick(true); expect(far('asha')).toBe('{"day":"today","n":2}')
    await b.open(); expect(b.work).toBe('{"day":"today","n":2}')
  })
  it('is the fingerprint of an older version of this code', async () => {
    const [a, b] = await two('{"x":1}')
    a.type('{"x":2}'); await a.sync.tick(true)
    const m = recall(b.store)!; m.seen.work = [m.seen.work![0], '1x.y']; b.store.setItem(MEMORY, JSON.stringify(m)); await b.open(); expect(b.sync.status).toBe('choose')
    expect(fits('{"id":"9","x":1}', [1, '4k7'])).toBe(false)
  })
})

describe('after the answer', () => {
  const both: Item = { name: 'both', base: true, merge: mixer({}) }
  it.each(['here', 'account'] as const)('only the same thing is settled: %s', async (side) => {
    const a = new Device('sample', [both]), b = new Device('sample', [both])
    a.store.setItem('both', '{"x":0,"mine":0,"yours":0}'); await a.signIn('asha'); await b.signIn('asha')
    a.store.setItem('both', '{"x":1,"mine":1,"yours":0}'); await a.sync.tick(true)
    b.store.setItem('both', '{"x":2,"mine":0,"yours":2}'); await b.sync.tick(true)
    expect(b.sync.status).toBe('choose')
    await b.sync.choose(side); await b.settle(); await b.sync.tick(true); await a.open()
    const want = { x: side === 'here' ? 2 : 1, mine: 1, yours: 2 }
    expect([a, b].map((d) => JSON.parse(d.store.getItem('both')!) as unknown)).toEqual([want, want]); expect(b.sync.status).toBe('saved')
  })
})

describe('somebody else on this device', () => {
  const first = async () => { const a = new Device(); a.type('of asha'); a.store.setItem('liked', 'hers'); await a.signIn('asha'); await a.sync.leave(false); return a }
  it('does not get the habits of the first before the answer, and not with "account"', async () => {
    const a = await first(); a.store.setItem('only-here', 'x')
    await a.signIn('ravi'); expect(far('ravi', 'liked')).toBeUndefined(); expect(a.sync.status).toBe('choose')
    await a.sync.choose('account'); await a.settle()
    expect(a.store.getItem('liked')).toBeNull(); expect(a.store.getItem('only-here')).toBeNull(); expect(far('ravi', 'liked')).toBeUndefined(); expect(far('asha', 'liked')).toBe('hers')
  })
  it('gets them when the person says so', async () => {
    const a = await first(); await a.signIn('ravi'); await a.sync.choose('here'); expect(far('ravi', 'liked')).toBe('hers')
  })
  it('is not asked about habits alone that the first account has', async () => {
    const a = new Device(null); a.store.setItem('liked', 'hers'); await a.signIn('asha'); await a.sync.leave(false)
    await a.signIn('ravi'); expect(a.sync.status).toBe('saved'); expect(a.store.getItem('liked')).toBeNull(); expect(far('ravi', 'liked')).toBeUndefined()
  })
})

describe('when something fails', () => {
  it('knows who is signed in, although the work could not be loaded', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha')
    const b = new Device(); meanwhile = () => { down = true }
    const ask = b['world'].ask; b['world'].ask = async (act, d) => { if (act === 'load') throw new Refused('offline'); return ask(act, d) }
    await b.signIn('asha'); expect(b.sync.status).toBe('offline'); expect(recall(b.store)?.email).toBe('asha@example.in')
  })
  it('goes on without the thing that cannot be read, but takes nothing off the device', async () => {
    const a = new Device('sample', [{ name: 'cards', read: () => Promise.reject(new Error('down')), write: async () => {} }])
    a.type('1'); await a.signIn('asha'); expect(far('asha')).toBe('1'); expect(a.sync.status).toBe('saved')
    expect(await a.sync.leave(true)).toBe(false); expect(a.work).toBe('1')
  })
  it('takes with it what only this device knew', async () => {
    const a = new Device(null); a.store.setItem('only-list', 'x'); a.store.setItem('else', 'y'); a['session'].setItem('only-text', 'z'); await a.signIn('asha')
    expect(await a.sync.leave(true)).toBe(true); expect([a.store.getItem('only-list'), a.store.getItem('else'), a['session'].getItem('only-text')]).toEqual([null, 'y', null])
  })
})

describe('what a review found', () => {
  it('never sends a thing of somebody else that could not be read at first', async () => {
    let up = true
    const jar = { raw: null as string | null }
    const a = new Device(null, [{ name: 'far', read: () => (up ? Promise.resolve(jar.raw) : Promise.reject(new Error('down'))), write: async (raw) => { jar.raw = raw } }])
    await a.signIn('asha'); jar.raw = 'of asha'; await a.sync.tick(true); expect(far('asha', 'far')).toBe('of asha'); jar.raw = 'of asha, newer'; await a.sync.leave(false)
    up = false; await a.signIn('ravi'); expect(a.sync.status).toBe('saved')
    up = true; time += 90_000; await a.sync.tick(true); expect(far('ravi', 'far')).toBeUndefined(); expect(a.sync.status).toBe('choose')
    await a.open(); expect(a.sync.status).toBe('choose'); expect(a.sync.reason).toBe('stranger'); expect(far('ravi', 'far')).toBeUndefined()
    await a.sync.choose('account'); await a.settle(); expect(jar.raw).toBeNull(); expect(far('ravi', 'far')).toBeUndefined()
  })
  it('sends what somebody typed right after the page tidied up', async () => {
    const a = new Device(); a.type('{"n":1}'); await a.signIn('asha'); a.tidy = (raw) => raw
    await a.open(); a.store.setItem('work', '{"day":1,"n":1}'); a.type('{"day":1,"n":2}')
    time += 10_000; await a.sync.tick(true); expect(far('asha')).toBe('{"day":1,"n":2}')
  })
  it('keeps the old fingerprint where a version from before looks for it', async () => {
    const a = new Device(); a.type('{"id":"x","n":1}'); await a.signIn('asha')
    const seen = recall(a.store)!.seen.work!; expect(seen).toHaveLength(3); expect(fits('{"id":"y","n":1}', [seen[0], seen[1]])).toBe(true)
  })
})

describe('what else a review found', () => {
  const rows: Item = { name: 'rows', base: true, merge: mixer({ lists: { all: (x: { id: string }) => x.id } }) }
  it('keeps two entries of two devices that say the same', async () => {
    const a = new Device(null, [rows]), b = new Device(null, [rows]); a.store.setItem('rows', '{"all":[]}'); await a.signIn('asha'); await b.signIn('asha')
    a.store.setItem('rows', '{"all":[{"id":"a1","n":500}]}'); await a.sync.tick(true); b.store.setItem('rows', '{"all":[{"id":"b2","n":500}]}'); await b.sync.tick(true)
    await b.open(); await a.open(); expect((JSON.parse(a.store.getItem('rows')!) as { all: unknown[] }).all).toHaveLength(2)
  })
  it('takes a typed text letter by letter', () => {
    expect(print('1')).not.toBe(print('1.0')); expect(print('{"a": 1}')).not.toBe(print('{"a":1}')); expect(print('{"a":1,"b":2}')).toBe(print('{"b":2,"a":1}'))
  })
  it('leaves nothing that was put away to the next person', async () => {
    const a = new Device(); a.type('1'); await a.signIn('asha'); a['session'].setItem(BEFORE, 'x'); await a.sync.leave(false); expect(a['session'].getItem(BEFORE)).toBeNull()
    await a.signIn('asha'); a['session'].setItem(BEFORE, 'x'); await a.sync.leave(true); expect(a['session'].getItem(BEFORE)).toBeNull()
  })
})
