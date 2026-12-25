/** Lies at this site's own address, so the sign-in stays in a cookie that no script can read. Its code: project folder sparow-suite/account/server. */
const DESK = '/sparow-account/api.php'

export interface User { uid: string; email: string }
export interface Version { v: number; at: string; gone: boolean }
export interface State { user: User | null; items?: Record<string, Version> }
export interface Loaded { uid: string; items: Record<string, { v: number; at: string; value: string | null }> }

/** `why` is the server's word for it, or "offline" when there was no usable answer. */
export class Refused extends Error {
  constructor(public why: string) { super(why) }
}

export async function ask<T>(act: string, data: object = {}): Promise<T> {
  let answer: { error?: string }
  // Safari 15 has no AbortSignal.timeout.
  const late = new AbortController(), clock = setTimeout(() => late.abort(), 60_000)
  try {
    const res = await fetch(DESK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ ...data, act }), signal: late.signal })
    answer = await res.json() as { error?: string }
  } catch { throw new Refused('offline') } finally { clearTimeout(clock) }
  if (answer.error) throw new Refused(answer.error)
  return answer as T
}
