import type { Lang } from './head'

/** Takes the form and mails it. Its code lies in the project folder sparow-suite/message/server, not in this repository. */
export const DESK = 'https://sparowtechsolutions.com/message.php'

const en = {
  about: 'What is it about?',
  problem: 'A problem', idea: 'An idea',
  problemText: 'What went wrong?', problemHint: 'What did you do, and what happened instead of what you expected?',
  ideaText: 'What should we improve?', ideaHint: 'What would you like to do here that is missing or too slow today?',
  text: 'Your message',
  page: 'Which page was it on?', optional: 'optional',
  pictures: 'Pictures', picturesHint: 'Up to 3. A screenshot shows a problem best. Cover private details first.',
  add: 'Add a picture', or: 'or paste or drop one here', remove: 'Remove picture',
  name: 'Your name', email: 'Your email', emailWhy: 'only if you want an answer',
  sent: 'With your message we get the name of your browser and the size of your screen, to find a fault faster. Nothing you made or saved on this site is sent.',
  send: 'Send', sending: 'Sending…',
  done: 'Thank you, your message has reached us.', willAnswer: 'We will answer by email.', noAnswer: 'You left no email address, so we cannot answer, but we will read it.', again: 'Write another message',
  short: 'Please write a little more, at least 10 letters.', badMail: 'Please check your email address.',
  badPicture: 'This picture cannot be opened. Please use a JPG, PNG or WebP file.', tooMany: 'You can send up to 3 pictures.',
  wait: 'You have sent several messages. Please try again in an hour, or write to', failed: 'Your message was not sent. It is still here, so you can try again, or write to',
}
const hi: typeof en = {
  about: 'किस बारे में लिखना है?',
  problem: 'समस्या', idea: 'सुझाव',
  problemText: 'क्या गड़बड़ हुई?', problemHint: 'आपने क्या किया, क्या होना चाहिए था और क्या हुआ?',
  ideaText: 'हम क्या बेहतर करें?', ideaHint: 'ऐसा क्या है जो आप यहाँ करना चाहते हैं, पर अभी नहीं होता या देर लगती है?',
  text: 'आपका संदेश',
  page: 'किस पन्ने पर हुआ?', optional: 'ज़रूरी नहीं',
  pictures: 'तस्वीरें', picturesHint: 'ज़्यादा से ज़्यादा 3। स्क्रीनशॉट से समस्या सबसे जल्दी समझ आती है। निजी जानकारी पहले ढक दें।',
  add: 'तस्वीर जोड़ें', or: 'या यहाँ पेस्ट करें या खींचकर छोड़ें', remove: 'तस्वीर हटाएँ',
  name: 'आपका नाम', email: 'आपका ईमेल', emailWhy: 'सिर्फ़ जवाब चाहिए तो',
  sent: 'संदेश के साथ आपके ब्राउज़र का नाम और स्क्रीन का आकार भी आता है, ताकि गड़बड़ी जल्दी मिले। इस साइट पर आपने जो बनाया या सहेजा है, वह नहीं भेजा जाता।',
  send: 'भेजें', sending: 'भेज रहे हैं…',
  done: 'धन्यवाद, आपका संदेश हमें मिल गया।', willAnswer: 'हम ईमेल से जवाब देंगे।', noAnswer: 'आपने ईमेल नहीं दिया, इसलिए जवाब नहीं दे पाएँगे, पर हम इसे पढ़ेंगे।', again: 'एक और संदेश लिखें',
  short: 'थोड़ा और लिखें, कम से कम 10 अक्षर।', badMail: 'अपना ईमेल पता जाँच लें।',
  badPicture: 'यह तस्वीर नहीं खुली। JPG, PNG या WebP फ़ाइल चुनें।', tooMany: 'ज़्यादा से ज़्यादा 3 तस्वीरें भेज सकते हैं।',
  wait: 'आप कई संदेश भेज चुके हैं। एक घंटे बाद फिर कोशिश करें, या यहाँ लिखें:', failed: 'संदेश नहीं गया। वह यहीं है, इसलिए दोबारा भेज सकते हैं, या यहाँ लिखें:',
}
export const words: Record<Lang, typeof en> = { en, hi }
