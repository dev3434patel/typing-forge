/** Called once in the browser. Loads what every page needs but nobody waits for, after the page itself. */
export function startCommon() {
  const run = () => setTimeout(() => void import('./back').catch(() => { /* then Back leaves the page, as before */ }), 300)
  if (document.readyState === 'complete') run(); else addEventListener('load', run, { once: true })
}
