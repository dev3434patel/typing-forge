# Indic typing tests

Hindi, Gujarati, Marathi and seven more Indian languages, typed on physical keys with no operating-system
keyboard installed. The code lives in `src/domain/indic/` (pure TypeScript) and `src/components/indic/` +
`src/pages/IndicTypingTest.tsx` (UI). It is separate from the English typing-core contract: nothing here
changes English WPM, accuracy or saved history.

## Routes

| Route | Language | Layout | Preset |
|---|---|---|---|
| `/hindi-typing-test` | Hindi | Remington GAIL | 10-minute practice |
| `/mangal-typing-test` | Hindi | InScript (Mangal) | 10-minute practice |
| `/remington-gail-typing-test` | Hindi | Remington GAIL | 10-minute practice |
| `/krutidev-typing-test` | Hindi | Kruti Dev keystrokes | 10-minute practice |
| `/cpct-typing-test` | Hindi | Remington GAIL | CPCT |
| `/ssc-chsl-hindi-typing-test` | Hindi | InScript | SSC CHSL |
| `/gujarati-typing-test` | Gujarati | InScript | 5-minute practice |
| `/marathi-typing-test` | Marathi | InScript | 5-minute practice |
| `/indian-language-typing-test` | all, switchable | InScript | 5-minute practice |

Each route has an entry in `src/lib/seo-routes.json`, so the build writes its own static page, title,
description, JSON-LD and FAQ. Add new routes to `INDIC_ROUTES` (`src/components/indic/indic-routes.ts`),
`src/App.tsx`, `public/sw.js` and `seo-routes.json`.

## Engine

- Input is read from `KeyboardEvent.code`, so the computer stays on English (US).
- InScript layouts map one key to one output, in Unicode logical order.
- Remington GAIL and Kruti Dev use typewriter order, per Microsoft's Hindi Indic Input 3 guide: the short-i
  matra (ि, key F) is typed before its consonant or conjunct and placed after it; the reph (र्, Shift+Z) is
  typed after its consonant or conjunct and placed before it. A half letter followed by A or K becomes the full
  letter.
- A halant typed after a placed short-i reopens the conjunct (ि द ् ध → द्धि). A space or sign while a half
  letter is waiting leaves the short-i where it was typed, as a typewriter would.
- Backspace removes one code point, as Windows Indic input does.
- Kruti Dev 010 and DevLys 010 have their own legacy engine with Alt + numpad codes; Remington CBI and
  DevLys are beta. Kruti Dev font files are never shipped. See `docs/hindi-layouts.md`.

## Scoring

`src/domain/indic/scoring.ts` follows the SSC "Revised guidelines for evaluation of typing test/DEST scripts":
full mistakes for a word left out, a wrong word, an extra or repeated word and an incomplete word; half
mistakes for spacing and punctuation slips; at most one full mistake per passage word. The untyped rest of the
passage is not counted. Practice rules ignore a last word cut off by the timer.

- Net WPM = (words typed − mistakes) ÷ minutes
- Gross WPM = words typed ÷ minutes
- KDPH = key depressions per hour, counted from the submitted text (characters, one space between words), the
  way an examiner counts a typed script; typing and deleting does not raise it. All physical key presses,
  backspace included, are shown separately and never used to pass
- Error % = mistakes × 100 ÷ passage words reached

Key-depression presets (SSC CHSL, SSC DEST) also apply the published error cut-off, so speed alone cannot
pass: 7% for the typing test and 5% for DEST (unreserved; other categories have had 10% and 7%).

## Exam presets

`src/domain/indic/presets.ts`. Each preset stores its duration, pass metric and mark, backspace rule,
highlighting, rule set and source, and the UI tells candidates to check their notification. Add a preset by
appending to `EXAM_PRESETS`; `presets.test.ts` checks that every preset names a source.

## Adding a language

1. Add the InScript map to `layouts/inscript-data.ts` (generated from the Keyman `basic_kbdin*` keyboard).
2. Register the layout and language in `layouts/index.ts`.
3. Add original paragraphs in `passages/` (CC0). `layouts.test.ts` fails if any character cannot be typed on
   the layout or if replaying the keystrokes does not reproduce the paragraph exactly.
4. Optional: a dedicated route and SEO entry.

## Sources

- InScript maps: Keyman basic keyboards (MIT, SIL International).
- Remington GAIL map: Keyman "Remington GAIL (SIL)" 1.1.2 (MIT, SIL Global).
- Typing order: Microsoft Hindi Indic Input 3 user guide (Remington GAIL and CBI sections).
- Mistake rules: Staff Selection Commission, revised typing/DEST evaluation guidelines.
- Presets: SSC CHSL notice (30 WPM ≈ 9,000 KDPH, 10 minutes), CPCT rule book (15 minutes, 20 NWPM = 50%),
  RRB NTPC, UPSSSC and High Court notices.

## Hindi

Hindi routes now use the exam UI in `src/pages/hindi/` and `src/components/hindi/`. See
`docs/hindi-layouts.md`, `docs/scoring.md`, `docs/presets.md`, `docs/content.md` and
`docs/hindi-upgrade-report.md`.

## Not yet built

Native-editor review of the beta languages' passages, and lessons for languages other than Hindi.
