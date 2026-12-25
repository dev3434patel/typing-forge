# Hindi layouts

SparowTyping types Hindi on five layouts from physical key positions (`KeyboardEvent.code`), so the candidate's
computer stays on English (US) and no Hindi keyboard or font needs installing. Sources, disagreements between
sources and the decisions taken are recorded in [`layouts/NOTES.md`](../layouts/NOTES.md); this page explains
how the layouts behave and where the code is.

| Layout | Family | Status | Key data |
|---|---|---|---|
| Remington GAIL | Typewriter (Unicode output) | Stable | `src/domain/indic/layouts/remington-gail.ts`, `layouts/remington-gail.json` |
| Remington CBI | Typewriter (Unicode output) | Beta | GAIL keys, CBI rules in `remington-gail.ts` |
| InScript (Mangal) | Logical order | Stable | `layouts/inscript-data.ts`, `layouts/inscript-hindi.json` |
| Kruti Dev 010 | Legacy font encoding | Stable | `layouts/legacy-layouts.ts`, `kruti/tables.ts`, `layouts/kruti-chart.ts` |
| DevLys 010 | Legacy font encoding | Beta | Kruti Dev keys (no text source lists DevLys slots) |

Every layout has a versioned JSON file in `layouts/` that the test suite compares with the engine data.

## How typing works

`src/domain/indic/engine.ts` is a pure state machine: `press(state, layout, key)` and
`backspace(state, layout)` return a new state, and `replay(layout, keys)` runs a whole key list.

- **InScript** maps one key to one output, in Unicode logical order.
- **Remington GAIL** follows Microsoft Hindi Indic Input 3 typewriter order. The short-i matra (ि, key F) is
  typed before its consonant or conjunct and placed after it. The reph (र्, Shift+Z) is typed after its
  syllable and placed before it. A half letter followed by ा becomes the full letter.
- **Remington CBI** uses GAIL's keys; ि is typed after its consonant. Marked beta until checked against
  Microsoft Indic Input 3 by a person.
- **Kruti Dev 010 and DevLys 010** keep an ASCII buffer, exactly as a Kruti Dev text box stores the font's
  characters, and show it converted to Unicode (`src/domain/indic/legacy.ts`). Backspace removes one legacy
  character, so `fd` (कि) + Backspace leaves a stray ि, as it does in a real Kruti Dev box.
- **Alt codes.** Kruti Dev and DevLys accept Alt + numpad codes: `Alt+0nnn` is a Windows-1252 slot, `Alt+nnn`
  a code page 437 slot. On the Unicode layouts, Alt + a decimal code point of 256 or more types that
  character (Alt+2406 = ०). The chart page lists the Kruti Dev Alt codes.

## Fonts

The UI shows Hindi in self-hosted Noto Sans Devanagari and Noto Serif Devanagari (SIL OFL, in
`public/fonts/`). Kruti Dev and DevLys font files are never shipped. A setting can show the typed text in a
Kruti Dev or DevLys font that is already installed on the candidate's computer, through CSS `local()` only.

## Keystroke planner

`src/domain/indic/inverse.ts` exports `planKeystrokes(layout, text)`, the inverse of the engine: the key
presses that type a given Unicode text, the characters it cannot type, and the key-depression count. The
tutor's "How do I type this?" helper, the golden corpus and the passage round trip use it.

## Tests

- `tests/golden/<layout>.json`: about 1,900 to 1,950 cases per layout (keys, shift and AltGr keys, matras,
  conjuncts, short-i clusters, reph, nukta, backspace, punctuation and numerals, Alt codes, and words from the
  frequency list). `golden.test.ts` replays every case. Regenerate with
  `GOLDEN_WRITE=1 npx vitest run src/domain/indic/__tests__/golden-generate.test.ts` and review the diff.
- `passage-roundtrip.test.ts`: 50 full passages (10 per style) are planned and replayed on every layout and
  must come back identical.
- `layout-json.test.ts`: engine data and the JSON files match.

## Adding or correcting a key

1. Change the engine data and the layout JSON in the same commit.
2. Add a golden case with its source (chart, notice or font).
3. Record any disagreement between sources in `layouts/NOTES.md`.
