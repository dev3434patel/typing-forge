import './touched'
import type { Done } from './history'

/** Work that is finished before the account's own files are here, such as a payment that the page opens with. */
let waiting: [done: Done, path: string][] | null = []
if (typeof addEventListener !== 'undefined') addEventListener('sparow:work-done', (e) => { const done = (e as CustomEvent<Done | null>).detail; if (done) waiting?.push([done, location.pathname + location.search]) })
/** From then on the account listens itself. */
export const early = () => { const all = waiting ?? []; waiting = null; return all }
