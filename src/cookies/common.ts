import type { Kept } from './types'

/** Two things that nearly all of the sites keep. */
export const theme = (name = 'sparow-theme', cookie = false): Kept => ({ name, cookie, what: { en: 'Light or dark theme, once you choose one.', hi: 'हल्का या गहरा रंग, जब आप चुनें।', gu: 'હળવો કે ઘેરો રંગ, જ્યારે તમે પસંદ કરો.' }, ...(cookie ? { until: { en: 'One year', hi: 'एक साल', gu: 'એક વર્ષ' } } : {}) })
export const tour: Kept = { name: 'sparow-tour', what: { en: 'That you have seen the short guide.', hi: 'कि आपने छोटी गाइड देख ली है।', gu: 'કે તમે ટૂંકી ગાઇડ જોઈ લીધી છે.' } }
