import { lazy as wait } from 'react'

type Asked = [load: () => Promise<unknown>, done: (part: unknown) => void]
/** Fetches a part of the site. Without internet it does not fail but waits, so the page stays as it is; `offline.ts` says so and fetches it again. */
export const part = <T,>(load: () => Promise<T>): Promise<T> => load().catch(() => new Promise<T>((done) => {
  ;((window as { sparowAsked?: Asked[] }).sparowAsked ??= []).push([load, done as Asked[1]])
  dispatchEvent(new Event('sparow:asked'))
}))
/** `lazy` of React turns the whole page white when its file cannot be fetched. This one waits. */
export const lazy: typeof wait = (load) => wait(() => part(load))
