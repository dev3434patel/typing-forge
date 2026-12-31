# Changelog

Changes to the SparowTyping app, called SparowType until version 3.1.0. The library has [its own changelog](packages/core/CHANGELOG.md).
The format follows [Keep a Changelog](https://keepachangelog.com/). A version is out only when it is on the [releases page](https://github.com/dev3434patel/typing-forge/releases), which also has its date. 3.1.0 is the first one prepared this way. Before it, `package.json` said 3.0.0 from the third design of the app on, without a release. Work before December 2026 is described in the [archived README](docs/archive/root-reports/README_2026-11-11.md) and the Git history.

## Unreleased

### Changed
- SparowType is now SparowTyping, at [sparowtyping.com](https://sparowtyping.com/). Saved history, settings, practice packs and exports keep working, and `@sparowtype/core` keeps its name.
- Every page of the old address, www.darvikstore.in, redirects to the same page here. Visitors who practised there can bring their history along with one click.
- On a phone the words to type come first, the times are larger, and all other settings open with one button. They close when typing starts.
- The results show speed, accuracy and the keys to practise. Every other number is behind "More details".
- Without the PHP backend, rankings, the arena, friends, server classes and races against other people are no longer offered. The race page offers the bot, and old links lead to a page that works.
- Without the PHP backend, everything on the Hindi pages is open and free: own test length, own passage, review of missed words, weak-key drills, the full history and its CSV file. "Pro" labels appear only where a server gives Pro to accounts.
- The guide, the cookie choice and the question about the visit appear one at a time, stay small, and hide while a test runs.
- Ads leave the page a few seconds after typing starts and come back with the result.
- New share picture and a blue offline page, matching the site's colours.

### Added
- A practice certificate as a PDF or picture after a timed test of 60 seconds or more. It is made in the browser and the name is not stored.
- Links to the other Sparow tools at the foot of the page.
- A blog that stays hidden until a person approves its first article, and a draft writer with quality checks behind it. See [docs/BLOG.md](docs/BLOG.md).
- Sign-in through one shared Sparow account, switched off. It works with the PHP backend and on the web-only site, where it carries results, lessons and settings to other devices. See [docs/SHARED_ACCOUNT.md](docs/SHARED_ACCOUNT.md).
- A first-visit guide: a small card offers a walk over the typing test, in English and Hindi. It can be opened again with "Show me around" at the foot of every page.
- `npm run build:server` packs the web-only site for an Apache server.
- The Hindi lessons on the Learn page teach vowel signs. The first lesson already has ा, and each sign is measured on its own. The keyboard under the lesson shows the signs as keys and marks both parts of a letter such as मा. Letters a learner has already reached stay available.
- A Hard word level next to the language on the typing test, in all ten languages: longer words with double letters, accents and awkward finger movements. Its personal bests are separate from Normal.

### Fixed
- Race, stats, rankings and the other private pages have a title of their own instead of the home page's.
- The Hindi typing certificate works without the PHP backend. Before, its button always ended in an error there.
- The answers about typing speed no longer describe a formula the test does not use.
- A passage of one's own starts with its words on screen, also on a phone.
- A quick tap on Normal while the Hard words still load no longer ends on Hard.
- The Back button of the phone closes an open window, search or the settings instead of leaving the page. The Forward button leads on to the next page again after a window was used.
- With a phone held sideways, the touch keyboard no longer hides the words to type. The current line stays above the keyboard after the phone is turned and while typing, in the tests and in the lessons.
- The "An app update is ready" message no longer comes back on every reload. A new version installs by itself and is used from the next page load, without interrupting an open test.
- Screen readers can tell several ads on one page apart, the games have a main region, and the exam table on the Indian languages page scrolls with the keyboard.
- Pages without scripts link to the four games and the keyboard tester.
- Tab then Enter on the results opens the next test at the top of the page. Next test and Repeat passage moved to the top of the results, so Tab no longer jumps to the bottom.
- The next key no longer overlaps the note under the keyboard for Hindi and Arabic.
- Results stay in the history when the browser closes its database connection while the page is open. A result that could not be stored is stored with the next one.
- When the results screen cannot be loaded, speed and accuracy of the finished test stay on screen with a Try again button. Before, an error page took their place.
- A new test on the 1-minute and 3-minute pages stays on that page and keeps the touch keyboard open.
- The Hindi typing test says when its passage cannot be loaded and offers to try again. Its result page also works when the device is full.

## 3.1.0 - 2026-12-24

### Added
- Hindi typing tests with InScript, Remington and Kruti Dev keyboards, practice settings modeled on exams, a tutor, a keyboard chart and a practice certificate. On the public site the certificate is an unverified copy, because checking it online needs the account server. Remington CBI and DevLys 010 are beta. These are not official exam tests.
- Typing tests for Gujarati, Marathi and seven more Indian languages.
- MIT license.
- `@sparowtype/core`, the typing engine as a package, with a React hook and two tested examples.
- Practice packs: open and save passages as files in custom practice.
- Guides for contributors, issue forms and a check for broken documentation links.
- A link to the source code on the About page.

### Fixed
- The typing test and the lessons no longer count a half-typed Hindi or Gujarati letter as a mistake. English scoring and saved results are unchanged.
- The footer ad no longer pushes pages wider than a phone screen.
- An ad slot no longer resizes itself inside its own resize event, which made browser tests fail at random in WebKit.

### Security
- Vite updated to 7.3.8 for [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7), which affects the development server.

### Changed
- Side ads show from a screen width of 1024 pixels, and typing pages have a footer ad.
- Checks run once for each pull request instead of twice.

### Upgrading a self-hosted server
Back up the database, then apply `backend/migrations/007_hindi_typing.sql` before the new code goes live. It only adds tables. It has not been tried on a production database. Without it, the Hindi tests still work, but certificates cannot be verified and the Hindi leaderboard is off.
