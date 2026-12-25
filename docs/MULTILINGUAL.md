# Languages

## What works now

| | Languages |
| --- | --- |
| Built-in word lists | English, Spanish, French, German, Portuguese, Italian, Russian, Hindi, Arabic, Gujarati in Latin letters |
| Custom text and practice packs | Any language |
| [Indian language tests](INDIC_TYPING.md) with their own keyboards | Hindi, Gujarati, Marathi and seven more |
| Course and ranked tests | English |
| Right-to-left display | Arabic |

The Indian language tests are separate from the main typing test. They use rules modeled on exams and [score with their own documented rules](INDIC_TYPING.md#scoring), so their results are not comparable with the main test.

SparowTyping does not claim to match any official government exam.

## How text is compared

**One character is one grapheme**, which is what a reader sees as one letter. कि is one, and so are ક્ષ, é and 👩‍🏫. Speed divides characters by five in every language. That makes speeds comparable within one language, but **not between languages**, because one Hindi character can take several key presses.

**Different codes for the same letter are equal.** Text is converted to Unicode NFC, so ज़ typed as one code or two is the same. Code practice skips this and compares exactly.

**Input method editors.** Nothing is scored while text is being composed. The finished text counts as one step, so there is no speed for each key inside it.

**Letters built from several keys.** Without an input method editor, typing कि sends क first. The typing test, the lessons on the Learn page and `@sparowtype/core` wait for the finished letter, so correct typing scores 100%. A wrong key, or moving on without finishing the letter, still counts as a mistake. Taking back an unfinished letter does not. Hindi results saved before this change in December 2026 show a lower accuracy than was earned, so do not compare them with newer ones.

**Vowel signs in the Hindi lessons.** The Learn page teaches ा, ि and the other signs as keys of their own, starting in the first lesson. A finished letter such as दि counts as practice for द and for ि. The time for the letter is shared equally between them, because the time of each key inside it is not recorded. Results and speeds are not changed by this.

**Backspace** in Hindi or Gujarati often removes only the vowel sign. कि becomes क, and typing ि again completes it.

**Mixed text**, such as "मेरा computer नया है", needs no setting. Each character is compared by itself.

## Limits

- Browsers with older Unicode data can count some conjuncts, such as क्ष, as two characters. Results from a browser without `Intl.Segmenter` are marked as not comparable.
- PHP has its own Unicode tables. Shared rankings are therefore limited to English.
- A Hindi or Gujarati letter counts once it is complete. If time runs out in the middle of one, it is not counted. If you press Finish, it is scored as it stands. The clock starts with the first complete letter.

## Add a language

1. Add an entry to `CONTENT_PACKS` in `src/lib/content-packs.ts`: a language tag, name, script, direction, letters in the order to teach them, and words. Write the words yourself or use a source whose license allows it, and record it in [ATTRIBUTION.md](../LICENSES/ATTRIBUTION.md).
2. If the script needs a font, set it in the same file. Prefer fonts that systems already have, because web fonts for large scripts are slow to load.
3. Run `npm run test:run -- content-packs`.
4. Add difficult words to `src/toolkit/__tests__/core.test.ts`: joined letters, vowel signs and marks. Correct typing must score 100%, one key at a time and through an input method editor.
5. Ask a second person who writes the language to read it.

Only want to share passages? A [practice pack](CONTENT_PACKS.md) needs no code.
