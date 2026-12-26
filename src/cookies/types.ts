import type { Text } from '../account/types'

export interface Kept { /** The name in the browser. */ name: string; what: Text; /** Until when it stays. Without it: until the visitor removes it. */ until?: Text; cookie?: boolean }
/** What one site keeps in the browser. In src/cookie-items.ts of each repo. */
export interface CookieSite {
  name: string
  /** Whether this build shows ads from Google. */
  ads: boolean
  /** Whether people can sign in here. */
  account: boolean
  /** Needed for what the visitor asked for: their work, their language. */
  work: Kept[]
  /** Habits and looks. The panel can forget them, and `forget` fits all their names. */
  looks: Kept[]
  forget: RegExp
}
