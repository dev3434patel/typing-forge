import type { Lang } from './types'

const en = {
  parts: { home: 'Overview', history: 'History', saved: 'Saved work', safe: 'Sign-in and security', tools: 'Your Sparow tools', cookies: 'Cookies and privacy' },
  latest: 'Latest', all: 'See all', report: 'Open your report by day, week, month and year', loading: 'Loading…', lost: 'This part did not load. Check your internet and open the window again.',
  quiet: 'Nothing here yet. What you finish while you are signed in is listed here, with the day and time.',
  find: 'Search the history', kind: 'Show', every: 'Everything', noneFound: 'Nothing fits this search.', more: 'Show more', today: 'Today', yesterday: 'Yesterday',
  open: 'Open again', page: 'Open the page', removeOne: (name: string) => `Remove ${name} from the history`, times: (n: number) => `${n} times`,
  gone: 'This is not saved any more, so it cannot be opened.', room: 'There is no room to keep what is open now. Save or finish it first, then open this one.', aside: 'put away when you opened something else',
  how: { download: 'downloaded', print: 'printed or saved as PDF', share: 'shared', copy: 'copied', make: 'done' },
  never: 'No end date', until: (day: string) => `Works until ${day}`, over: (day: string) => `Ended on ${day}`,
  keep: 'Keep a history in my account', keepAbout: 'It is encrypted on our server and leaves this device when you sign out.', off: 'The history is switched off. New work is not listed.',
  clear: 'Clear the history', clearSure: 'Clear all of it? This cannot be undone.', yes: 'Yes, clear it', no: 'Keep it', cleared: 'The history is empty now. Your saved work is still there.', csv: 'Download as a table',
  cols: ['Day', 'Time', 'What', 'Name', 'Details', 'How', 'Valid until'], noSaved: 'This product keeps nothing but the history.', rows: (n: number) => `Show all ${n}`, changed: 'Changed',
  since: 'Member since', where: 'Signed in on', here: 'This browser', used: (at: string) => `Last used ${at}`, end: 'Sign out there', ended: 'Signed out there.', space: 'Space used', of: (a: string, b: string) => `${a} of ${b}`,
  news: 'News and offers', newsAbout: 'Now and then an email about Sparow products. Codes and notices about your account come either way.', newsTick: 'Email me news and offers', newsOn: 'You will get news and offers by email.', newsOff: 'You will get no more news and offers.',
  data: 'Your data', toolsAbout: 'The same email and password work on all of them. Each site asks for the password once in a new browser.', has: (at: string) => `Work saved, last on ${at}`, hasNot: 'Nothing saved yet', this: 'You are here',
}
export type DeskWords = typeof en
const hi: DeskWords = {
  parts: { home: 'एक नज़र में', history: 'इतिहास', saved: 'सहेजा हुआ काम', safe: 'साइन इन और सुरक्षा', tools: 'आपके Sparow टूल', cookies: 'कुकी और निजता' },
  latest: 'हाल का काम', all: 'सब देखें', report: 'दिन, हफ़्ते, महीने और साल की अपनी रिपोर्ट खोलें', loading: 'खुल रहा है…', lost: 'यह हिस्सा नहीं खुला। इंटरनेट जाँचें और विंडो फिर से खोलें।',
  quiet: 'अभी यहाँ कुछ नहीं है। साइन इन रहकर आप जो काम पूरा करेंगे, वह दिन और समय के साथ यहाँ दिखेगा।',
  find: 'इतिहास में खोजें', kind: 'दिखाएँ', every: 'सब कुछ', noneFound: 'इस खोज से कुछ नहीं मिला।', more: 'और दिखाएँ', today: 'आज', yesterday: 'कल',
  open: 'फिर से खोलें', page: 'पेज खोलें', removeOne: (name) => `${name} को इतिहास से हटाएँ`, times: (n) => `${n} बार`,
  gone: 'यह अब सहेजा हुआ नहीं है, इसलिए नहीं खुल सकता।', room: 'अभी जो खुला है, उसे रखने की जगह नहीं है। पहले उसे सहेजें या पूरा करें, फिर इसे खोलें।', aside: 'दूसरा काम खोलते समय सँभालकर रखा',
  how: { download: 'डाउनलोड किया', print: 'प्रिंट या PDF', share: 'भेजा', copy: 'कॉपी किया', make: 'पूरा हुआ' },
  never: 'कोई आख़िरी तारीख़ नहीं', until: (day) => `${day} तक चलेगा`, over: (day) => `${day} को ख़त्म हुआ`,
  keep: 'मेरे अकाउंट में इतिहास रखें', keepAbout: 'यह हमारे सर्वर पर एन्क्रिप्ट होकर रहता है और साइन आउट करते ही इस डिवाइस से हट जाता है।', off: 'इतिहास बंद है। नया काम इसमें नहीं जुड़ेगा।',
  clear: 'इतिहास साफ़ करें', clearSure: 'पूरा इतिहास साफ़ करें? इसे वापस नहीं लाया जा सकता।', yes: 'हाँ, साफ़ करें', no: 'रहने दें', cleared: 'इतिहास अब ख़ाली है। आपका सहेजा हुआ काम वैसा ही है।', csv: 'टेबल डाउनलोड करें',
  cols: ['दिन', 'समय', 'क्या', 'नाम', 'जानकारी', 'कैसे', 'कब तक मान्य'], noSaved: 'यह टूल इतिहास के अलावा कुछ नहीं रखता।', rows: (n) => `सभी ${n} दिखाएँ`, changed: 'बदला गया',
  since: 'सदस्य बने', where: 'यहाँ साइन इन हैं', here: 'यही ब्राउज़र', used: (at) => `पिछली बार ${at}`, end: 'वहाँ से साइन आउट करें', ended: 'वहाँ से साइन आउट हो गया।', space: 'इस्तेमाल हुई जगह', of: (a, b) => `${b} में से ${a}`,
  news: 'नई चीज़ें और ऑफ़र', newsAbout: 'Sparow के टूल के बारे में कभी-कभार एक ईमेल। अकाउंट के कोड और सूचनाएँ हर हाल में आती हैं।', newsTick: 'मुझे नई चीज़ें और ऑफ़र ईमेल करें', newsOn: 'अब आपको नई चीज़ें और ऑफ़र ईमेल पर मिलेंगे।', newsOff: 'अब नई चीज़ों और ऑफ़र के ईमेल नहीं आएँगे।',
  data: 'आपका डेटा', toolsAbout: 'सब पर यही ईमेल और पासवर्ड चलता है। नए ब्राउज़र में हर साइट एक बार पासवर्ड पूछती है।', has: (at) => `काम सहेजा हुआ है, पिछली बार ${at}`, hasNot: 'अभी कुछ सहेजा नहीं', this: 'आप यहाँ हैं',
}
const gu: DeskWords = {
  parts: { home: 'એક નજરમાં', history: 'ઇતિહાસ', saved: 'સાચવેલું કામ', safe: 'સાઇન ઇન અને સુરક્ષા', tools: 'તમારા Sparow ટૂલ', cookies: 'કૂકી અને ગોપનીયતા' },
  latest: 'તાજેતરનું કામ', all: 'બધું જુઓ', report: 'દિવસ, અઠવાડિયા, મહિના અને વર્ષનો તમારો રિપોર્ટ ખોલો', loading: 'ખૂલી રહ્યું છે…', lost: 'આ ભાગ ખૂલ્યો નહીં. ઇન્ટરનેટ તપાસો અને વિન્ડો ફરી ખોલો.',
  quiet: 'હજી અહીં કંઈ નથી. સાઇન ઇન રહીને તમે જે કામ પૂરું કરશો તે દિવસ અને સમય સાથે અહીં દેખાશે.',
  find: 'ઇતિહાસમાં શોધો', kind: 'બતાવો', every: 'બધું', noneFound: 'આ શોધમાં કંઈ મળ્યું નહીં.', more: 'વધુ બતાવો', today: 'આજે', yesterday: 'ગઈકાલે',
  open: 'ફરી ખોલો', page: 'પેજ ખોલો', removeOne: (name) => `${name} ને ઇતિહાસમાંથી કાઢો`, times: (n) => `${n} વાર`,
  gone: 'આ હવે સાચવેલું નથી, તેથી ખૂલી શકતું નથી.', room: 'અત્યારે ખુલ્લું છે તે રાખવાની જગ્યા નથી. પહેલાં તેને સાચવો અથવા પૂરું કરો, પછી આ ખોલો.', aside: 'બીજું કામ ખોલતી વખતે સાચવીને રાખ્યું',
  how: { download: 'ડાઉનલોડ કર્યું', print: 'પ્રિન્ટ અથવા PDF', share: 'મોકલ્યું', copy: 'કૉપી કર્યું', make: 'પૂરું થયું' },
  never: 'કોઈ છેલ્લી તારીખ નથી', until: (day) => `${day} સુધી ચાલશે`, over: (day) => `${day} ના રોજ પૂરું થયું`,
  keep: 'મારા એકાઉન્ટમાં ઇતિહાસ રાખો', keepAbout: 'તે અમારા સર્વર પર એન્ક્રિપ્ટ થઈને રહે છે અને સાઇન આઉટ કરતાં જ આ ડિવાઇસ પરથી નીકળી જાય છે.', off: 'ઇતિહાસ બંધ છે. નવું કામ તેમાં નહીં ઉમેરાય.',
  clear: 'ઇતિહાસ સાફ કરો', clearSure: 'આખો ઇતિહાસ સાફ કરવો છે? તે પાછો લાવી શકાતો નથી.', yes: 'હા, સાફ કરો', no: 'રહેવા દો', cleared: 'ઇતિહાસ હવે ખાલી છે. તમારું સાચવેલું કામ એમ જ છે.', csv: 'ટેબલ ડાઉનલોડ કરો',
  cols: ['દિવસ', 'સમય', 'શું', 'નામ', 'વિગત', 'કેવી રીતે', 'ક્યાં સુધી માન્ય'], noSaved: 'આ ટૂલ ઇતિહાસ સિવાય કંઈ રાખતું નથી.', rows: (n) => `બધા ${n} બતાવો`, changed: 'બદલાયું',
  since: 'સભ્ય બન્યા', where: 'અહીં સાઇન ઇન છો', here: 'આ જ બ્રાઉઝર', used: (at) => `છેલ્લે ${at}`, end: 'ત્યાંથી સાઇન આઉટ કરો', ended: 'ત્યાંથી સાઇન આઉટ થઈ ગયું.', space: 'વપરાયેલી જગ્યા', of: (a, b) => `${b} માંથી ${a}`,
  news: 'નવી વસ્તુઓ અને ઑફર', newsAbout: 'Sparow ના ટૂલ વિશે ક્યારેક એક ઈમેલ. એકાઉન્ટના કોડ અને સૂચનાઓ તો આવશે જ.', newsTick: 'મને નવી વસ્તુઓ અને ઑફર ઈમેલ કરો', newsOn: 'હવે તમને નવી વસ્તુઓ અને ઑફર ઈમેલ પર મળશે.', newsOff: 'હવે નવી વસ્તુઓ અને ઑફરના ઈમેલ નહીં આવે.',
  data: 'તમારો ડેટા', toolsAbout: 'બધા પર આ જ ઈમેલ અને પાસવર્ડ ચાલે છે. નવા બ્રાઉઝરમાં દરેક સાઇટ એક વાર પાસવર્ડ પૂછે છે.', has: (at) => `કામ સાચવેલું છે, છેલ્લે ${at}`, hasNot: 'હજી કંઈ સાચવ્યું નથી', this: 'તમે અહીં છો',
}
const all = { en, hi, gu }
export const deskWords = (lang: Lang): DeskWords => all[lang]
