import { lazy as wait } from 'react'

type Asked = [load: () => Promise<unknown>, done: (part: unknown) => void]
/** With internet a lost file is asked for twice more, after a moment and without a word: a broken connection is soon a new one. */
const again = async <T,>(load: () => Promise<T>): Promise<T> => {
  for (const ms of [700, 2500]) if (navigator.onLine) {
    await new Promise((go) => setTimeout(go, ms))
    try { return await load() } catch { /* the next try, or offline.ts */ }
  }
  throw 0
}
/** Fetches a part of the site. When it cannot, it does not fail but waits, so the page stays as it is; `offline.ts` says so and fetches it again. */
export const part = <T,>(load: () => Promise<T>): Promise<T> => load().catch(() => again(load)).catch(() => new Promise<T>((done) => {
  ;((window as { sparowAsked?: Asked[] }).sparowAsked ??= []).push([load, done as Asked[1]])
  dispatchEvent(new Event('sparow:asked'))
}))
/** `lazy` of React turns the whole page white when its file cannot be fetched. This one waits. */
export const lazy: typeof wait = (load) => wait(() => part(load))
