import { describe, expect, it } from 'vitest'
import { alike, mix, mixer, squeeze, words } from './merge'

const rules = { lists: { saved: (s: { n: string }) => s.n, 'teams.*.people': (p: { name: string }) => p.name }, whole: ['sheet'], either: ['look'], sets: ['tags'] }
const was = { saved: [{ n: '1', paid: false, to: 'A' }, { n: '2', paid: false }], sheet: { a: 1, b: 1 }, tags: ['x', 'y'], look: 'blue', me: { name: 'Asha', phone: '1' } }
type W = typeof was
const at = (x: Partial<W>): W => ({ ...structuredClone(was), ...x })

describe('the work of two devices', () => {
  it('keeps what each of them did', () => {
    const a = at({ saved: [{ n: '3', paid: false }, { n: '1', paid: true, to: 'A' }, { n: '2', paid: false }], me: { name: 'Asha', phone: '2' } })
    const b = at({ saved: [{ n: '1', paid: false, to: 'B' }, { n: '4', paid: false }], me: { name: 'Asha K', phone: '1' }, tags: ['y', 'z'] })
    expect(mix(a, b, was, rules)).toEqual({ ...was, saved: [{ n: '3', paid: false }, { n: '1', paid: true, to: 'B' }, { n: '4', paid: false }], me: { name: 'Asha K', phone: '2' }, tags: ['y', 'z'] })
  })
  it('asks when both changed the same thing, and then settles only that', () => {
    const a = at({ me: { name: 'X', phone: '1' }, tags: ['x', 'y', 'a'] }), b = at({ me: { name: 'Y', phone: '9' }, tags: ['x', 'y', 'b'] })
    expect(mix(a, b, was, rules)).toBeNull()
    expect(mix(a, b, was, rules, 'here')).toMatchObject({ me: { name: 'X', phone: '9' }, tags: ['x', 'y', 'b', 'a'] })
    expect(mix(a, b, was, rules, 'account')).toMatchObject({ me: { name: 'Y', phone: '9' } })
  })
  it('never mixes two versions of a whole, and asks for no colour', () => {
    expect(mix(at({ sheet: { a: 2, b: 1 } }), at({ sheet: { a: 1, b: 2 } }), was, rules)).toBeNull()
    expect(mix(at({ look: 'red' }), at({ look: 'green' }), was, rules)?.look).toBe('red')
  })
  it('lets an edit win over a removal', () => {
    expect(mix(at({ saved: [] }), at({ saved: [{ n: '1', paid: true, to: 'A' }, { n: '2', paid: false }] }), was, rules)?.saved).toEqual([{ n: '1', paid: true, to: 'A' }])
  })
  it('finds lists inside of things by a star', () => {
    const t = (...names: string[]) => ({ teams: { q: { people: names.map((name) => ({ name })) } } })
    expect(mix(t('a', 'b'), t('a', 'c'), t('a'), rules)).toEqual(t('a', 'c', 'b'))
  })
  it('begins with the empty work of the tool when both had nothing in common', () => {
    const put = mixer(rules, { saved: [], me: { name: '', phone: '' } })
    expect(JSON.parse(put('{"saved":[{"n":"1"}],"me":{"name":"Asha","phone":""}}', '{"me":{"phone":"5","name":""},"saved":[{"n":"2"}]}', null)!)).toEqual({ saved: [{ n: '2' }, { n: '1' }], me: { name: 'Asha', phone: '5' } })
  })
  it('compares pictures with the fingerprint in the kept copy', () => {
    const pic = `data:image/png;base64,${'a'.repeat(5000)}`, raw = JSON.stringify({ photo: pic, name: 'A', id: 'x' }), base = squeeze(raw)
    expect(base.length).toBeLessThan(200)
    expect(alike(JSON.parse(raw), JSON.parse(base))).toBe(true)
    expect(JSON.parse(mixer({})(JSON.stringify({ photo: pic, name: 'B' }), JSON.stringify({ photo: `${pic}b`, name: 'A' }), base)!)).toEqual({ photo: `${pic}b`, name: 'B' })
  })
  it('adds words up, and with a common copy takes removals over', () => {
    expect(words('["a"]', '["b"]', null)).toBe('["b","a"]')
    expect(words('["a"]', '["a","b","c"]', '["a","b"]')).toBe('["a","c"]')
  })
})
