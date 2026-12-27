import type { Lang, Product } from './types'

type Part = [head: string, ...text: string[]]

/** What the account stores. Keep the date in step with PRIVACY in the server's lib/account.php when the meaning changes. */
export const ACCOUNT_PRIVACY = '2026-12-27'

const en = (name: string, what: string): Part[] => [
  ['Your Sparow account',
    `You can use ${name} without an account. Then nothing in this part applies to you. One account works on all Sparow sites, and you must be 18 or older to create one.`,
    'If you create one, we store your email address, your password in a form that cannot be turned back into the password, the day you agreed, the day you were last here, and on which Sparow sites you are signed in and since when.',
    what ? `While you are signed in, ${name} also stores ${what} on our server, so that you find them on your other devices. They are encrypted there. We do not read them, use them for ads or sell them.` : `${name} stores nothing of the text you type or the files you open, also while you are signed in.`,
    'While you are signed in there is also a history: what you made, when, and how long it works. It is encrypted on our server too, and leaves this device when you sign out. In your dashboard you can remove single lines, clear all of it or switch it off.',
    'News and offers by email come only if you ask for them. The box for them starts empty. If you tick it, we also store the day you said yes, and now and then write to you about Sparow products. You can stop them at any time in your dashboard, under “Sign-in and security”, and with the link in each of these emails. If you stop them, we keep both days, so that we can show what you had agreed to.'],
  ['Cookies and your address on the internet', 'When you sign in, one cookie keeps you signed in on this site for up to 90 days, or 12 hours if you do not ask to stay signed in. To stop people from guessing passwords, a code made from your IP address counts the tries of the last day.'],
  ['Who else is involved', 'Codes and notices about your account, and news if you asked for it, are sent by our email provider, which sees your email address for that. Nobody else receives your data, unless the law forces us to hand it over.'],
  ['Your rights over the account', 'In the account window you can see and download everything we hold, change your password and delete the account. Deleting removes your account and all work saved in it, on every Sparow site, at once, and from our safety copies within 7 days. Deleting also takes back your consent.', 'For a correction, a question or a complaint, write to us through the contact page. If our answer does not help, you can complain to the Data Protection Board of India.'],
  ['How was it?', `After finished work, such as a download, ${name} may ask how it was, with or without an account, at most once in 30 days in one browser. Your answer only adds one to the count of that day for this site. We do not store who gave it or what you were working on. To keep the count honest, a code made from your IP address limits the answers of one day.`],
]
const hi = (name: string, what: string): Part[] => [
  ['आपका Sparow अकाउंट',
    `आप ${name} बिना अकाउंट के इस्तेमाल कर सकते हैं। तब इस हिस्से की कोई बात आप पर लागू नहीं होती। एक ही अकाउंट सभी Sparow साइटों पर चलता है और इसे बनाने के लिए आपकी उम्र 18 साल या ज़्यादा होनी चाहिए।`,
    'अकाउंट बनाने पर हम आपका ईमेल पता, आपका पासवर्ड ऐसे रूप में जिससे पासवर्ड वापस नहीं पढ़ा जा सकता, आपकी सहमति का दिन, आपके पिछली बार आने का दिन और यह रखते हैं कि आप किन Sparow साइटों पर और कब से साइन इन हैं।',
    what ? `जब तक आप साइन इन हैं, ${name} ${what} भी हमारे सर्वर पर रखता है, ताकि वे आपको दूसरे डिवाइस पर भी मिलें। वहाँ ये एन्क्रिप्ट होकर रहते हैं। हम इन्हें पढ़ते नहीं, विज्ञापन के लिए इस्तेमाल नहीं करते और बेचते नहीं।` : `आप जो टेक्स्ट लिखते हैं या जो फ़ाइल खोलते हैं, ${name} उसमें से कुछ नहीं रखता, साइन इन रहने पर भी नहीं।`,
    'साइन इन रहने पर एक इतिहास भी बनता है: आपने क्या बनाया, कब बनाया और वह कब तक चलेगा। यह भी हमारे सर्वर पर एन्क्रिप्ट होकर रहता है और साइन आउट करते ही इस डिवाइस से हट जाता है। अपने डैशबोर्ड में आप एक-एक लाइन हटा सकते हैं, पूरा इतिहास साफ़ कर सकते हैं या उसे बंद कर सकते हैं।',
    'नई चीज़ों और ऑफ़र के ईमेल तभी आते हैं जब आप ख़ुद माँगें। उनका बॉक्स शुरू में ख़ाली रहता है। उस पर टिक करने पर हम आपकी हाँ का दिन भी रखते हैं और कभी-कभार आपको Sparow के टूल के बारे में लिखते हैं। आप इन्हें कभी भी बंद कर सकते हैं: अपने डैशबोर्ड में “साइन इन और सुरक्षा” में, और ऐसे हर ईमेल में दिए लिंक से। बंद करने पर हम दोनों दिन रखते हैं, ताकि दिखा सकें कि आपने किस बात की सहमति दी थी।'],
  ['कुकी और आपका IP पता', 'साइन इन करने पर एक कुकी आपको इस साइट पर 90 दिन तक साइन इन रखती है, और अगर आप साइन इन रहना न चुनें तो 12 घंटे। कोई पासवर्ड का अंदाज़ा न लगा सके, इसलिए आपके IP पते से बना एक कोड पिछले एक दिन की कोशिशें गिनता है।'],
  ['और कौन शामिल है', 'अकाउंट के कोड और सूचनाएँ, और माँगने पर नई चीज़ों की ख़बर, हमारी ईमेल सेवा भेजती है, जिसे इसके लिए आपका ईमेल पता दिखता है। और किसी को आपका डेटा नहीं मिलता, जब तक कानून हमें देने के लिए मजबूर न करे।'],
  ['अकाउंट पर आपके अधिकार', 'अकाउंट की विंडो में आप हमारे पास रखा सब कुछ देख और डाउनलोड कर सकते हैं, पासवर्ड बदल सकते हैं और अकाउंट हटा सकते हैं। हटाने पर आपका अकाउंट और उसमें सहेजा सारा काम हर Sparow साइट से तुरंत हट जाता है, और हमारी सुरक्षा कॉपियों से 7 दिन के अंदर। हटाने से आपकी सहमति भी वापस हो जाती है।', 'सुधार, सवाल या शिकायत के लिए संपर्क पेज से हमें लिखें। हमारे जवाब से बात न बने, तो आप भारत के डेटा संरक्षण बोर्ड में शिकायत कर सकते हैं।'],
  ['अनुभव कैसा रहा?', `डाउनलोड जैसा कोई काम पूरा होने पर ${name} पूछ सकता है कि अनुभव कैसा रहा, अकाउंट हो या न हो, एक ब्राउज़र में 30 दिन में ज़्यादा से ज़्यादा एक बार। आपके जवाब से बस इस साइट की उस दिन की गिनती में एक जुड़ता है। हम यह नहीं रखते कि जवाब किसने दिया या आप किस काम पर थे। गिनती सही रहे, इसलिए आपके IP पते से बना एक कोड एक दिन के जवाबों की सीमा रखता है।`],
]
const gu = (name: string, what: string): Part[] => [
  ['તમારું Sparow એકાઉન્ટ',
    `તમે ${name} એકાઉન્ટ વગર વાપરી શકો છો. ત્યારે આ ભાગની કોઈ વાત તમને લાગુ પડતી નથી. એક જ એકાઉન્ટ બધી Sparow સાઇટ પર ચાલે છે અને તે બનાવવા તમારી ઉંમર 18 વર્ષ કે વધુ હોવી જોઈએ.`,
    'એકાઉન્ટ બનાવો ત્યારે અમે તમારું ઈમેલ સરનામું, તમારો પાસવર્ડ એવા સ્વરૂપમાં કે જેમાંથી પાસવર્ડ પાછો વાંચી ન શકાય, તમે સંમતિ આપી તે દિવસ, તમે છેલ્લે આવ્યા તે દિવસ અને તમે કઈ Sparow સાઇટ પર ક્યારથી સાઇન ઇન છો તે રાખીએ છીએ.',
    what ? `તમે સાઇન ઇન હો ત્યારે ${name} ${what} પણ અમારા સર્વર પર રાખે છે, જેથી તે તમને બીજા ડિવાઇસ પર પણ મળે. ત્યાં તે એન્ક્રિપ્ટ થઈને રહે છે. અમે તેને વાંચતા નથી, જાહેરાત માટે વાપરતા નથી અને વેચતા નથી.` : `તમે જે લખાણ લખો કે જે ફાઇલ ખોલો તેમાંથી ${name} કંઈ રાખતું નથી, સાઇન ઇન હો ત્યારે પણ નહીં.`,
    'સાઇન ઇન હો ત્યારે એક ઇતિહાસ પણ બને છે: તમે શું બનાવ્યું, ક્યારે બનાવ્યું અને તે ક્યાં સુધી ચાલશે. તે પણ અમારા સર્વર પર એન્ક્રિપ્ટ થઈને રહે છે અને સાઇન આઉટ કરતાં જ આ ડિવાઇસ પરથી નીકળી જાય છે. તમારા ડેશબોર્ડમાં તમે એક-એક લાઇન કાઢી શકો છો, આખો ઇતિહાસ સાફ કરી શકો છો અથવા તેને બંધ કરી શકો છો.',
    'નવી વસ્તુઓ અને ઑફરના ઈમેલ તમે માંગો તો જ આવે છે. તેનું બોક્સ શરૂમાં ખાલી હોય છે. તેના પર ટિક કરો તો અમે તમે હા પાડી તે દિવસ પણ રાખીએ છીએ અને ક્યારેક તમને Sparow ના ટૂલ વિશે લખીએ છીએ. તમે તે ગમે ત્યારે બંધ કરી શકો છો: તમારા ડેશબોર્ડમાં “સાઇન ઇન અને સુરક્ષા” માં, અને આવા દરેક ઈમેલમાં આપેલી લિંકથી. બંધ કરો તો અમે બંને દિવસ રાખીએ છીએ, જેથી બતાવી શકીએ કે તમે શેની સંમતિ આપી હતી.'],
  ['કૂકી અને તમારું IP સરનામું', 'સાઇન ઇન કરો ત્યારે એક કૂકી તમને આ સાઇટ પર 90 દિવસ સુધી સાઇન ઇન રાખે છે, અને સાઇન ઇન રહેવાનું ન પસંદ કરો તો 12 કલાક. કોઈ પાસવર્ડનો અંદાજ ન લગાવી શકે તે માટે તમારા IP સરનામા પરથી બનેલો એક કોડ છેલ્લા એક દિવસના પ્રયત્નો ગણે છે.'],
  ['બીજું કોણ સામેલ છે', 'એકાઉન્ટના કોડ અને સૂચનાઓ, અને માંગ્યા હોય તો નવી વસ્તુઓના સમાચાર, અમારી ઈમેલ સેવા મોકલે છે, જેને તે માટે તમારું ઈમેલ સરનામું દેખાય છે. બીજા કોઈને તમારો ડેટા મળતો નથી, સિવાય કે કાયદો અમને આપવા ફરજ પાડે.'],
  ['એકાઉન્ટ પર તમારા અધિકાર', 'એકાઉન્ટની વિન્ડોમાં તમે અમારી પાસે રાખેલું બધું જોઈ અને ડાઉનલોડ કરી શકો છો, પાસવર્ડ બદલી શકો છો અને એકાઉન્ટ કાઢી શકો છો. કાઢવાથી તમારું એકાઉન્ટ અને તેમાં સાચવેલું બધું કામ દરેક Sparow સાઇટ પરથી તરત નીકળી જાય છે, અને અમારી સલામતી નકલોમાંથી 7 દિવસમાં. તેનાથી તમારી સંમતિ પણ પાછી ખેંચાય છે.', 'સુધારો, સવાલ કે ફરિયાદ માટે સંપર્ક પેજ પરથી અમને લખો. અમારા જવાબથી વાત ન બને, તો તમે ભારતના ડેટા સંરક્ષણ બોર્ડમાં ફરિયાદ કરી શકો છો.'],
  ['અનુભવ કેવો રહ્યો?', `ડાઉનલોડ જેવું કોઈ કામ પૂરું થાય પછી ${name} પૂછી શકે છે કે અનુભવ કેવો રહ્યો, એકાઉન્ટ હોય કે ન હોય, એક બ્રાઉઝરમાં 30 દિવસમાં વધુમાં વધુ એક વાર. તમારા જવાબથી ફક્ત આ સાઇટની તે દિવસની ગણતરીમાં એક ઉમેરાય છે. જવાબ કોણે આપ્યો કે તમે શું કામ કરતા હતા તે અમે રાખતા નથી. ગણતરી સાચી રહે તે માટે તમારા IP સરનામા પરથી બનેલો એક કોડ એક દિવસના જવાબોની મર્યાદા રાખે છે.`],
]
const all = { en, hi, gu }

/** The same words in parts, for pages that draw their own headings. Nothing where accounts are switched off. */
export const accountParts = (product: Product | null, lang: Lang = 'en') => product ? all[lang](product.name, product.keeps[lang] ?? product.keeps.en).map(([h, ...p]) => ({ h, p })) : []
