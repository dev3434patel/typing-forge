import { useLocation } from 'react-router-dom';

/**
 * Interface language for the Hindi pages. English lives at /<page>, Hindi at /hi/<page>; the visitor
 * can switch at any time. Every string is a whole sentence in one language (never mixed).
 */
export type HindiUiLocale = 'en' | 'hi';

export function localeFromPath(pathname: string): HindiUiLocale {
  return pathname === '/hi' || pathname.startsWith('/hi/') ? 'hi' : 'en';
}

/** The same page in the other language. */
export function alternatePath(pathname: string, locale: HindiUiLocale): string {
  const base = pathname.replace(/^\/hi(?=\/|$)/u, '') || '/';
  return locale === 'hi' ? (base === '/' ? '/hi' : `/hi${base}`) : base;
}

/** Path without the /hi prefix, used to look up page data. */
export function basePath(pathname: string): string {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/u, '') : pathname;
  return trimmed.replace(/^\/hi(?=\/|$)/u, '') || '/';
}

/** A link inside the Hindi pages that keeps the current interface language. */
export function localPath(path: string, locale: HindiUiLocale): string {
  return locale === 'hi' ? `/hi${path === '/' ? '' : path}` : path;
}

const STRINGS = {
  langSwitch: { en: 'हिंदी में देखें', hi: 'View in English' },
  step1: { en: 'Exam', hi: 'परीक्षा' },
  step2: { en: 'Layout', hi: 'लेआउट' },
  step3: { en: 'Passage', hi: 'अनुच्छेद' },
  chooseExam: { en: 'Choose the exam you are preparing for', hi: 'जिस परीक्षा की तैयारी कर रहे हैं, उसे चुनें' },
  chooseLayout: { en: 'Choose the keyboard layout your exam uses', hi: 'अपनी परीक्षा का कीबोर्ड लेआउट चुनें' },
  choosePassage: { en: 'Choose a passage', hi: 'अनुच्छेद चुनें' },
  practice: { en: 'Practice', hi: 'अभ्यास' },
  examPattern: { en: 'Exam pattern', hi: 'परीक्षा पैटर्न' },
  custom: { en: 'Custom', hi: 'कस्टम' },
  minutes: { en: 'min', hi: 'मिनट' },
  backspaceOn: { en: 'Backspace on', hi: 'बैकस्पेस चालू' },
  backspaceOff: { en: 'Backspace off', hi: 'बैकस्पेस बंद' },
  highlightOn: { en: 'Word highlight on', hi: 'शब्द हाइलाइट चालू' },
  highlightOff: { en: 'No highlight', hi: 'हाइलाइट नहीं' },
  passMark: { en: 'Pass mark', hi: 'पास अंक' },
  beta: { en: 'Beta', hi: 'बीटा' },
  random: { en: 'Random', hi: 'कोई भी' },
  style: { en: 'Style', hi: 'शैली' },
  difficulty: { en: 'Difficulty', hi: 'कठिनाई' },
  easy: { en: 'Easy', hi: 'आसान' },
  medium: { en: 'Medium', hi: 'मध्यम' },
  hard: { en: 'Hard', hi: 'कठिन' },
  pasteOwn: { en: 'Paste your own', hi: 'अपना पाठ चिपकाएँ' },
  pastePlaceholder: { en: 'Paste any Hindi text in Unicode (Mangal) here.', hi: 'यहाँ यूनिकोड (मंगल) में कोई भी हिंदी पाठ चिपकाएँ।' },
  newPassage: { en: 'Another passage', hi: 'दूसरा अनुच्छेद' },
  start: { en: 'Start test', hi: 'टेस्ट शुरू करें' },
  passageFailed: { en: 'The passage could not be loaded. Check your connection and try again.', hi: 'अनुच्छेद लोड नहीं हो सका। अपना इंटरनेट कनेक्शन जाँचें और फिर कोशिश करें।' },
  startHint: { en: 'The timer starts with your first key press.', hi: 'टाइमर आपकी पहली कुंजी दबाते ही शुरू होगा।' },
  verifyNote: { en: 'Verify with your official notification. Rules can change between recruitments.', hi: 'अपनी आधिकारिक अधिसूचना से जाँच लें। हर भर्ती में नियम बदल सकते हैं।' },
  layoutCheckTitle: { en: 'Quick layout check', hi: 'लेआउट की त्वरित जाँच' },
  layoutCheckBody: { en: 'Type the word below the way you would in your exam.', hi: 'नीचे दिया गया शब्द वैसे ही टाइप करें जैसे परीक्षा में करते हैं।' },
  layoutCheckOk: { en: 'Your keys match this layout.', hi: 'आपकी कुंजियाँ इस लेआउट से मेल खाती हैं।' },
  layoutCheckOther: { en: 'Those keys type this word on a different layout:', hi: 'ये कुंजियाँ इस शब्द को किसी दूसरे लेआउट पर टाइप करती हैं:' },
  layoutCheckSwitch: { en: 'Switch to it', hi: 'उस पर बदलें' },
  layoutCheckSkip: { en: 'Skip the check', hi: 'जाँच छोड़ें' },
  layoutCheckRetry: { en: 'Not quite. Clear it and try again.', hi: 'मेल नहीं खाया। मिटाकर फिर से प्रयास करें।' },
  continue: { en: 'Continue to the test', hi: 'टेस्ट पर आगे बढ़ें' },
  candidate: { en: 'Candidate', hi: 'अभ्यर्थी' },
  guest: { en: 'Guest', hi: 'अतिथि' },
  timeLeft: { en: 'Time left', hi: 'शेष समय' },
  passagePane: { en: 'Passage', hi: 'अनुच्छेद' },
  typingPane: { en: 'Type here', hi: 'यहाँ टाइप करें' },
  typingPaneLabel: { en: 'Typing area. Keys are read by position, so keep your computer on English (US).', hi: 'टाइपिंग क्षेत्र। कुंजियाँ स्थान से पढ़ी जाती हैं, इसलिए कंप्यूटर को इंग्लिश (यूएस) पर रखें।' },
  words: { en: 'Words', hi: 'शब्द' },
  keystrokes: { en: 'Key depressions', hi: 'कुंजी दबाव' },
  submit: { en: 'Submit', hi: 'जमा करें' },
  submitConfirm: { en: 'Submit now? You cannot type after submitting.', hi: 'अभी जमा करें? जमा करने के बाद टाइप नहीं कर सकेंगे।' },
  yesSubmit: { en: 'Yes, submit', hi: 'हाँ, जमा करें' },
  quitConfirm: { en: 'Leave the test? What you typed will be lost.', hi: 'टेस्ट छोड़ें? जो आपने टाइप किया है, वह चला जाएगा।' },
  keepTyping: { en: 'Keep typing', hi: 'टाइप करते रहें' },
  quit: { en: 'Leave test', hi: 'टेस्ट छोड़ें' },
  strict: { en: 'Strict exam mode', hi: 'सख्त परीक्षा मोड' },
  strictHint: { en: 'Hides the counters, like the real exam.', hi: 'असली परीक्षा की तरह गिनती छिपाता है।' },
  serifPassage: { en: 'Serif passage font', hi: 'सेरिफ़ अनुच्छेद फ़ॉन्ट' },
  localKruti: { en: 'Show in my installed Kruti Dev font', hi: 'मेरे कंप्यूटर के कृतिदेव फ़ॉन्ट में दिखाएँ' },
  keyboardShow: { en: 'On-screen keyboard', hi: 'स्क्रीन कीबोर्ड' },
  imeWarning: { en: 'A Hindi keyboard is switched on in your computer. Switch the computer to English (US) for an accurate test. SparowTyping types the layout for you.', hi: 'आपके कंप्यूटर में हिंदी कीबोर्ड चालू है। सही परिणाम के लिए कंप्यूटर को इंग्लिश (यूएस) पर करें। लेआउट SparowTyping स्वयं टाइप करता है।' },
  capsWarning: { en: 'Caps Lock is on.', hi: 'कैप्स लॉक चालू है।' },
  backspaceBlocked: { en: 'Backspace is switched off for this exam, as in the real test.', hi: 'इस परीक्षा में असली टेस्ट की तरह बैकस्पेस बंद है।' },
  pasteBlocked: { en: 'Pasting is not allowed in a typing test.', hi: 'टाइपिंग टेस्ट में चिपकाने की अनुमति नहीं है।' },
  focusLost: { en: 'You left the test window. The test continues, but this attempt cannot enter the leaderboard.', hi: 'आपने टेस्ट की विंडो छोड़ी। टेस्ट जारी है, पर यह प्रयास लीडरबोर्ड में नहीं जाएगा।' },
  touchNotice: { en: 'Typing tests need a physical keyboard. Use a laptop, desktop, or connect a keyboard with an OTG cable.', hi: 'टाइपिंग टेस्ट के लिए असली कीबोर्ड चाहिए। लैपटॉप या डेस्कटॉप का उपयोग करें, या ओटीजी केबल से कीबोर्ड जोड़ें।' },
  touchLessons: { en: 'Lessons and keyboard charts work on this phone.', hi: 'पाठ और कीबोर्ड चार्ट इस फ़ोन पर चलते हैं।' },
  touchPractice: { en: '30-second word practice on this phone', hi: 'इसी फ़ोन पर 30 सेकंड का शब्द अभ्यास' },
  touchLearn: { en: 'Open the Hindi lessons', hi: 'हिंदी के पाठ खोलें' },
  touchStart: { en: 'A real keyboard is connected: start', hi: 'असली कीबोर्ड जुड़ा है: शुरू करें' },
  result: { en: 'Result', hi: 'परिणाम' },
  passed: { en: 'Qualified', hi: 'उत्तीर्ण' },
  failed: { en: 'Not qualified', hi: 'अनुत्तीर्ण' },
  practiceDone: { en: 'Practice complete', hi: 'अभ्यास पूरा' },
  grossWpm: { en: 'Gross speed', hi: 'सकल गति' },
  netWpm: { en: 'Net speed', hi: 'शुद्ध गति' },
  rrbSpeed: { en: 'Speed by the railway rule', hi: 'रेलवे के नियम से गति' },
  accuracy: { en: 'Accuracy', hi: 'शुद्धता' },
  errorPercent: { en: 'Error', hi: 'त्रुटि' },
  kdph: { en: 'KDPH', hi: 'KDPH' },
  wpm: { en: 'WPM', hi: 'WPM' },
  fullMistakes: { en: 'Full mistakes', hi: 'पूर्ण गलतियाँ' },
  halfMistakes: { en: 'Half mistakes', hi: 'आधी गलतियाँ' },
  wordsTyped: { en: 'Words typed', hi: 'टाइप किए गए शब्द' },
  howCalculated: { en: 'How is this calculated?', hi: 'इसकी गणना कैसे होती है?' },
  diffTitle: { en: 'Word-by-word check', hi: 'शब्दवार जाँच' },
  diffFull: { en: 'Red: full mistake', hi: 'लाल: पूर्ण गलती' },
  diffHalf: { en: 'Amber: half mistake', hi: 'पीला: आधी गलती' },
  diffLegend: { en: 'Press a word to see why.', hi: 'कारण देखने के लिए शब्द चुनें।' },
  noMistakes: { en: 'No mistakes. Every word matches the passage.', hi: 'कोई गलती नहीं। हर शब्द अनुच्छेद से मेल खाता है।' },
  noKeyMistakes: { en: 'No single key was missed. Your mistakes were extra letters, spaces or words left out.', hi: 'किसी एक कुंजी पर गलती नहीं हुई। गलतियाँ अतिरिक्त अक्षर, स्पेस या छूटे शब्दों की हैं।' },
  mistakesList: { en: 'Every mistake, explained', hi: 'हर गलती की व्याख्या' },
  heatmapTitle: { en: 'Keys that cost you', hi: 'जिन कुंजियों पर गलती हुई' },
  patternsTitle: { en: 'Your Devanagari slips', hi: 'देवनागरी की आपकी चूकें' },
  drillsTitle: { en: 'Suggested drills', hi: 'सुझाए गए अभ्यास' },
  drillWords: { en: 'Practise these words again', hi: 'इन शब्दों का फिर से अभ्यास करें' },
  openTutor: { en: 'Open the drill', hi: 'अभ्यास खोलें' },
  tryAgain: { en: 'Try again', hi: 'फिर से प्रयास करें' },
  changeSetup: { en: 'Change exam or layout', hi: 'परीक्षा या लेआउट बदलें' },
  shareImage: { en: 'Download result image', hi: 'परिणाम चित्र डाउनलोड करें' },
  certificate: { en: 'Get your practice certificate', hi: 'अपना अभ्यास प्रमाणपत्र पाएँ' },
  certificateNeeds: { en: 'A certificate needs a test of at least 10 minutes, 25 net WPM and 90% accuracy.', hi: 'प्रमाणपत्र के लिए कम से कम 10 मिनट का टेस्ट, 25 शुद्ध WPM और 90% शुद्धता चाहिए।' },
  leaderboardSubmit: { en: 'Add to the leaderboard', hi: 'लीडरबोर्ड में जोड़ें' },
  personalBest: { en: 'New personal best', hi: 'नया व्यक्तिगत सर्वश्रेष्ठ' },
  scoreBand: { en: 'CPCT score band', hi: 'सीपीसीटी अंक श्रेणी' },
  passage: { en: 'Passage', hi: 'अनुच्छेद' },
  typed: { en: 'Typed', hi: 'टाइप किया' },
  faq: { en: 'Questions', hi: 'प्रश्न' },
  related: { en: 'Related tests and lessons', hi: 'संबंधित टेस्ट और पाठ' },
  home: { en: 'Home', hi: 'होम' },
  history: { en: 'Your recent tests', hi: 'आपके हाल के टेस्ट' },
  historyEmpty: { en: 'Your results stay in this browser until you sign in.', hi: 'साइन इन करने तक आपके परिणाम इसी ब्राउज़र में रहते हैं।' },
  streak: { en: 'Day streak', hi: 'लगातार दिन' },
  best: { en: 'Best', hi: 'सर्वश्रेष्ठ' },
} as const;

export type HindiStringId = keyof typeof STRINGS;

export function t(id: HindiStringId, locale: HindiUiLocale): string {
  return STRINGS[id][locale];
}

export function useHindiLocale(): { locale: HindiUiLocale; tr: (id: HindiStringId) => string; pathname: string } {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  return { locale, tr: (id) => t(id, locale), pathname };
}

/** Numbers in the interface: Latin digits in both languages (as exam result sheets print them). */
const NUMBER_FORMATS = new Map<number, Intl.NumberFormat>();

/** Speed with one decimal. 24.96 is "24.9", never "25.0": every pass mark is a whole number, and it was not reached. */
export function formatSpeed(value: number): string {
  const text = value.toFixed(1);
  return formatNumber(text.endsWith('.0') && Number(text) > value ? Number(text) - 0.1 : value, 1);
}

/** Indian digit grouping; formatters are cached because toLocaleString builds a new one on every call. */
export function formatNumber(value: number, digits = 0): string {
  let format = NUMBER_FORMATS.get(digits);
  if (!format) {
    format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits });
    NUMBER_FORMATS.set(digits, format);
  }
  return format.format(value);
}
