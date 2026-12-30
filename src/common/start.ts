/** Called once in the browser. Loads what every page needs but nobody waits for, after the page itself. */
export function startCommon() {
  const run = (): unknown => setTimeout(() => void import('./back').catch(() => addEventListener('online', run, { once: true })), 300)
  if (document.readyState === 'complete') run(); else addEventListener('load', run, { once: true })
}
