import type { Lang } from './types'

const en = {
  signin: 'Sign in', account: 'Account', close: 'Close', back: 'Back', wait: 'One moment…',
  about: 'One free account for all Sparow tools. You can also go on without one.',
  keeps: (name: string, what: string) => (what ? `With an account, ${name} keeps ${what}, and a history of what you made. You then find it on your other devices too.` : `With an account, ${name} keeps a history of what you did and when. It never keeps your text or your files.`),
  email: 'Email', password: 'Password', show: 'Show password', stay: 'Keep me signed in on this device', forgot: 'Forgot password?',
  join: 'Create an account', have: 'I already have an account', least: 'At least 10 characters. Three or four words that only you know are good.',
  agree: 'I am 18 or older and I agree that Sparow stores my email address, my saved work and my history for this account.', news: 'Optional: email me news and offers from Sparow. I can stop them at any time.', privacy: 'What we store',
  young: 'Under 18? Use the tool without an account. Everything works.',
  mailed: 'Check your email', code: '8-digit code', enter: (email: string) => `If ${email} can be used, a mail with a code is on its way. The code works for 15 minutes.`,
  spam: 'No mail? Look in Spam, or check that the address is right.', again: 'Send a new code', again60: 'You can send a new one after a minute.', sentAgain: 'A new code is on its way. The old one no longer works.', check: 'Go on',
  reset: 'Forgot password', resetAbout: 'We send a code to your email address. With it you choose a new password.', send: 'Send the code', fresh: 'New password', setNew: 'Save the new password',
  status: {
    saved: (at: string) => (at ? `Your work is saved in your account. Last change saved: ${at}.` : 'You are signed in.'), saving: () => 'Saving…',
    offline: () => 'Your account cannot be reached right now. Your work is on this device and is saved as soon as it can be.',
    signin: () => 'You are signed out. Your work is on this device.', full: () => 'Your account is full. New work stays on this device only. Remove old work or large pictures.',
    big: () => 'This work is too large to be saved in the account. It stays on this device. Large pictures are often the reason.',
    newer: () => 'There is newer work from another device.', choose: () => 'This device and your account have different work.',
  },
  signedIn: (email: string) => `Signed in as ${email}`, hello: 'The work from your account is here.',
  showNew: 'Show it', out: 'Sign out', outAbout: 'What should happen to the work on this device?', outKeep: 'Sign out and leave the work here', outKeepAbout: 'For your own device.', outWipe: 'Sign out and remove the work from this device', outWipeAbout: 'For a shared device. The work stays in your account.',
  notYet: 'Not all of your work is in the account yet, so nothing was removed. Check the connection and try again.',
  change: 'Change password', old: 'Your password now', changed: 'The password is changed. Your other devices are signed out.',
  others: 'Sign out all other devices', othersDone: 'All other devices are signed out.',
  take: 'Download everything', takeAbout: 'One file with all that your account holds, from every Sparow tool.', download: 'Download', taken: 'The file is in your downloads.',
  remove: 'Delete account', removeAbout: 'This deletes your account and the work saved in it, for every Sparow tool. The work on this device stays. It cannot be undone.', removeSure: 'Delete my account for good', removed: 'Your account is deleted.',
  which: 'Which work do you want to keep?', whichAbout: 'You worked on this device and also somewhere else. Only one of the two can stay.', whose: 'There is work on this device from before you signed in. Your account has its own.', whoseNew: 'There is work on this device from another account. Should it go into yours?',
  here: 'Keep the work on this device', hereAbout: 'It replaces the work in your account.', there: 'Take the work from my account', thereAbout: (at: string) => (at ? `Last changed ${at}. It replaces the work on this device.` : 'It replaces the work on this device.'), empty: 'Leave my account empty and clear this device', both: 'Download both first, to be safe', choose: 'Choose',
  why: {
    offline: 'No connection to the account. Check your internet and try again.', email: 'This email address does not look right.', short: 'The password needs at least 10 characters.', weak: 'This password is easy to guess. Choose another one.',
    agree: 'Please tick the box first. Without it we may not store anything.', code: 'This code is wrong or too old. Check it, or send a new one.', wrong: 'Email or password is not right.', old: 'This password is not right.',
    wait: 'Too many tries. Wait a quarter of an hour, then try again.', busy: 'We cannot send mails at the moment. Please try again in an hour.', closed: 'Accounts are not open yet. Everything works without one.', signin: 'You are signed out. Sign in again.', other: 'That did not work. Please try again.',
  },
}
export type Words = typeof en

const hi: Words = {
  signin: 'साइन इन', account: 'अकाउंट', close: 'बंद करें', back: 'वापस', wait: 'एक पल…',
  about: 'सभी Sparow टूल के लिए एक मुफ़्त अकाउंट। आप बिना अकाउंट के भी काम कर सकते हैं।',
  keeps: (name, what) => (what ? `अकाउंट होने पर ${name} ${what} और आपके बनाए काम का इतिहास सँभालकर रखता है और आपके दूसरे डिवाइस पर भी पहुँचाता है।` : `अकाउंट होने पर ${name} यह इतिहास रखता है कि आपने क्या और कब किया। आपका टेक्स्ट और आपकी फ़ाइलें वह कभी नहीं रखता।`),
  email: 'ईमेल', password: 'पासवर्ड', show: 'पासवर्ड दिखाएँ', stay: 'इस डिवाइस पर साइन इन रखें', forgot: 'पासवर्ड भूल गए?',
  join: 'अकाउंट बनाएँ', have: 'मेरा अकाउंट पहले से है', least: 'कम से कम 10 अक्षर। तीन-चार शब्द, जो सिर्फ़ आप जानते हों, अच्छे रहते हैं।',
  agree: 'मेरी उम्र 18 साल या ज़्यादा है और मैं सहमत हूँ कि Sparow इस अकाउंट के लिए मेरा ईमेल पता, सहेजा हुआ काम और इतिहास रखे।', news: 'ज़रूरी नहीं: मुझे Sparow की नई चीज़ें और ऑफ़र ईमेल करें। इन्हें कभी भी बंद किया जा सकता है।', privacy: 'हम क्या रखते हैं',
  young: '18 से कम उम्र है? बिना अकाउंट के इस्तेमाल करें। सब कुछ चलता है।',
  mailed: 'अपना ईमेल देखें', code: '8 अंकों का कोड', enter: (email) => `अगर ${email} इस्तेमाल हो सकता है, तो कोड वाला मेल भेज दिया गया है। कोड 15 मिनट तक चलता है।`,
  spam: 'मेल नहीं आया? Spam में देखें, या जाँचें कि पता सही है।', again: 'नया कोड भेजें', again60: 'एक मिनट बाद नया कोड भेज सकते हैं।', sentAgain: 'नया कोड भेज दिया गया है। पुराना अब नहीं चलेगा।', check: 'आगे बढ़ें',
  reset: 'पासवर्ड भूल गए', resetAbout: 'हम आपके ईमेल पर एक कोड भेजेंगे। उससे आप नया पासवर्ड चुन सकते हैं।', send: 'कोड भेजें', fresh: 'नया पासवर्ड', setNew: 'नया पासवर्ड सहेजें',
  status: {
    saved: (at) => (at ? `आपका काम अकाउंट में सहेजा हुआ है। पिछला बदलाव सहेजा गया: ${at}।` : 'आप साइन इन हैं।'), saving: () => 'सहेजा जा रहा है…',
    offline: () => 'अभी अकाउंट से संपर्क नहीं हो पा रहा। आपका काम इस डिवाइस पर है और संपर्क होते ही सहेजा जाएगा।',
    signin: () => 'आप साइन आउट हैं। आपका काम इस डिवाइस पर है।', full: () => 'आपका अकाउंट भर गया है। नया काम सिर्फ़ इस डिवाइस पर रहेगा। पुराना काम या बड़ी तस्वीरें हटाएँ।',
    big: () => 'यह काम अकाउंट में सहेजने के लिए बहुत बड़ा है। यह इसी डिवाइस पर रहेगा। वजह अक्सर बड़ी तस्वीरें होती हैं।',
    newer: () => 'दूसरे डिवाइस से नया काम आया है।', choose: () => 'इस डिवाइस पर और आपके अकाउंट में अलग-अलग काम है।',
  },
  signedIn: (email) => `${email} से साइन इन`, hello: 'आपके अकाउंट का काम यहाँ आ गया है।',
  showNew: 'दिखाएँ', out: 'साइन आउट', outAbout: 'इस डिवाइस पर रखे काम का क्या करें?', outKeep: 'साइन आउट करें और काम यहीं रहने दें', outKeepAbout: 'जब डिवाइस आपका अपना हो।', outWipe: 'साइन आउट करें और काम इस डिवाइस से हटाएँ', outWipeAbout: 'जब डिवाइस साझा हो। काम आपके अकाउंट में रहेगा।',
  notYet: 'आपका सारा काम अभी अकाउंट में नहीं पहुँचा है, इसलिए कुछ नहीं हटाया गया। इंटरनेट जाँचें और फिर कोशिश करें।',
  change: 'पासवर्ड बदलें', old: 'आपका अभी का पासवर्ड', changed: 'पासवर्ड बदल गया। आपके दूसरे डिवाइस साइन आउट हो गए हैं।',
  others: 'बाक़ी सभी डिवाइस साइन आउट करें', othersDone: 'बाक़ी सभी डिवाइस साइन आउट हो गए।',
  take: 'सब कुछ डाउनलोड करें', takeAbout: 'हर Sparow टूल से आपके अकाउंट में जो भी है, एक फ़ाइल में।', download: 'डाउनलोड करें', taken: 'फ़ाइल आपके डाउनलोड में है।',
  remove: 'अकाउंट हटाएँ', removeAbout: 'इससे आपका अकाउंट और उसमें सहेजा सारा काम हर Sparow टूल से हट जाएगा। इस डिवाइस पर रखा काम रहेगा। इसे वापस नहीं लाया जा सकता।', removeSure: 'मेरा अकाउंट हमेशा के लिए हटाएँ', removed: 'आपका अकाउंट हटा दिया गया है।',
  which: 'आप कौन सा काम रखना चाहते हैं?', whichAbout: 'आपने इस डिवाइस पर भी काम किया और कहीं और भी। दोनों में से एक ही रह सकता है।', whose: 'इस डिवाइस पर साइन इन से पहले का काम है। आपके अकाउंट में अपना काम है।', whoseNew: 'इस डिवाइस पर किसी दूसरे अकाउंट का काम है। क्या इसे आपके अकाउंट में रखें?',
  here: 'इस डिवाइस का काम रखें', hereAbout: 'यह आपके अकाउंट के काम की जगह ले लेगा।', there: 'मेरे अकाउंट का काम लें', thereAbout: (at) => (at ? `पिछला बदलाव ${at}। यह इस डिवाइस के काम की जगह ले लेगा।` : 'यह इस डिवाइस के काम की जगह ले लेगा।'), empty: 'मेरा अकाउंट ख़ाली रहने दें और इस डिवाइस को साफ़ करें', both: 'सुरक्षा के लिए पहले दोनों डाउनलोड करें', choose: 'चुनें',
  why: {
    offline: 'अकाउंट से संपर्क नहीं हुआ। इंटरनेट जाँचें और फिर कोशिश करें।', email: 'यह ईमेल पता सही नहीं लगता।', short: 'पासवर्ड में कम से कम 10 अक्षर चाहिए।', weak: 'इस पासवर्ड का अंदाज़ा आसानी से लग सकता है। दूसरा चुनें।',
    agree: 'पहले बॉक्स पर टिक करें। उसके बिना हम कुछ नहीं रख सकते।', code: 'यह कोड ग़लत या पुराना है। जाँचें, या नया कोड भेजें।', wrong: 'ईमेल या पासवर्ड सही नहीं है।', old: 'यह पासवर्ड सही नहीं है।',
    wait: 'बहुत ज़्यादा कोशिशें हुईं। पंद्रह मिनट रुककर फिर कोशिश करें।', busy: 'अभी हम मेल नहीं भेज पा रहे। एक घंटे बाद फिर कोशिश करें।', closed: 'अकाउंट अभी शुरू नहीं हुए हैं। सब कुछ बिना अकाउंट के चलता है।', signin: 'आप साइन आउट हैं। फिर से साइन इन करें।', other: 'यह नहीं हो पाया। फिर कोशिश करें।',
  },
}

const gu: Words = {
  signin: 'સાઇન ઇન', account: 'એકાઉન્ટ', close: 'બંધ કરો', back: 'પાછા', wait: 'એક ક્ષણ…',
  about: 'બધા Sparow ટૂલ માટે એક મફત એકાઉન્ટ. તમે એકાઉન્ટ વગર પણ કામ કરી શકો છો.',
  keeps: (name, what) => (what ? `એકાઉન્ટ હોય તો ${name} ${what} અને તમારા કામનો ઇતિહાસ સાચવે છે અને તમારા બીજા ડિવાઇસ પર પણ પહોંચાડે છે.` : `એકાઉન્ટ હોય તો ${name} તમે શું અને ક્યારે કર્યું તેનો ઇતિહાસ રાખે છે. તમારું લખાણ અને તમારી ફાઇલો તે ક્યારેય રાખતું નથી.`),
  email: 'ઈમેલ', password: 'પાસવર્ડ', show: 'પાસવર્ડ બતાવો', stay: 'આ ડિવાઇસ પર સાઇન ઇન રાખો', forgot: 'પાસવર્ડ ભૂલી ગયા?',
  join: 'એકાઉન્ટ બનાવો', have: 'મારું એકાઉન્ટ પહેલેથી છે', least: 'ઓછામાં ઓછા 10 અક્ષર. ત્રણ-ચાર શબ્દો, જે માત્ર તમે જાણો છો, સારા રહે છે.',
  agree: 'મારી ઉંમર 18 વર્ષ કે વધુ છે અને હું સંમત છું કે Sparow આ એકાઉન્ટ માટે મારું ઈમેલ સરનામું, સાચવેલું કામ અને ઇતિહાસ રાખે.', news: 'મરજિયાત: મને Sparow ની નવી વસ્તુઓ અને ઑફર ઈમેલ કરો. હું તે ગમે ત્યારે બંધ કરી શકું છું.', privacy: 'અમે શું રાખીએ છીએ',
  young: '18 વર્ષથી ઓછી ઉંમર છે? એકાઉન્ટ વગર વાપરો. બધું ચાલે છે.',
  mailed: 'તમારો ઈમેલ જુઓ', code: '8 અંકનો કોડ', enter: (email) => `જો ${email} વાપરી શકાય તેમ હોય, તો કોડ સાથેનો મેલ મોકલાઈ ગયો છે. કોડ 15 મિનિટ ચાલે છે.`,
  spam: 'મેલ ન આવ્યો? Spam માં જુઓ, અથવા સરનામું સાચું છે કે નહીં તે તપાસો.', again: 'નવો કોડ મોકલો', again60: 'એક મિનિટ પછી નવો કોડ મોકલી શકો છો.', sentAgain: 'નવો કોડ મોકલાઈ ગયો છે. જૂનો હવે નહીં ચાલે.', check: 'આગળ વધો',
  reset: 'પાસવર્ડ ભૂલી ગયા', resetAbout: 'અમે તમારા ઈમેલ પર એક કોડ મોકલીશું. તેનાથી તમે નવો પાસવર્ડ પસંદ કરી શકશો.', send: 'કોડ મોકલો', fresh: 'નવો પાસવર્ડ', setNew: 'નવો પાસવર્ડ સાચવો',
  status: {
    saved: (at) => (at ? `તમારું કામ એકાઉન્ટમાં સાચવેલું છે. છેલ્લો ફેરફાર સાચવ્યો: ${at}.` : 'તમે સાઇન ઇન છો.'), saving: () => 'સાચવી રહ્યા છીએ…',
    offline: () => 'અત્યારે એકાઉન્ટનો સંપર્ક થતો નથી. તમારું કામ આ ડિવાઇસ પર છે અને સંપર્ક થતાં જ સાચવાશે.',
    signin: () => 'તમે સાઇન આઉટ છો. તમારું કામ આ ડિવાઇસ પર છે.', full: () => 'તમારું એકાઉન્ટ ભરાઈ ગયું છે. નવું કામ માત્ર આ ડિવાઇસ પર રહેશે. જૂનું કામ કે મોટા ફોટા કાઢી નાખો.',
    big: () => 'આ કામ એકાઉન્ટમાં સાચવવા માટે બહુ મોટું છે. તે આ ડિવાઇસ પર રહેશે. મોટે ભાગે મોટા ફોટા તેનું કારણ હોય છે.',
    newer: () => 'બીજા ડિવાઇસ પરથી નવું કામ આવ્યું છે.', choose: () => 'આ ડિવાઇસ પર અને તમારા એકાઉન્ટમાં અલગ-અલગ કામ છે.',
  },
  signedIn: (email) => `${email} થી સાઇન ઇન`, hello: 'તમારા એકાઉન્ટનું કામ અહીં આવી ગયું છે.',
  showNew: 'બતાવો', out: 'સાઇન આઉટ', outAbout: 'આ ડિવાઇસ પરના કામનું શું કરવું?', outKeep: 'સાઇન આઉટ કરો અને કામ અહીં રહેવા દો', outKeepAbout: 'જ્યારે ડિવાઇસ તમારું પોતાનું હોય.', outWipe: 'સાઇન આઉટ કરો અને કામ આ ડિવાઇસ પરથી કાઢો', outWipeAbout: 'જ્યારે ડિવાઇસ બીજા સાથે વપરાતું હોય. કામ તમારા એકાઉન્ટમાં રહેશે.',
  notYet: 'તમારું બધું કામ હજી એકાઉન્ટમાં પહોંચ્યું નથી, તેથી કંઈ કાઢ્યું નથી. ઇન્ટરનેટ તપાસો અને ફરી પ્રયત્ન કરો.',
  change: 'પાસવર્ડ બદલો', old: 'તમારો અત્યારનો પાસવર્ડ', changed: 'પાસવર્ડ બદલાઈ ગયો. તમારાં બીજાં ડિવાઇસ સાઇન આઉટ થઈ ગયાં છે.',
  others: 'બીજાં બધાં ડિવાઇસ સાઇન આઉટ કરો', othersDone: 'બીજાં બધાં ડિવાઇસ સાઇન આઉટ થઈ ગયાં.',
  take: 'બધું ડાઉનલોડ કરો', takeAbout: 'દરેક Sparow ટૂલમાંથી તમારા એકાઉન્ટમાં જે છે તે બધું, એક ફાઇલમાં.', download: 'ડાઉનલોડ કરો', taken: 'ફાઇલ તમારા ડાઉનલોડમાં છે.',
  remove: 'એકાઉન્ટ કાઢી નાખો', removeAbout: 'આનાથી તમારું એકાઉન્ટ અને તેમાં સાચવેલું બધું કામ દરેક Sparow ટૂલમાંથી નીકળી જશે. આ ડિવાઇસ પરનું કામ રહેશે. તે પાછું લાવી શકાતું નથી.', removeSure: 'મારું એકાઉન્ટ કાયમ માટે કાઢી નાખો', removed: 'તમારું એકાઉન્ટ કાઢી નાખ્યું છે.',
  which: 'તમે કયું કામ રાખવા માંગો છો?', whichAbout: 'તમે આ ડિવાઇસ પર પણ કામ કર્યું અને બીજે પણ. બેમાંથી એક જ રહી શકે.', whose: 'આ ડિવાઇસ પર સાઇન ઇન પહેલાંનું કામ છે. તમારા એકાઉન્ટમાં પોતાનું કામ છે.', whoseNew: 'આ ડિવાઇસ પર બીજા એકાઉન્ટનું કામ છે. શું તેને તમારા એકાઉન્ટમાં રાખવું?',
  here: 'આ ડિવાઇસનું કામ રાખો', hereAbout: 'તે તમારા એકાઉન્ટના કામની જગ્યા લેશે.', there: 'મારા એકાઉન્ટનું કામ લો', thereAbout: (at) => (at ? `છેલ્લો ફેરફાર ${at}. તે આ ડિવાઇસના કામની જગ્યા લેશે.` : 'તે આ ડિવાઇસના કામની જગ્યા લેશે.'), empty: 'મારું એકાઉન્ટ ખાલી રહેવા દો અને આ ડિવાઇસ સાફ કરો', both: 'સલામતી માટે પહેલાં બંને ડાઉનલોડ કરો', choose: 'પસંદ કરો',
  why: {
    offline: 'એકાઉન્ટનો સંપર્ક ન થયો. ઇન્ટરનેટ તપાસો અને ફરી પ્રયત્ન કરો.', email: 'આ ઈમેલ સરનામું સાચું લાગતું નથી.', short: 'પાસવર્ડમાં ઓછામાં ઓછા 10 અક્ષર જોઈએ.', weak: 'આ પાસવર્ડનો અંદાજ સહેલાઈથી લાગી શકે. બીજો પસંદ કરો.',
    agree: 'પહેલાં બોક્સ પર ટિક કરો. તેના વગર અમે કંઈ રાખી શકતા નથી.', code: 'આ કોડ ખોટો કે જૂનો છે. તપાસો, અથવા નવો કોડ મોકલો.', wrong: 'ઈમેલ કે પાસવર્ડ સાચો નથી.', old: 'આ પાસવર્ડ સાચો નથી.',
    wait: 'બહુ વધારે પ્રયત્નો થયા. પંદર મિનિટ રાહ જોઈને ફરી પ્રયત્ન કરો.', busy: 'અત્યારે અમે મેલ મોકલી શકતા નથી. એક કલાક પછી ફરી પ્રયત્ન કરો.', closed: 'એકાઉન્ટ હજી શરૂ થયાં નથી. બધું એકાઉન્ટ વગર ચાલે છે.', signin: 'તમે સાઇન આઉટ છો. ફરી સાઇન ઇન કરો.', other: 'આ થઈ શક્યું નહીં. ફરી પ્રયત્ન કરો.',
  },
}

const all: Record<Lang, Words> = { en, hi, gu }
/** A page may name a language that the account does not speak. */
export const words = (lang: string): Words => all[lang as Lang] ?? en
