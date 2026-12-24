# Good first issues

Real gaps found while reviewing the project in December 2026. None has been opened as an issue yet. Pick one, open an issue to say you are working on it, and ask if anything is unclear.

## 1. Practice packs for more languages
**Small.** Only English, Hindi and Gujarati have an example pack.
- **Files:** `examples/practice-packs/`
- **Done when:** a pack in your language, with 3 to 5 passages you wrote yourself, is in the folder and works in Custom practice.
- **Test:** `npm run test:run -- practice-pack` checks new files by itself.

## 2. Correct the wording of a language list
**Small.** The word lists were put together by one person and need native speakers.
- **Files:** `src/lib/content-packs.ts`
- **Done when:** wrong or odd words are replaced, and the pull request explains each change.
- **Test:** `npm run test:run -- content-packs`

## 3. A Gujarati word list in Gujarati script
**Medium.** `gu` currently opens the list in Latin letters.
- **Files:** `src/lib/content-packs.ts`, its test, and the `script` font choice in the same file
- **Done when:** Gujarati script can be chosen, the Latin list keeps its own ID so saved results still match, and the text shows in a suitable font.
- **Tests:** the list has only Gujarati letters, and `gu` and `gu-Latn` open different lists.

## 4. Run the package tests with React 19
**Small.** The package allows React 18 or newer, but only 18 is tested.
- **Files:** `scripts/test-toolkit.mjs`
- **Done when:** the example is built and tested with both versions.

## 5. Split the browser tests
**Medium.** They run one after another for about 45 minutes.
- **Files:** `.github/workflows/ci.yml`
- **Done when:** each browser runs in its own job, every test still runs once, and failure reports are still uploaded.

## 6. Interface translation, one page at a time
**Medium.** Only the Studio page uses the translation file.
- **Files:** `src/i18n/messages.ts` and one page, for example `src/pages/Offline.tsx`
- **Done when:** that page has no fixed English text and changes with the language setting in Studio.
- **Test:** `npm run test:run -- messages` fails if a language lacks a message.

## 7. Screen reader notes
**Small, no code.** Nobody has written down how a typing test sounds with NVDA, VoiceOver or TalkBack.
- **Done when:** an accessibility issue describes the steps, what was announced, and what was missing or too much.
