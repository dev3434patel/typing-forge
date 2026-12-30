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
 * ids do not count: some tools write their work back in another order or make new ids whenever a page opens, and that is
 * no work of the visitor.
 */
export function print(text: string | null): string {
  if (text === null) return ''
  try { return `~${hash(canon(JSON.parse(text)))}` } catch { return `~${hash(text)}` }
}
/** Whether a text is the one that a fingerprint was made of. Devices that were here before keep fingerprints of the raw text. */
export const fits = (text: string | null, kept: string) => (kept.startsWith('~') || text === null ? print(text) === kept : hash(text.replace(/"id":"[^"]*"/g, '"id"')) === kept)
