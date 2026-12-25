export type Lang = 'en' | 'hi' | 'gu'
/** Gujarati is spoken by SparowHR only. Where it is missing, English stands in. */
export type Text = { en: string; hi: string; gu?: string }

/** One thing that a product keeps on the device and that goes into the account: normally one name in localStorage. */
export interface Item {
  name: string
  /** Habits such as favourite designs. Where two devices differ, the account's copy is taken without a question. */
  minor?: boolean
  /** Whether this is the visitor's own work. A sample that every visitor starts with is not, and is never saved over real work. */
  mine?: (raw: string) => boolean | Promise<boolean>
  /** Puts both copies together, for lists that only grow. */
  merge?: (here: string, there: string) => string
  /**
   * The text is a key to work that lies on the product's own server. Without a key this device only does not know the work,
   * and where device and account have two, the work behind both becomes one: `write` is then called with `join`.
   */
  key?: boolean
  /** For what lies elsewhere than in localStorage. Read only when a page opens and after signing in. */
  read?: () => Promise<string | null>
  write?: (raw: string | null, join?: boolean) => Promise<void>
}

/** What a product tells the account window. Each repo has its own, in src/account-items.ts. */
export interface Product {
  /** The name on the logo, such as SparowInvoice. */
  name: string
  items: Item[]
  /** What is kept, in the middle of a sentence: "your bills and customers". Empty when the product keeps nothing. */
  keeps: Text
  /** One more line before somebody signs in, where other people's data is saved. */
  note?: Text
  /** Where this product tells what is stored in other languages, or if it is not at /privacy. */
  privacy?: Partial<Record<Lang, string>>
}

/** For lists of names such as favourites: whether anything is in them. */
export const some = (raw: string) => /\[\s*[^\s\]]/.test(raw)
