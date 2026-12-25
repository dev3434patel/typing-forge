import type { Hello, Step } from './words'

/** The bar at the foot of a phone screen. The card sits above it. There is none here. */
export const bar: string = ''

export const hello: Hello = {
  en: ['New to SparowTyping?', 'Test your typing speed and get faster, with no account. In one minute we show you what each part does.'],
  hi: ['SparowTyping पर पहली बार?', 'बिना खाता बनाए अपनी टाइपिंग स्पीड जाँचिए और बढ़ाइए। एक मिनट में देखिए कि कौन सा हिस्सा क्या करता है।'],
}

export const steps: Step[] = [
  { on: '.practice-shell .typing-stage', en: ['Type these words', 'The clock starts with your first key. Wrong letters are marked, and Backspace corrects them.'], hi: ['ये शब्द टाइप कीजिए', 'पहली कुंजी दबाते ही समय शुरू होता है। ग़लत अक्षर अलग दिखते हैं, Backspace से सुधारिए।'] },
  { on: '.test-toolbar > :first-child', side: 'bottom', en: ['Choose your test', 'Type against the clock, a number of words, a quote, code or your own text.'], hi: ['अपना टेस्ट चुनिए', 'समय के हिसाब से, शब्दों की गिनती से, उद्धरण, कोड या अपना लेख टाइप कीजिए।'] },
  { on: '.test-toolbar-options', side: 'bottom', en: ['Language and level', 'Type in English or an Indian language, with normal or hard words.'], hi: ['भाषा और स्तर', 'अंग्रेज़ी या किसी भारतीय भाषा में टाइप कीजिए, सामान्य या कठिन शब्दों के साथ।'] },
  { on: '.practice-shell .typing-hud', side: 'bottom', en: ['Your speed', 'Time, words per minute and accuracy while you type. The full result comes at the end.'], hi: ['आपकी स्पीड', 'टाइप करते समय बाक़ी समय, शब्द प्रति मिनट और शुद्धता दिखती है। पूरा नतीजा अंत में आता है।'] },
  { on: '[data-testid=live-keyboard-board]', side: 'top', en: ['The keyboard helps you', 'The next key and the finger for it are marked, so you need not look down.'], hi: ['कीबोर्ड मदद करता है', 'अगली कुंजी और उसकी उँगली दिखाई जाती है, इसलिए नीचे देखने की ज़रूरत नहीं।'] },
  { on: ['.forge-mobile-navigation', '.forge-main-navigation'], side: 'bottom', en: ['Lessons, games and races', 'Learn touch typing step by step, play, race against others and see your progress.'], hi: ['पाठ, खेल और रेस', 'बिना देखे टाइप करना सीखिए, खेलिए, दूसरों से रेस कीजिए और अपनी प्रगति देखिए।'] },
]
