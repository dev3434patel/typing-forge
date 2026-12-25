import type { Period } from './periods'

const en = {
  title: 'My report', period: 'Period', periods: { day: 'Day', week: 'Week', month: 'Month', year: 'Year' } as Record<Period, string>,
  prev: { day: 'Day before', week: 'Week before', month: 'Month before', year: 'Year before' } as Record<Period, string>,
  next: { day: 'Next day', week: 'Next week', month: 'Next month', year: 'Next year' } as Record<Period, string>,
  now: 'Today', edit: 'Change dashboard', done: 'Done', csv: 'Download CSV', print: 'Print',
  against: { day: 'the day before', week: 'the week before', month: 'the month before', year: 'the year before' } as Record<Period, string>,
  part: (n: number, what: string) => (n === 1 ? `the first day of ${what}` : `the first ${n} days of ${what}`),
  more: (n: string, what: string) => `${n} more than ${what}`, less: (n: string, what: string) => `${n} less than ${what}`, same: (what: string) => `Same as ${what}`, none: (what: string) => `Nothing in ${what}`,
  empty: 'Nothing recorded in this period.', table: 'Show the numbers as a table', when: 'When', whole: 'Whole period',
  choose: 'Choose what your dashboard shows and in which order.', what: 'What', number: 'Number', chart: 'Chart', order: 'Order', up: (x: string) => `Move ${x} up`, down: (x: string) => `Move ${x} down`,
  reset: 'Back to the usual dashboard', bare: 'Your dashboard is empty. Press “Change dashboard” and choose at least one number or chart.', monthly: 'Month and year only', saved: 'Your choice stays on this device.',
}
export type ReportWords = typeof en
const hi: ReportWords = {
  title: 'मेरी रिपोर्ट', period: 'अवधि', periods: { day: 'दिन', week: 'सप्ताह', month: 'महीना', year: 'साल' },
  prev: { day: 'पिछला दिन', week: 'पिछला सप्ताह', month: 'पिछला महीना', year: 'पिछला साल' }, next: { day: 'अगला दिन', week: 'अगला सप्ताह', month: 'अगला महीना', year: 'अगला साल' },
  now: 'आज', edit: 'डैशबोर्ड बदलें', done: 'हो गया', csv: 'CSV डाउनलोड करें', print: 'प्रिंट करें',
  against: { day: 'पिछले दिन', week: 'पिछले सप्ताह', month: 'पिछले महीने', year: 'पिछले साल' },
  part: (n, what) => (n === 1 ? `${what} के पहले दिन` : `${what} के पहले ${n} दिनों`),
  more: (n, what) => `${what} से ${n} ज़्यादा`, less: (n, what) => `${what} से ${n} कम`, same: (what) => `${what} के बराबर`, none: (what) => `${what} में कुछ दर्ज नहीं`,
  empty: 'इस अवधि में कुछ दर्ज नहीं है।', table: 'आँकड़े तालिका में देखें', when: 'कब', whole: 'पूरी अवधि',
  choose: 'चुनें कि आपके डैशबोर्ड पर क्या दिखे और किस क्रम में।', what: 'क्या', number: 'संख्या', chart: 'चार्ट', order: 'क्रम', up: (x) => `${x} ऊपर करें`, down: (x) => `${x} नीचे करें`,
  reset: 'पहले जैसा डैशबोर्ड', bare: 'आपका डैशबोर्ड ख़ाली है। “डैशबोर्ड बदलें” दबाकर कम से कम एक संख्या या चार्ट चुनें।', monthly: 'सिर्फ़ महीने और साल में', saved: 'आपकी पसंद इसी डिवाइस पर रहती है।',
}
const gu: ReportWords = {
  title: 'મારો રિપોર્ટ', period: 'સમયગાળો', periods: { day: 'દિવસ', week: 'અઠવાડિયું', month: 'મહિનો', year: 'વર્ષ' },
  prev: { day: 'આગલો દિવસ', week: 'ગયું અઠવાડિયું', month: 'ગયો મહિનો', year: 'ગયું વર્ષ' }, next: { day: 'પછીનો દિવસ', week: 'પછીનું અઠવાડિયું', month: 'પછીનો મહિનો', year: 'પછીનું વર્ષ' },
  now: 'આજે', edit: 'ડેશબોર્ડ બદલો', done: 'થઈ ગયું', csv: 'CSV ડાઉનલોડ કરો', print: 'પ્રિન્ટ કરો',
  against: { day: 'આગલા દિવસ', week: 'ગયા અઠવાડિયા', month: 'ગયા મહિના', year: 'ગયા વર્ષ' },
  part: (n, what) => (n === 1 ? `${what}ના પહેલા દિવસ` : `${what}ના પહેલા ${n} દિવસ`),
  more: (n, what) => `${what} કરતાં ${n} વધુ`, less: (n, what) => `${what} કરતાં ${n} ઓછું`, same: (what) => `${what} જેટલું જ`, none: (what) => `${what}માં કંઈ નોંધાયેલું નથી`,
  empty: 'આ સમયગાળામાં કંઈ નોંધાયેલું નથી.', table: 'આંકડા કોષ્ટકમાં જુઓ', when: 'ક્યારે', whole: 'આખો સમયગાળો',
  choose: 'તમારા ડેશબોર્ડ પર શું દેખાય અને કયા ક્રમમાં તે પસંદ કરો.', what: 'શું', number: 'સંખ્યા', chart: 'ચાર્ટ', order: 'ક્રમ', up: (x) => `${x} ઉપર ખસેડો`, down: (x) => `${x} નીચે ખસેડો`,
  reset: 'પહેલાં જેવું ડેશબોર્ડ', bare: 'તમારું ડેશબોર્ડ ખાલી છે. “ડેશબોર્ડ બદલો” દબાવીને ઓછામાં ઓછી એક સંખ્યા અથવા ચાર્ટ પસંદ કરો.', monthly: 'માત્ર મહિના અને વર્ષમાં', saved: 'તમારી પસંદગી આ ડિવાઇસ પર રહે છે.',
}
export const REPORT_WORDS = { en, hi, gu }
export type ReportLang = keyof typeof REPORT_WORDS
