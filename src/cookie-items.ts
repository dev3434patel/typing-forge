import type { CookieSite, Kept } from '@/cookies/types';
import { tour } from '@/cookies/common';
import { ADS_BUILD_ENABLED } from '@/lib/ads/build-flag';
import { SHARED_ACCOUNT, WEB_ACCOUNT } from '@/lib/shared-account';

const kept = (name: string, en: string, hi: string): Kept => ({ name, what: { en, hi } });

/** Everything that this site keeps in the browser. A new name in localStorage or IndexedDB belongs in here too. */
export const site: CookieSite = {
  name: 'SparowTyping',
  ads: ADS_BUILD_ENABLED,
  account: SHARED_ACCOUNT,
  work: [
    {
      ...kept('typingforge-sessions', 'Your results. With each one a replay of the typing, so that you can look at it again.', 'आपके नतीजे। हर नतीजे के साथ टाइपिंग का रीप्ले, ताकि आप उसे दोबारा देख सकें।'),
      until: { en: 'The replay 90 days, the result until you delete it', hi: 'रीप्ले 90 दिन, नतीजा आपके मिटाने तक' },
    },
    kept('sparowtype:keybr:*, typingforge:keybr:*', 'Which keys you know well, for the lessons', 'कौन सी कुंजियाँ आपको अच्छी आती हैं, पाठों के लिए'),
    kept('sparowtype-progression, sparowtype:progression*', 'Your rewards, quests and course', 'आपके इनाम, लक्ष्य और कोर्स'),
    kept('sparowtype.games.v2:*, sparowtype.signal-run.v1:*, sparowtype.arcade.v1:*', 'Your records in the games', 'गेम में आपके रिकॉर्ड'),
    kept('sparowtype-hindi, sparowtype.hindi.tutor.v1', 'Your Hindi results and lessons', 'आपके हिंदी के नतीजे और पाठ'),
    kept('sparowtype.indic-results.v1', 'Your results in other Indian languages', 'दूसरी भारतीय भाषाओं के आपके नतीजे'),
    kept('sparowtype.reminders.v1:*', 'Your practice reminder, if you switched one on', 'अभ्यास की याद, अगर आपने चालू की है'),
    ...(WEB_ACCOUNT ? [] : [{ ...kept('sparowtype_session', 'Your sign-in to this installation', 'इस साइट पर आपका साइन इन'), cookie: true }]),
    kept('sparowtype:classroom:v1:*, sparowtype:class-practice:v1:*', 'Classes that you keep on this device', 'कक्षाएँ जो आप इस डिवाइस पर रखते हैं'),
    kept('sparowtype.workspace-reset.v1:*, sparowtype.sessions-refilled.v1:*, typingforge:v3:*', 'That something was deleted or moved, so that all open pages know it', 'कि कुछ मिटाया या बदला गया, ताकि सभी खुले पेजों को पता रहे'),
    {
      ...kept('sparowtype-public-*', 'A copy of the pages, once you download the site for use without internet', 'पेजों की कॉपी, जब आप साइट को बिना इंटरनेट के लिए डाउनलोड करें'),
      until: { en: 'Until the site is updated or you remove it', hi: 'साइट के अपडेट होने या आपके हटाने तक' },
    },
  ],
  looks: [
    kept('typingforge:v3:*:preferences, sparowtype.start-theme', 'Theme, font, sounds and the other settings', 'थीम, फ़ॉन्ट, आवाज़ और बाकी सेटिंग'),
    kept('sparowtype.ui-locale.v1', 'The language of the menus', 'मेनू की भाषा'),
    kept('sparowtype.practice-style.v1:*', 'The kind of practice you chose last', 'आपने पिछली बार जो अभ्यास चुना'),
    kept('sparowtype.hindi.setup.v1, sparowtype.hindi.console.v1, sparowtype.hindi.tutor.layout, sparowtype.hindi.layout-checked.v1', 'Exam, keyboard and view in the Hindi tests', 'हिंदी टेस्ट में परीक्षा, कीबोर्ड और दिखावट'),
    kept('sparow-report:typing', 'How you arranged your report', 'आपने अपनी रिपोर्ट कैसे सजाई'),
    kept('sparowtype.season-banner.v1:*', 'The banner on your profile', 'आपकी प्रोफ़ाइल का बैनर'),
    kept('sparowtype.opening-animation.*, sparowtype.opening.preferences', 'Whether the opening film plays', 'शुरुआती फ़िल्म चले या नहीं'),
    tour,
  ],
  forget: /^(typingforge:v3:.*:preferences|sparowtype\.(start-theme|ui-locale\.v1|practice-style\.v1:.*|season-banner\.v1:.*|opening.*|hindi\.(setup\.v1|console\.v1|tutor\.layout|layout-checked\.v1))|sparow-report:typing|sparow-tour)$/,
};
