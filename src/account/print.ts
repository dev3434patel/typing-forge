import { canon } from './merge'

const hash = (raw: string) => {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < raw.length; i++) { const c = raw.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}.${raw.length}`
}
/**
 * A short fingerprint of a text (cyrb53), to see that it changed without keeping it twice. The order of the fields and
 * made-up ids do not count: some tools write their work back in another order or make new ids whenever a page opens, and
 * that is no work of the visitor.
 */
export function print(text: string | null): string {
  if (text === null) return ''
  // Only what a program wrote. What a person typed counts letter by letter, also when it looks like data.
  try { const x: unknown = JSON.parse(text); if (x && typeof x === 'object' && JSON.stringify(x) === text) return `~${hash(canon(x))}` } catch { /* a plain text */ }
  return `~${hash(text)}`
}
/** The fingerprint of the versions before December 2026, of the raw text. They still run in open tabs and on other days of a way back. */
const old = (text: string | null) => (text === null ? '' : hash(text.replace(/"id":"[^"]*"/g, '"id"')))

/** What is remembered of a thing: its version, the old fingerprint in the place where older versions look for it, and the new one. */
export type Seen = [version: number, old: string, print?: string]
export const seenAs = (version: number, text: string | null): Seen => [version, old(text), print(text)]
export const fits = (text: string | null, seen: Seen) => (seen[2] === undefined ? old(text) === seen[1] : print(text) === seen[2])
