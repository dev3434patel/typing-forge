# Hindi exam presets

An exam preset is a JSON file in `presets/` (`schema: 1`). `src/domain/indic/presets.ts` loads it with
`presetFromJson`, and `presetProblems` validates it. The admin page (`/hindi-admin`) has a form that builds and
checks a preset, then lets an admin download or copy the JSON to commit here.

## Current presets

| Preset | Minutes | Pass | Error cut-off | Backspace | Layouts |
|---|---|---|---|---|---|
| `ssc-chsl-hindi` | 10 | 9,000 KDPH | 7% | on | InScript, Remington GAIL, Remington CBI |
| `ssc-deo` | 15 | 8,000 KDPH | 5% | on | InScript, Remington GAIL, Remington CBI |
| `cpct-hindi` | 15 | 20 net WPM | none | on | Remington GAIL, InScript |
| `rrb-ntpc-hindi` | 10 | 25 WPM by the railway rule | none | off | Remington GAIL, Kruti Dev, InScript |
| `upsssc-hindi` | 5 | 25 net WPM | none | off | Kruti Dev, InScript |
| `high-court-hindi` | 10 | 30 net WPM | none | on | Remington GAIL, InScript, Kruti Dev, DevLys |

Numbers change between notifications. Every preset carries `source`, `source_url` and `last_verified`, and the
test screen tells candidates to check their own notification.

## Fields

| Field | Meaning |
|---|---|
| `id`, `name`, `name_hi`, `summary`, `summary_hi` | Identity and the English and Hindi labels |
| `languages`, `layouts` | Where the preset applies; the first layout is the default |
| `duration_minutes` | Test length |
| `pass_metric`, `pass_threshold` | `netWpm`, `grossWpm`, `kdph`, `rrb` or `none`, and the mark |
| `max_error_percent` | Optional error cut-off |
| `backspace_allowed` | Off makes Backspace do nothing, with a notice |
| `highlight_current_word`, `scroll` | How the passage pane behaves (`none`, `auto-line`, `smooth`) |
| `rule_set` | A rule set id from `rules/` (see `docs/scoring.md`) |
| `numerals` | `latin` or `devanagari` digits in the passage |
| `score_bands` | Optional bands, e.g. CPCT: `min` and `max` in whole words per minute; the open band on top has `above` |
| `compensatory_minutes`, `compensatory_note`, `error_allowance_note`, `english_equivalent` | Optional notes shown on the setup screen |
| `source`, `source_url`, `last_verified` | Evidence, required |

## Adding a preset

1. Build it on `/hindi-admin` or copy an existing file.
2. Save it as `presets/<id>.json` and add it to `PRESET_FILES` in `presets.ts`.
3. Run `npx vitest run src/domain/indic/__tests__/preset-boundaries.test.ts`: it checks every preset's fields
   and the pass boundary on each side of the mark.
4. Add a route in `src/components/hindi/landing.ts` (`HINDI_TEST_ROUTES`) if the exam needs its own page.
