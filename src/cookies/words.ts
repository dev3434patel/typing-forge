import type { Lang, Text } from '../account/types'
import type { CookieSite, Kept } from './types'

const en = {
  link: 'Cookies', head: 'Cookies and what this browser keeps',
  bar: 'This site uses cookies: a few of its own, and Google’s for the ads. You can choose whether ads may be based on your earlier visits.', all: 'Allow all', less: 'Only what is needed', choose: 'Choose', close: 'Close',
  about: (name: string) => `This is everything that ${name} keeps in your browser. There are no cookies for statistics and none that follow you to other sites, apart from Google’s for the ads.`,
  aboutPlain: (name: string) => `This is everything that ${name} keeps in your browser. There are no cookies for ads or statistics, and none that follow you to other sites.`,
  need: 'Needed', needAbout: 'Your sign-in and your own work. Without these the site could not do what you ask of it, so they are always on.', always: 'Always on',
  looks: 'Looks and habits', looksAbout: 'The dark theme, favourites, and that you have seen the short guide.', forget: 'Forget these', forgot: 'Forgotten. The site looks new again when you open the next page.',
  ads: 'Ads from Google', adsAbout: 'With this on, Google and its partners may choose ads by your earlier visits to this and other sites. With it off you still see ads, but they fit only the page. Google may still use cookies to count ads and to stop fraud.', person: 'Personal ads', saved: 'Your choice is saved in this browser.',
  europe: 'Here Google asks you itself, in its own message.', again: 'Open Google’s message again', google: 'How Google uses this data',
  lost: 'The choices could not be loaded. Check the internet and open them again.', page: 'The same list is on the privacy page.',
  table: 'The whole list', cols: ['Name', 'What it is for', 'How long'], until: 'Until you remove it', cookie: 'cookie', browser: 'Everything here can also be removed in the settings of your browser. Work that is only on this device is then gone too.',
}
type W = typeof en
const hi: W = {
  link: 'कुकी', head: 'कुकी और यह ब्राउज़र क्या रखता है',
  bar: 'यह साइट कुकी इस्तेमाल करती है: कुछ अपनी, और विज्ञापनों के लिए Google की। आप चुन सकते हैं कि विज्ञापन आपकी पिछली विज़िट के आधार पर हों या नहीं।', all: 'सब की अनुमति दें', less: 'सिर्फ़ ज़रूरी', choose: 'चुनें', close: 'बंद करें',
  about: (name) => `${name} आपके ब्राउज़र में जो भी रखता है, वह सब यहाँ है। गिनती या आँकड़ों के लिए कोई कुकी नहीं है। विज्ञापनों वाली Google की कुकी के अलावा कोई कुकी दूसरी साइटों पर आपका पीछा नहीं करती।`,
  aboutPlain: (name) => `${name} आपके ब्राउज़र में जो भी रखता है, वह सब यहाँ है। विज्ञापन या आँकड़ों के लिए कोई कुकी नहीं है, और कोई भी दूसरी साइटों पर आपका पीछा नहीं करती।`,
  need: 'ज़रूरी', needAbout: 'आपका साइन इन और आपका अपना काम। इनके बिना साइट आपका काम नहीं कर पाएगी, इसलिए ये हमेशा चालू रहते हैं।', always: 'हमेशा चालू',
  looks: 'रंग-रूप और पसंद', looksAbout: 'गहरा रंग, आपकी पसंद की चीज़ें, और यह कि आपने छोटी गाइड देख ली है।', forget: 'इन्हें भूल जाएँ', forgot: 'भुला दिया। अगला पेज खोलने पर साइट नई जैसी दिखेगी।',
  ads: 'Google के विज्ञापन', adsAbout: 'चालू रहने पर Google और उसके साझेदार आपकी इस और दूसरी साइटों की पिछली विज़िट देखकर विज्ञापन चुन सकते हैं। बंद करने पर भी विज्ञापन दिखेंगे, पर वे सिर्फ़ पेज के हिसाब से होंगे। विज्ञापन गिनने और धोखाधड़ी रोकने के लिए Google फिर भी कुकी इस्तेमाल कर सकता है।', person: 'पसंद के हिसाब से विज्ञापन', saved: 'आपकी पसंद इस ब्राउज़र में सहेज ली गई है।',
  europe: 'यहाँ Google अपने संदेश में आपसे ख़ुद पूछता है।', again: 'Google का संदेश फिर से खोलें', google: 'Google इस डेटा का क्या करता है',
  lost: 'विकल्प नहीं खुल पाए। इंटरनेट देखकर फिर से खोलें।', page: 'यही सूची गोपनीयता वाले पेज पर भी है।',
  table: 'पूरी सूची', cols: ['नाम', 'किस काम आता है', 'कब तक'], until: 'जब तक आप न हटाएँ', cookie: 'कुकी', browser: 'यहाँ की हर चीज़ आप अपने ब्राउज़र की सेटिंग से भी हटा सकते हैं। तब वह काम भी चला जाएगा जो सिर्फ़ इसी डिवाइस पर है।',
}
const gu: W = {
  link: 'કૂકી', head: 'કૂકી અને આ બ્રાઉઝર શું રાખે છે',
  bar: 'આ સાઇટ કૂકી વાપરે છે: થોડી પોતાની, અને જાહેરાતો માટે Google ની. જાહેરાતો તમારી અગાઉની મુલાકાતોના આધારે હોય કે નહીં તે તમે પસંદ કરી શકો છો.', all: 'બધાની મંજૂરી આપો', less: 'માત્ર જરૂરી', choose: 'પસંદ કરો', close: 'બંધ કરો',
  about: (name) => `${name} તમારા બ્રાઉઝરમાં જે કંઈ રાખે છે તે બધું અહીં છે. આંકડા માટે કોઈ કૂકી નથી. જાહેરાતો માટેની Google ની કૂકી સિવાય કોઈ કૂકી બીજી સાઇટ પર તમારો પીછો કરતી નથી.`,
  aboutPlain: (name) => `${name} તમારા બ્રાઉઝરમાં જે કંઈ રાખે છે તે બધું અહીં છે. જાહેરાત કે આંકડા માટે કોઈ કૂકી નથી, અને કોઈ બીજી સાઇટ પર તમારો પીછો કરતી નથી.`,
  need: 'જરૂરી', needAbout: 'તમારું સાઇન ઇન અને તમારું પોતાનું કામ. તેના વગર સાઇટ તમારું કામ કરી શકતી નથી, તેથી તે હંમેશા ચાલુ રહે છે.', always: 'હંમેશા ચાલુ',
  looks: 'દેખાવ અને પસંદ', looksAbout: 'ઘેરો રંગ, તમારી પસંદની વસ્તુઓ, અને તમે ટૂંકી માર્ગદર્શિકા જોઈ લીધી છે તે.', forget: 'આ ભૂલી જાઓ', forgot: 'ભૂલી ગયા. હવે પછીનું પેજ ખોલશો ત્યારે સાઇટ નવી જેવી દેખાશે.',
  ads: 'Google ની જાહેરાતો', adsAbout: 'ચાલુ હોય ત્યારે Google અને તેના ભાગીદારો આ અને બીજી સાઇટની તમારી અગાઉની મુલાકાતો પરથી જાહેરાતો પસંદ કરી શકે છે. બંધ કરો તો પણ જાહેરાતો દેખાશે, પણ તે માત્ર પેજ પ્રમાણે હશે. જાહેરાતો ગણવા અને છેતરપિંડી રોકવા Google તો પણ કૂકી વાપરી શકે છે.', person: 'પસંદ પ્રમાણે જાહેરાતો', saved: 'તમારી પસંદગી આ બ્રાઉઝરમાં સાચવી લીધી છે.',
  europe: 'અહીં Google પોતાના સંદેશમાં તમને જાતે પૂછે છે.', again: 'Google નો સંદેશ ફરી ખોલો', google: 'Google આ ડેટાનું શું કરે છે',
  lost: 'વિકલ્પો ખૂલી શક્યા નહીં. ઇન્ટરનેટ તપાસીને ફરી ખોલો.', page: 'આ જ યાદી ગોપનીયતા પેજ પર પણ છે.',
  table: 'આખી યાદી', cols: ['નામ', 'શેના માટે છે', 'ક્યાં સુધી'], until: 'તમે કાઢો નહીં ત્યાં સુધી', cookie: 'કૂકી', browser: 'અહીંની દરેક વસ્તુ તમે તમારા બ્રાઉઝરના સેટિંગમાંથી પણ કાઢી શકો છો. ત્યારે માત્ર આ ડિવાઇસ પર હોય તે કામ પણ જતું રહેશે.',
}
const words = { en, hi, gu }
export const cookieWords = (lang: string): W => words[lang as Lang] ?? en
export const say = (text: Text, lang: string) => text[lang as Lang] ?? text.en

const signIn: Kept[] = [
  { name: '__Host-sparow', cookie: true, what: { en: 'Keeps you signed in on this site. Only there after you sign in.', hi: 'आपको इस साइट पर साइन इन रखता है। साइन इन करने के बाद ही बनता है।', gu: 'તમને આ સાઇટ પર સાઇન ઇન રાખે છે. સાઇન ઇન કર્યા પછી જ બને છે.' }, until: { en: '90 days after your last visit, or until the browser closes (12 hours at most) if you did not ask to stay signed in', hi: 'आपकी पिछली विज़िट के 90 दिन बाद तक, या अगर आपने साइन इन रहना नहीं चुना तो ब्राउज़र बंद होने तक (ज़्यादा से ज़्यादा 12 घंटे)', gu: 'તમારી છેલ્લી મુલાકાત પછી 90 દિવસ, અથવા સાઇન ઇન રહેવાનું ન પસંદ કર્યું હોય તો બ્રાઉઝર બંધ થાય ત્યાં સુધી (વધુમાં વધુ 12 કલાક)' } },
  { name: 'sparow-account', what: { en: 'Your email address and which version of your work this browser has. Only there after you sign in.', hi: 'आपका ईमेल पता और यह कि इस ब्राउज़र के पास आपके काम का कौन सा रूप है। साइन इन करने के बाद ही बनता है।', gu: 'તમારું ઈમેલ સરનામું અને આ બ્રાઉઝર પાસે તમારા કામનું કયું સ્વરૂપ છે તે. સાઇન ઇન કર્યા પછી જ બને છે.' } },
  { name: 'sparow-history', what: { en: 'The history in your dashboard. Only while you are signed in.', hi: 'आपके डैशबोर्ड का इतिहास। सिर्फ़ साइन इन रहने तक।', gu: 'તમારા ડેશબોર્ડનો ઇતિહાસ. માત્ર સાઇન ઇન હો ત્યાં સુધી.' }, until: { en: 'Until you sign out', hi: 'साइन आउट करने तक', gu: 'સાઇન આઉટ કરો ત્યાં સુધી' } },
  { name: 'sparow-account-base:…', what: { en: 'The state of your work that this browser and your account last had in common, so that work from two devices can be put together. Only after you sign in.', hi: 'आपके काम की वह स्थिति जो इस ब्राउज़र और अकाउंट में पिछली बार एक जैसी थी, ताकि दो डिवाइस का काम जोड़ा जा सके। साइन इन करने के बाद ही बनती है।', gu: 'તમારા કામની તે સ્થિતિ જે આ બ્રાઉઝર અને એકાઉન્ટમાં છેલ્લે સરખી હતી, જેથી બે ડિવાઇસનું કામ જોડી શકાય. સાઇન ઇન કર્યા પછી જ બને છે.' } },
  { name: 'sparow-account-step, sparow-before', what: { en: 'Your email address while you wait for the code, never the password, and the work that was open before you opened something from the dashboard.', hi: 'कोड का इंतज़ार करते समय आपका ईमेल पता, पासवर्ड कभी नहीं, और वह काम जो डैशबोर्ड से कुछ और खोलने से पहले खुला था।', gu: 'કોડની રાહ જોતી વખતે તમારું ઈમેલ સરનામું, પાસવર્ડ ક્યારેય નહીં, અને ડેશબોર્ડમાંથી બીજું કંઈ ખોલ્યું તે પહેલાં ખુલ્લું હતું તે કામ.' }, until: { en: 'Until the tab is closed', hi: 'टैब बंद होने तक', gu: 'ટેબ બંધ થાય ત્યાં સુધી' } },
  { name: 'sparow-account-pulled, sparow-account-hello, sparow-again', what: { en: 'When this tab last asked the account for newer work, and which line of the history you opened. Only while you are signed in.', hi: 'इस टैब ने अकाउंट से नया काम पिछली बार कब पूछा, और आपने इतिहास की कौन सी लाइन खोली। सिर्फ़ साइन इन रहने तक।', gu: 'આ ટેબે એકાઉન્ટ પાસે નવું કામ છેલ્લે ક્યારે પૂછ્યું, અને તમે ઇતિહાસની કઈ લાઇન ખોલી. માત્ર સાઇન ઇન હો ત્યાં સુધી.' }, until: { en: 'Until the tab is closed', hi: 'टैब बंद होने तक', gu: 'ટેબ બંધ થાય ત્યાં સુધી' } },
]
const mine: Kept = { name: 'sparow-cookies', what: { en: 'What you chose about cookies.', hi: 'कुकी के बारे में आपकी पसंद।', gu: 'કૂકી વિશે તમારી પસંદગી.' } }
const google: Kept = { name: '__gads, __gpi, __eoi, FCCDCF, FCNEC', cookie: true, what: { en: 'Set by Google where ads are shown: choosing, counting and protecting the ads, and your answer to Google’s message. Google also uses cookies on its own addresses.', hi: 'जहाँ विज्ञापन दिखते हैं वहाँ Google रखता है: विज्ञापन चुनना, गिनना, धोखाधड़ी रोकना, और Google के संदेश पर आपका जवाब। Google अपने पतों पर भी कुकी रखता है।', gu: 'જ્યાં જાહેરાતો દેખાય ત્યાં Google રાખે છે: જાહેરાતો પસંદ કરવી, ગણવી, છેતરપિંડી રોકવી, અને Google ના સંદેશ પર તમારો જવાબ. Google પોતાના સરનામાં પર પણ કૂકી રાખે છે.' }, until: { en: 'Up to 13 months', hi: '13 महीने तक', gu: '13 મહિના સુધી' } }
const felt: Kept = { name: 'sparow-felt', what: { en: 'When we last asked you “How was it?”, so that we do not ask again for 30 days.', hi: 'हमने आपसे “अनुभव कैसा रहा?” पिछली बार कब पूछा, ताकि 30 दिन तक फिर न पूछें।', gu: 'અમે તમને “અનુભવ કેવો રહ્યો?” છેલ્લે ક્યારે પૂછ્યું, જેથી 30 દિવસ સુધી ફરી ન પૂછીએ.' } }
/** The whole list of one site, for the privacy page and the panel. */
export const listOf = (site: CookieSite): Kept[] => [...(site.account ? signIn : []), ...site.work, ...site.looks, ...(site.account ? [felt] : []), ...(site.ads ? [mine, google] : [])]
