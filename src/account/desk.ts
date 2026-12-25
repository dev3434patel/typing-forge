import { browser, Sync, watch } from './sync'
import type { Product } from './types'

let one: Sync | undefined

/** The one that keeps this page and the account the same. It lives as long as the page, whatever the header does. */
export function theSync(product: Product): Sync {
  if (one) return one
  const sync = one = new Sync(product, browser())
  watch(sync)
  setInterval(() => { if (!document.hidden) void sync.tick() }, 4000)
  document.addEventListener('visibilitychange', () => { void (document.hidden ? sync.tick(true) : sync.back()) })
  return sync
}
