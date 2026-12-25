export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** What this device remembers of the account: who, and for each thing the version it last had in common with the account. */
export interface Memory { uid: string; email: string; on: boolean; at: string; /** Somebody else's work lies on this device, and nobody has said yet what to do with it. */ strange?: boolean; /** When this device last took work over. */ pulled?: number; seen: Record<string, [version: number, print: string]> }
export const MEMORY = 'sparow-account'
/** In front of a name: the whole text last in common with the account, after its version and a space. */
export const BASE = 'sparow-account-base:'

const watchers = new Set<() => void>()
/** For the button in the header. The account window calls `tell` when somebody signs in or out here. */
export const watchMemory = (run: () => void) => { watchers.add(run); addEventListener('storage', run); return () => { watchers.delete(run); removeEventListener('storage', run) } }
export const tell = () => watchers.forEach((run) => run())
/** Whose account this page belongs to, or empty. */
export const signedInAs = () => { const m = recall(); return m?.on ? m.email : '' }

export function recall(from?: Store): Memory | null {
  try {
    const store = from ?? localStorage
    const m = JSON.parse(store.getItem(MEMORY) ?? 'null') as Memory | null
    return m && typeof m.uid === 'string' && m.seen && typeof m.seen === 'object' ? m : null
  } catch { return null }
}
