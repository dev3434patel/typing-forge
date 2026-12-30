/** Whether the visitor has done anything on this page yet. An untouched page may open again by itself to show newer work. */
let yes = false
/** The account's things as they stood when the page opened, and as the page itself left them until the first touch. */
const was = new Map<string, string | null>(), left = new Map<string, string | null>()
const read = (name: string) => { try { return localStorage.getItem(name) } catch { return null } }
/** Its own short look into the account's memory, because this file comes with the first code of every page. */
const kept = () => { try { return Object.keys((JSON.parse(localStorage.getItem('sparow-account') ?? 'null') as { seen?: object } | null)?.seen ?? {}) } catch { return [] } }
if (typeof addEventListener !== 'undefined') {
  // An address can bring work along, and that is the visitor's own.
  if (!location.hash && !location.search) for (const name of kept()) was.set(name, read(name))
  for (const e of ['input', 'pointerdown', 'keydown', 'paste', 'drop']) addEventListener(e, () => { if (yes) return; yes = true; for (const name of was.keys()) left.set(name, read(name)) }, { capture: true, passive: true })
  // What another tab writes is somebody's work.
  addEventListener('storage', (e) => { if (e.key) was.delete(e.key) })
}
export const touched = () => yes
/** What the page did to a thing by itself, such as a new date. */
export const calm = (name: string) => { const then = was.get(name); return then === undefined ? undefined : { was: then, now: yes ? left.get(name) ?? null : read(name) } }
