import type { Desk } from './desk-types'

/** Which copy stays: that of this device, or that of the account. */
export type Side = 'here' | 'account'
export type Lang = 'en' | 'hi' | 'gu'
/** Gujarati is spoken by SparowHR only. Where it is missing, English stands in. */
export type Text = { en: string; hi: string; gu?: string }

/** One thing that a product keeps on the device and that goes into the account: normally one name in localStorage. */
export interface Item {
  name: string
  /** Habits such as favourite designs. Where two devices differ, the account's copy is taken without a question. */
  minor?: boolean
  /** Changes without opening the page again, and leaves the device when somebody signs out: the history. */
  quiet?: boolean
  /** Whether this is the visitor's own work. A sample that every visitor starts with is not, and is never saved over real work. */
  mine?: (raw: string) => boolean | Promise<boolean>
  /**
   * Puts both copies together, or says null where the visitor has to choose. Lists that only grow need no more than the two.
   * With `base` the text that both began with is kept as well, so that an edit can be told from old work, and a removal from
   * something new. It is null when there is none. Large pictures in it are only fingerprints: see `mix` in merge.ts.
   * After the visitor chose, `side` says whose version counts where both changed the same thing. Everything else of both stays.
   */
  merge?: (here: string, there: string, base: string | null, side?: Side) => string | null
  base?: boolean
  /** `merge` never mixes two versions, such as two wedding cards: the one that is not chosen goes into the history. */
  one?: boolean
  /** What it is, for the question which copy stays: "Your bills". */
  what?: Text
  /** Names on this device that belong to this version of the work alone, such as its photo. They go when another version takes its place. */
  drops?: (here: string | null, next: string | null) => string[]
  /** The text as this tool's own "Restore backup" reads it. Without it, as it lies in the browser. */
  file?: (raw: string) => string
  /**
   * The text is a key to work that lies on the product's own server. Without a key this device only does not know the work,
   * and where device and account have two, the work behind both becomes one: `write` is then called with `join`.
   */
  key?: boolean
  /** For what lies elsewhere than in localStorage. Read when a page opens or is put away, and about once a minute. */
  read?: () => Promise<string | null>
  write?: (raw: string | null, join?: boolean) => Promise<void>
}

/** What a product tells the account window. Each repo has its own, in src/account-items.ts. */
export interface Product {
  /** The name on the logo, such as SparowInvoice. */
  name: string
  items: Item[]
  /** Fits the names of further things in localStorage, such as one draft for each card. All of them are the visitor's own work. */
  many?: RegExp
  /** What the names that fit `many` have in common, such as `what`. */
  manyAs?: Omit<Item, 'name'>
  /** Fits further names, in localStorage and sessionStorage, that the account does not keep but that belong to the person: they go when somebody signs out and removes the work. */
  local?: RegExp
  /** What is kept, in the middle of a sentence: "your bills and customers". Empty when the product keeps nothing. */
  keeps: Text
  /** One more line before somebody signs in, where other people's data is saved. */
  note?: Text
  /** What the dashboard shows of this product. */
  desk: () => Promise<{ desk: Desk }>
  /** Where this product tells what is stored in other languages, or if it is not at /privacy. */
  privacy?: Partial<Record<Lang, string>>
}

/** For lists of names such as favourites: whether anything is in them. */
export const some = (raw: string) => /\[\s*[^\s\]]/.test(raw)
