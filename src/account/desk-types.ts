import type { Done, Note } from './history'
import type { Lang, Text } from './types'

export interface State { text: Text; /** good, careful or bad. Without it, plain. */ tone?: 'good' | 'care' | 'bad' }
export interface Row {
  name: string
  /** When it was made or changed last: milliseconds, or a day as "2026-12-26". */
  at?: number | string
  about?: string
  state?: State
  /** The last day on which it works, or "never". */
  ends?: string
  href?: string
  /** For `again`. */
  data?: unknown
  /** The line of the history that it comes from, for tools that read their work from there. */
  i?: string
}
export interface Shelf {
  title: Text
  rows: Row[]
  /** What stands there without rows. */
  empty: Text
  /** Where to work on them. */
  href?: string
  open?: Text
}
export interface Look { numbers: { label: Text; value: string }[]; shelves: Shelf[]; /** One more line, for example that the work is locked. */ note?: Text; /** A page with a report by day, week, month and year. */ report?: string }

/** What the dashboard knows about one product. In src/account-desk.ts of each repo, and loaded only when it is needed. */
export interface Desk {
  kinds: Record<string, Text>
  /** What the history keeps of a finished piece of work, or null for what is not worth it, such as a safety copy. */
  note: (done: Done, path: string) => Note | null
  look: (lang: Lang) => Look | Promise<Look>
  /**
   * For tools that read their work from localStorage: what has to stand there, by name, before the page opens, and `null` for
   * what has to go. `null` in place of all when the page opens the work by itself, and false when that work is no longer kept.
   */
  again?: (data: unknown) => Record<string, string | null> | null | false
}
