export type Lang = 'en' | 'hi'
/** `contact` is a letter with an address to answer. `ideas` is the box for problems and suggestions, where the address may be left out. */
export type Kind = 'contact' | 'ideas'

/** The mailbox that every Sparow site writes to. */
export const MAIL = 'info@sparowtech.com'

/** The few words that the page itself shows. Those of the form come with the form, in words.ts. */
export const heads: Record<Lang, { title: string; lead: string; mail: string }> = {
  en: {
    title: 'Problems and ideas',
    lead: 'Something does not work, or could work better? Tell us here and add a picture if it helps. A person reads every message.',
    mail: 'You can also write to',
  },
  hi: {
    title: 'समस्या और सुझाव',
    lead: 'कुछ ठीक से नहीं चल रहा, या कुछ बेहतर हो सकता है? यहाँ लिखें, और ज़रूरत हो तो तस्वीर भी जोड़ें। हर संदेश कोई व्यक्ति पढ़ता है।',
    mail: 'आप यहाँ भी लिख सकते हैं:',
  },
}
