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
/** A guess before Google's answer is there, so that two messages never stand on one page. */
export const likelyEurope = () => { try { return /^(Europe|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)|Arctic\/Longyearbyen|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|Indian\/(Reunion|Mayotte)|America\/(Cayenne|Guadeloupe|Martinique))/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) } catch { return false } }
