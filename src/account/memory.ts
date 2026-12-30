import type { Seen } from './print'

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** What this device remembers of the account: who, and for each thing the version it last had in common with the account. */
export interface Memory { uid: string; email: string; on: boolean; at: string; /** Somebody else's work lies on this device, and nobody has said yet what to do with it. */ strange?: boolean; /** When this device last took work over. */ pulled?: number; /** Things that could not be read when somebody else signed in, so nobody knows yet whose they are. */ unsure?: string[]; seen: Record<string, Seen> }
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

/** The wait for the code from the mail. Phones close a page while somebody looks into the mail app, so it is kept for a while in this tab. Never with the password. */
export interface Step { purpose: 'join' | 'reset'; email: string; keep: boolean; news: boolean; at: number; /** The window was open when the page closed. */ open: boolean }
export const STEP = 'sparow-account-step'
export function waiting(now = Date.now()): Step | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(STEP) ?? 'null') as Step | null
    return s && typeof s.email === 'string' && s.email && now - s.at < 15 * 60_000 && !recall()?.on ? s : null
  } catch { return null }
}
export const keepStep = (s: Step | null) => { try { if (s) sessionStorage.setItem(STEP, JSON.stringify(s)); else sessionStorage.removeItem(STEP) } catch { /* only this tab forgets it */ } }

/** What was open before the dashboard opened something else in its place, for this tab. */
export const BEFORE = 'sparow-before'
/** `bare`: a large picture of the opened work was not kept and is not on this device either. */
export interface Before { /** Whose work it is. */ uid: string; bare?: boolean; from: string; all: Record<string, string | null> }
