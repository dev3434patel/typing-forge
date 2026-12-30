export const english = {
  test: 'Test', learn: 'Learn', lessons: 'Lessons', race: 'Race', games: 'Games', stats: 'Stats', rankings: 'Rankings', keyboardLab: 'Keyboard Lab', hindi: 'Hindi',
  studio: 'Practice studio', studioIntro: 'Tune the space around your practice. Your typing rules stay the same.',
  language: 'Language of the menus', themes: 'Themes', localTheme: 'Paste a saved theme', importTheme: 'Use this theme', exportTheme: 'Save my theme as a file',
  font: 'Your own font for the text', fontHelp: 'WOFF2 only, up to 200 KB. It stays in this browser and is never uploaded.', removeFont: 'Use the normal font again',
  keycaps: 'Keyboard appearance', classic: 'Classic', flat: 'Flat', outline: 'Outline', ripple: 'Key press feedback',
  clear: 'Undo all choices on this page', saved: 'Saved on this device.', memory: 'Works until you close this page. This browser does not let the site save anything.',
  preview: 'The quick brown fox finds a calmer rhythm.', count: '{count, plural, one {# theme} other {# themes}}',
} as const;
export type MessageId = keyof typeof english;
export const hindi: Record<MessageId, string> = {
  test: 'टेस्ट', learn: 'अभ्यास', lessons: 'पाठ', race: 'रेस', games: 'खेल', stats: 'आँकड़े', rankings: 'रैंकिंग', keyboardLab: 'कीबोर्ड लैब', hindi: 'हिंदी',
  studio: 'अभ्यास स्टूडियो', studioIntro: 'अपने अभ्यास की जगह अपने अनुसार बनाएँ। टाइपिंग के नियम वही रहेंगे।',
  language: 'मेन्यू की भाषा', themes: 'थीम', localTheme: 'सहेजी हुई थीम चिपकाएँ', importTheme: 'यही थीम लगाएँ', exportTheme: 'मेरी थीम फ़ाइल में सहेजें',
  font: 'पाठ के लिए अपना फ़ॉन्ट', fontHelp: 'केवल WOFF2, ज़्यादा से ज़्यादा 200 KB। फ़ॉन्ट इसी ब्राउज़र में रहता है, कहीं अपलोड नहीं होता।', removeFont: 'फिर से सामान्य फ़ॉन्ट लगाएँ',
  keycaps: 'कीबोर्ड का रूप', classic: 'क्लासिक', flat: 'समतल', outline: 'आउटलाइन', ripple: 'कुंजी दबाने का संकेत',
  clear: 'इस पेज के सारे बदलाव हटाएँ', saved: 'इसी डिवाइस पर सहेजा गया।', memory: 'पेज बंद करने तक रहेगा। यह ब्राउज़र साइट को कुछ सहेजने नहीं देता।',
  preview: 'धीरे और सही अभ्यास से टाइपिंग की लय बनाएँ।', count: '{count, plural, one {# थीम} other {# थीम}}',
};
