// Google's own message. Only the late parts need this, so it is not in the first load.
interface Consent { gdprApplies?: boolean }
interface Funding { callbackQueue?: object[]; showRevocationMessage?: () => void }
type Win = { googlefc?: Funding; __tcfapi?: (command: 'addEventListener', version: number, listener: (data: Consent | null, ok: boolean) => void) => void }
const win = () => window as unknown as Win

/** Calls back when Google's own message is the one that decides here: in Europe, the UK and Switzerland. */
export function whenGoogleAsks(run: () => void) {
  const fc = (win().googlefc ??= {})
  ;(fc.callbackQueue ??= []).push({ CONSENT_API_READY: () => win().__tcfapi?.('addEventListener', 0, (data, ok) => { if (ok && data?.gdprApplies === true) run() }) })
}
export const askAgain = () => win().googlefc?.showRevocationMessage?.()
/** Google's message is on the page. */
const itsBox = () => document.querySelector('.fc-consent-root, .fc-message-root') !== null
/** Calls back as soon as Google asks here itself, by its box or by its answer. A traveller's clock can say something else. */
export function giveWay(run: () => void) {
  if (itsBox()) { run(); return () => {} }
  whenGoogleAsks(run)
  const watch = new MutationObserver(() => { if (itsBox()) run() })
  watch.observe(document.body, { childList: true })
  return () => watch.disconnect()
}
