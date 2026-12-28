import type { Done } from '../account/history'
import { missed } from './on'

/** When this browser was last asked how it was. */
export const FELT = 'sparow-felt'
const REST = 30 * 86_400_000
const due = () => { try { return Date.now() - Number(localStorage.getItem(FELT) ?? 0) > REST } catch { return false } }
/** Somebody types, or another message is on the page. The question never comes between. */
const busy = () => document.hidden || document.querySelector('[data-working], [data-cookies="ask"], .driver-active, .tour-card, dialog[open], [aria-modal="true"], .spc-bar, .spa-bar:not([hidden])') !== null
  || document.activeElement?.matches('input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"]), textarea, select, [contenteditable]') === true

/** Two minutes of peace after the cookie notice, the guide or another note. Then the question waits for the next finished work. */
const lately = () => Date.now() - Number(document.documentElement.dataset.said ?? 0) < 120_000

let on = false
/** After finished work, such as a download, asks once in 30 days how it was. Test browsers are left alone, like the guide does it. */
export function watchFelt() {
  if (on || navigator.webdriver) return
  on = true
  let look: ReturnType<typeof setInterval> | undefined
  const ask = () => {
    if (!due() || lately()) return
    clearInterval(look)
    let left = 20
    look = setInterval(() => {
      if (left-- > 0 && busy()) return
      clearInterval(look)
      if (left >= 0) void import('./card').then((m) => { if (!busy() && due()) m.show() }, () => { /* nobody waits for it */ })
    }, 2500)
  }
  // Without a detail only a step is done, not the work.
  addEventListener('sparow:work-done', (e) => { if ((e as CustomEvent<Done | null>).detail) ask() })
  if (missed()) ask()
}
