export type Lang = 'en' | 'hi' | 'gu'
/** A title and one or two short sentences. */
export type Text = readonly [title: string, text: string]
/** One stop of the guide. `on` names the place; of several the first one that the screen shows. A place that is not there is left out. */
export type Step = { on: string | string[]; side?: 'top' | 'right' | 'bottom' | 'left'; align?: 'start' | 'center' | 'end'; en: Text } & Partial<Record<Lang, Text>>
export type Hello = { en: Text } & Partial<Record<Lang, Text>>

const en = { go: 'Show me around', no: 'Not now', next: 'Next', back: 'Back', done: 'Start', close: 'Close the guide', count: '{{current}} of {{total}}', again: 'You can open this guide again at the foot of the page.' }
const hi: typeof en = { go: 'परिचय देखें', no: 'अभी नहीं', next: 'आगे', back: 'पीछे', done: 'शुरू करें', close: 'परिचय बंद करें', count: '{{total}} में से {{current}}', again: 'यह परिचय पेज के सबसे नीचे से फिर खोल सकते हैं।' }
const gu: typeof en = { go: 'પરિચય જુઓ', no: 'હમણાં નહીં', next: 'આગળ', back: 'પાછળ', done: 'શરૂ કરો', close: 'પરિચય બંધ કરો', count: '{{total}} માંથી {{current}}', again: 'આ પરિચય પેજની સૌથી નીચેથી ફરી ખોલી શકો છો.' }
export const words: Record<Lang, typeof en> = { en, hi, gu }
