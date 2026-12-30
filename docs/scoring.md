# Hindi test scoring

Hindi results are scored by `src/domain/indic/scoring.ts`. English scoring (`src/lib/typing-core`) is a separate
contract and is not touched by anything here.

## Rule sets are data

Each rule set is a JSON file in `rules/` and is loaded by `ruleSetFromJson`.

| Rule set | Used for | Full mistakes | Half mistakes | Last word cut off by the timer |
|---|---|---|---|---|
| `ssc-2022` | Exam presets | omission, substitution, addition, repetition, incomplete | spacing, punctuation, transposition | scored |
| `practice` | Practice tests | as SSC | as SSC | ignored |
| `strict-full` | Notices with no half mistakes | every kind | none | scored |

Fields: `full_mistakes`, `half_mistakes`, `max_one_full_mistake_per_word`, `score_trailing_partial_word`,
`untyped_tail_counts`, `error_percent_base`, `not_applicable` (with reasons), `source`, `source_url`, `checked`
and `examples`. Every example is a test (`rule-examples.test.ts`), so a rule set cannot drift from its examples.

`ssc-2022` follows the Staff Selection Commission's "Revised guidelines for evaluation of typing test/DEST
scripts". The PDF could not be opened from the build machine; the wording was checked against a site that
quotes it (`checked_via` in the file). **Check it against the PDF before relying on it.**

## Alignment

The typed text is aligned with the passage word by word using dynamic programming (`alignWords`), so one
skipped word is one omission, not a cascade of wrong words. Each passage word gets at most one full mistake.
The untyped rest of the passage is not counted.

## Formulas

These strings are shown in the result screen's formula popovers (`FORMULAS` in `analysis.ts`).

- **Gross WPM** = words typed ÷ minutes.
- **Net WPM** = (words typed − mistakes) ÷ minutes, where mistakes = full + half ÷ 2.
- **Accuracy** = (words typed − mistakes) ÷ words typed × 100.
- **Error %** = (full + half ÷ 2) × 100 ÷ passage words attempted.
- **KDPH** = keys the submitted text takes on the chosen layout, spaces included (`submittedKeys` in `inverse.ts`) ÷
  minutes × 60. Without Backspace it equals the key counter. Deleting text does not raise it. Saved results keep their
  number. Physical key presses, Backspace included, are shown separately and never used to pass.

## Pass verdict

`judge(preset, score)` compares the preset's `pass_metric` (`netWpm`, `grossWpm`, `kdph` or `rrb`) with its
`pass_threshold`. Presets with `max_error_percent` also fail above that error rate, so speed alone cannot pass.
CPCT also shows its published score band.

`rrb` is the railway rule (`railwaySpeed`): (words typed − 10 × mistakes beyond 5% of them) ÷ minutes. It decides pass
or fail only; saved speed and accuracy do not change. Take it back by setting `pass_metric` to `netWpm` in
`presets/rrb-ntpc-hindi.json` and changing the text of that page.

## Explanations

`errorPatterns` and `explainDiff` (`analysis.ts`) name the Devanagari slip behind a wrong word: short i, other
matra, halant, nukta, nasal sign, reph or a different letter. `analyseResult` builds the key heatmap from the
layout's keystroke plan of each wrong word.

## Parity with PHP

Certificate eligibility and leaderboard checks run in both TypeScript (`certificate-rules.ts`) and PHP
(`backend/src/HindiRules.php`) and read the same fixture, `backend/tests/fixtures/hindi-eligibility.json`
(`npm run test:hindi-php`).
