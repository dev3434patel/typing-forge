import { beforeEach, describe, expect, it } from 'vitest'
import { Refused, type User } from './api'
import { add, HISTORY, parse, together, type History } from './history'
import { bare, lean, refill } from './desk-help'
import { MEMORY } from './memory'
import { Sync, type World } from './sync'

class Memo { data = new Map<string, string>(); names = () => [...this.data.keys()]; getItem = (k: string) => this.data.get(k) ?? null; setItem = (k: string, v: string) => { this.data.set(k, v) }; removeItem = (k: string) => { this.data.delete(k) } }
const T = 1_800_000_000_000
const names = (raw: string | null) => parse(raw).list.map((e) => e.name)
const put = (store: Memo, name: string, at = T) => add({ kind: 'file', name }, 'download', at, store)
const h = (part: Partial<History>) => JSON.stringify({ v: 1, off: false, set: 0, cleared: 0, gone: [], list: [], ...part })

describe('the list', () => {
  it('has the newest first and keeps the same thing as one line', () => {
    const s = new Memo()
    put(s, 'a'); put(s, 'b', T + 1000); put(s, 'a', T + 2000); put(s, 'a', T + 3_600_000)
    expect(names(s.getItem(HISTORY))).toEqual(['a', 'a', 'b'])
    expect(parse(s.getItem(HISTORY)).list[1]?.times).toBe(2)
  })
  it('keeps both when the work changed under the same name', () => {
    const s = new Memo()
    for (const [n, text] of ['one', 'two', 'two'].entries()) add({ kind: 'file', name: 'a', data: { text } }, 'copy', T + n, s)
    expect(parse(s.getItem(HISTORY)).list.map((e) => e.data)).toEqual([{ text: 'two' }, { text: 'one' }])
  })
  it('keeps two things of the same name apart by where they open', () => {
    const s = new Memo()
    for (const open of ['/my/1', '/my/2']) add({ kind: 'file', name: 'a', open }, 'download', T, s)
    expect(parse(s.getItem(HISTORY)).list).toHaveLength(2)
  })
  it('remembers what was removed for longer than the list is', () => {
    const gone = Array.from({ length: 900 }, (_, i) => `g${i}`)
    expect(parse(together(h({ gone }), h({}))).gone).toHaveLength(900)
  })
  it('writes nothing where the visitor wants no history', () => {
    const s = new Memo(); s.setItem(HISTORY, h({ off: true, set: T }))
    put(s, 'a')
    expect(names(s.getItem(HISTORY))).toEqual([])
  })
  it('survives a damaged text and never grows without end', () => {
    expect(parse('{"list":[{"i":1},null,"x"]}').list).toEqual([])
    expect(parse('nonsense').list).toEqual([])
    const s = new Memo()
    for (let i = 0; i < 420; i++) put(s, `n${i}`, T + i * 1000)
    expect(parse(s.getItem(HISTORY)).list).toHaveLength(400)
  })
  it('puts two devices together without what one of them removed', () => {
    const a = new Memo(), b = new Memo()
    put(a, 'a'); put(b, 'b', T + 1)
    const gone = parse(a.getItem(HISTORY)).list[0]!.i
    const both = together(a.getItem(HISTORY)!, b.getItem(HISTORY)!)
    expect(names(both)).toEqual(['b', 'a'])
    expect(together(b.getItem(HISTORY)!, a.getItem(HISTORY)!)).toBe(both)
    expect(names(together(h({ gone: [gone] }), both))).toEqual(['b'])
    expect(names(together(h({ cleared: T + 5 }), both))).toEqual([])
    expect(parse(together(h({ off: true, set: T }), h({ set: T - 1 }))).off).toBe(true)
  })
})

describe('the list and the account', () => {
  let desk: Record<string, Record<string, { v: number; at: string; value: string | null }>>, time: number, jam = false, slow: Promise<void> | null = null
  beforeEach(() => { desk = {}; time = T; jam = false; slow = null })
  class Device {
    store = new Memo(); session = new Memo(); user: User | null = null; opened = 0
    sync = new Sync({ name: 'Test', items: [], keeps: { en: '', hi: '' }, desk: () => Promise.reject(new Error('no desk')) }, {
      store: this.store, names: () => this.store.names(), session: this.session, now: () => time, touched: () => true, reload: () => { this.opened++ },
      ask: async <A,>(act: string, d: object = {}): Promise<A> => {
        const { name = '', names: all = [], base, value = null, uid } = d as { name?: string; names?: string[]; base?: number; value?: string | null; uid?: string }
        if (act === 'signout') { this.user = null; return {} as A }
        const mine = this.user && (desk[this.user.uid] ??= {})
        if (act === 'state') return { user: this.user, items: Object.fromEntries(Object.entries(mine ?? {}).map(([k, i]) => [k, { v: i.v, at: i.at, gone: i.value === null }])) } as A
        if (!mine || act === 'save' && uid !== this.user?.uid) throw new Refused('signin')
        if (act === 'save' && jam) throw new Refused('offline')
        if (act === 'load') { const who = this.user?.uid, got = structuredClone(all.filter((n) => mine[n]).map((n) => [n, mine[n]] as const)); await slow; return { uid: who, items: Object.fromEntries(got) } as A }
        if ((mine[name]?.v ?? 0) !== base) throw new Refused('newer')
        mine[name] = { v: base! + 1, at: '', value }
        return { v: base! + 1 } as A
      },
    } satisfies World)
    async signIn(uid: string) { this.user = { uid, email: `${uid}@example.in` }; await this.sync.start({ user: this.user, items: Object.fromEntries(Object.entries(desk[uid] ?? {}).map(([k, i]) => [k, { v: i.v, at: '', gone: false }])) }) }
    async wait() { time += 10_000; await this.sync.tick(); time += 10_000; await this.sync.tick() }
    get list() { return names(this.store.getItem(HISTORY)) }
  }
  const far = (uid: string) => names(desk[uid]?.[HISTORY]?.value ?? null)

  it('reaches the other device without opening its page again', async () => {
    const one = new Device(), two = new Device()
    await one.signIn('dev'); await two.signIn('dev')
    put(one.store, 'a'); await one.wait()
    put(two.store, 'b', T + 1); await two.wait(); await two.wait()
    expect(far('dev')).toEqual(['b', 'a'])
    expect(two.list).toEqual(['b', 'a'])
    expect([one.opened, two.opened]).toEqual([0, 0])
    expect(two.sync.status).toBe('saved')
  })
  it('is saved and leaves the device when the person signs out, and comes back', async () => {
    const one = new Device()
    await one.signIn('dev'); put(one.store, 'a')
    expect(await one.sync.leave(false)).toBe(true)
    expect(far('dev')).toEqual(['a'])
    expect(one.list).toEqual([])
    await one.signIn('dev')
    expect(one.list).toEqual(['a'])
    expect(one.opened).toBe(0)
  })
  it('stays on the device, with the sign-in, while the account cannot take it', async () => {
    const one = new Device()
    await one.signIn('dev'); put(one.store, 'a')
    jam = true
    expect(await one.sync.leave(false)).toBe(false)
    expect(one.list).toEqual(['a'])
    jam = false
    expect(await one.sync.leave(false)).toBe(true)
    expect(far('dev')).toEqual(['a'])
  })
  it('is put together with that of another device before it leaves this one', async () => {
    const one = new Device(), two = new Device()
    await one.signIn('dev'); await two.signIn('dev')
    put(one.store, 'a'); await one.wait()
    put(two.store, 'b', T + 1)
    expect(await two.sync.leave(false)).toBe(true)
    expect(far('dev')).toEqual(['b', 'a'])
    expect(two.list).toEqual([])
  })
  it('never goes into the account of somebody else', async () => {
    const one = new Device()
    await one.signIn('dev'); put(one.store, 'a'); await one.wait()
    // The sign-in ended by itself, and somebody else signs in here.
    one.store.setItem(MEMORY, JSON.stringify({ ...JSON.parse(one.store.getItem(MEMORY)!), on: false }))
    await one.signIn('mira'); await one.wait()
    expect(one.list).toEqual([])
    expect(far('mira')).toEqual([])
    expect(one.sync.status).toBe('saved')
  })
  it('is all in the account before the device is cleared', async () => {
    const one = new Device(), two = new Device()
    await one.signIn('dev'); await two.signIn('dev')
    put(two.store, 'b', T + 1); await two.wait()
    put(one.store, 'a')
    expect(await one.sync.leave(true)).toBe(true)
    expect(far('dev')).toEqual(['b', 'a'])
  })
  it('leaves the device too when the sign-in was ended on another one', async () => {
    const one = new Device()
    await one.signIn('dev'); put(one.store, 'a'); await one.wait()
    one.user = null
    put(one.store, 'b', T + 1); await one.wait()
    expect(one.sync.status).toBe('signin')
    expect(one.list).toEqual([])
    await one.signIn('dev')
    expect(one.list).toEqual(['a'])
  })
  it('does not come back when it was still loading while the person signed out', async () => {
    const one = new Device(), two = new Device()
    await one.signIn('dev'); put(one.store, 'a'); await one.wait()
    let go = () => {}
    slow = new Promise((done) => { go = done })
    const start = two.signIn('dev')
    await new Promise((done) => setTimeout(done, 5))
    expect(await two.sync.leave(false)).toBe(true)
    go(); await start
    expect(two.list).toEqual([])
    expect(JSON.parse(two.store.getItem(MEMORY) ?? '{"on":false}').on).toBe(false)
  })
  it('does not hold up the rest where the browser has no room for it', async () => {
    const one = new Device(), two = new Device(), write = two.store.setItem
    await one.signIn('dev'); put(one.store, 'a'); await one.wait()
    two.store.setItem = (k, v) => { if (k === HISTORY) throw new Error('no room'); write(k, v) }
    await two.signIn('dev'); await two.wait()
    expect(two.sync.status).toBe('saved')
    expect(await two.sync.leave(true)).toBe(true)
    expect(far('dev')).toEqual(['a'])
  })
})

describe('work that is put away', () => {
  it('has one line only when the history cannot open it already', () => {
    const s = new Memo(), note = { kind: 'file', name: 'a', data: { n: 1 } }
    add(note, 'download', T, s); add(note, 'make', T + 9e6, s, true); expect(parse(s.getItem(HISTORY)).list).toHaveLength(1)
    add({ ...note, data: { n: 2 } }, 'make', T + 9e6, s, true); expect(parse(s.getItem(HISTORY)).list.map((e) => e.aside)).toEqual([true, undefined])
  })
  it('keeps a line for each way in which it was finished', () => {
    const s = new Memo(), note = { kind: 'file', name: 'a' }
    add(note, 'download', T, s); add(note, 'print', T + 5, s); add(note, 'download', T + 9, s)
    expect(parse(s.getItem(HISTORY)).list.map((e) => [e.how, e.times])).toEqual([['download', 2], ['print', undefined]])
  })
})

describe('pictures that the history leaves out', () => {
  const pic = (x: string) => `data:image/png;base64,${x.repeat(50_000)}`
  it('come back from the page, but never those of somebody else', () => {
    const kept = lean({ name: 'Asha', photo: pic('a'), more: { logo: pic('l') } })
    expect(JSON.stringify(kept).length).toBeLessThan(300)
    expect(refill(kept, { name: 'x', photo: pic('a'), more: { logo: pic('l') } })).toEqual({ name: 'Asha', photo: pic('a'), more: { logo: pic('l') } })
    const other = refill(kept, { name: 'Ravi', photo: pic('r') }); expect(other).toEqual({ name: 'Asha', photo: '', more: { logo: '' } }); expect(bare(kept, other)).toBe(true)
    expect(refill({ name: 'old', photo: '' }, { photo: pic('r') })).toEqual({ name: 'old', photo: '' })
  })
})
