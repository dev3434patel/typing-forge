/** What the visitor chose about ads. Nothing is written before somebody chooses. */
export const COOKIES = 'sparow-cookies'
/** all: Google may choose ads by earlier visits. plain: ads by the page only. */
export type AdChoice = 'all' | 'plain'

export function chosen(): AdChoice | null {
  try {
    const ads = (JSON.parse(localStorage.getItem(COOKIES) ?? 'null') as { ads?: string } | null)?.ads
    return ads === 'all' || ads === 'plain' ? ads : null
  } catch { return null }
}
/** While the notice is on its way or on the screen, the guide of a first visit waits (tour/index.ts). */
export const asking = (on: boolean) => { if (on) document.documentElement.dataset.cookies = 'ask'; else delete document.documentElement.dataset.cookies }
export function choose(ads: AdChoice) {
  asking(false)
  // The question after finished work leaves some peace after this (felt/watch.ts).
  document.documentElement.dataset.said = String(Date.now())
  try { localStorage.setItem(COOKIES, JSON.stringify({ ads, at: new Date().toISOString() })) } catch { /* it holds until the page is closed */ }
  plainAds(ads === 'plain')
}
/** A browser can say "do not sell or share" for its owner: globalprivacycontrol.org. */
const asksForLess = () => (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true
export const personal = () => (chosen() ?? (asksForLess() ? 'plain' : 'all')) === 'all'

type Queue = unknown[] & { requestNonPersonalizedAds?: number }
/** support.google.com/adsense/answer/7670312. In Europe Google's own message decides, and this can only ask for less. */
function plainAds(plain: boolean) { const w = window as { adsbygoogle?: unknown }; ((w.adsbygoogle ??= []) as Queue).requestNonPersonalizedAds = plain ? 1 : 0 }
/** Called before the first ad is asked for. */
export const prepareAds = () => { if (!personal()) plainAds(true) }
