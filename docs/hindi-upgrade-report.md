# Hindi typing upgrade: report

Branch `claude/project-thread-ghsdxz`, stacked on PR 24 (`agent/indic-typing-tests`). Checked 22 December 2026.
The plan is in `docs/hindi-upgrade-plan.md`; the layout, scoring, preset and content guides are
`docs/hindi-layouts.md`, `docs/scoring.md`, `docs/presets.md` and `docs/content.md`.

## What a candidate gets

- **Test** on 8 routes (`/hindi-typing-test`, `/remington-gail-typing-test`, `/krutidev-typing-test`,
  `/mangal-typing-test`, `/inscript-hindi-typing-test`, `/cpct-typing-test`, `/ssc-chsl-hindi-typing-test`,
  `/rrb-ntpc-hindi-typing-test`), each in English and under `/hi/` in Hindi. Setup takes three steps (exam,
  layout, passage), then a one-word layout check that spots a wrong layout, then an exam console modelled on
  exam software: candidate bar, timer, passage and typing panes, and a confirm step before submitting.
- **Result** with the pass verdict, 8 metrics with their formulas, a word-by-word diff in which every mistake is
  explained, a key heatmap, Devanagari error patterns, a drill of the missed words, a share image, the weekly
  leaderboard and a certificate link.
- **Tutor** (`/hindi-typing`): a 10-lesson path by physical keys, next key and finger guide, weak-key drills,
  spaced review of missed words, and "How do I type this?" for any Hindi text.
- **Keyboard chart** (`/hindi-keyboard-chart`): printable charts for all layouts, finger legend, typewriter
  rules and the Kruti Dev Alt-code table.
- **Certificate** (`/hindi-typing-certificate`): a PDF and PNG made in the browser with a QR code that opens
  `/verify/<id>`. Without the PHP backend it offers an unverified copy.
- **Pro** from the entitlement table: custom test length, own passage, spaced review, weak-key drills, full
  history and CSV export. `/hindi-admin` grants and revokes Pro and builds exam presets.

| Setup (1440 px) | Exam console | Result |
|---|---|---|
| ![Setup](images/hindi/setup-1440.jpg) | ![Exam](images/hindi/d1440-exam.jpg) | ![Result](images/hindi/d1440-result.jpg) |

| Phone (390 px) | Tutor | Chart |
|---|---|---|
| ![Phone exam](images/hindi/m390-exam.jpg) | ![Tutor](images/hindi/tutor.jpg) | ![Chart](images/hindi/chart-top.jpg) |

| Certificate | Verify page | Hindi result | Admin |
|---|---|---|---|
| ![Certificate](images/hindi/cert-canvas.jpg) | ![Verify](images/hindi/verify.jpg) | ![Hindi](images/hindi/hi-result-top.jpg) | ![Admin](images/hindi/admin-top.jpg) |

## Corpus results

| Layout | Golden cases | Result |
|---|---|---|
| Remington GAIL | 1,955 | all pass |
| Remington CBI (beta) | 1,955 | all pass |
| InScript | 1,859 | all pass |
| Kruti Dev 010 | 1,938 | all pass |
| DevLys 010 (beta) | 1,938 | all pass |

Each file in `tests/golden/` has key, shift and AltGr keys, matras, conjuncts, short-i clusters, reph, nukta,
backspace, punctuation and numerals, Alt codes, and words from the frequency list. Key cases come from the
published key maps and the Kruti Dev chart. Word cases check that the planner and the engine agree, so they
catch regressions, not a wrong source chart. The 50-passage round trip passes on all five layouts.

## Checks

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx eslint .` | clean |
| Vitest (`src`) | 127 files, 3,977 tests pass, 4 skipped |
| `npm run test:hindi-php` | pass, 112 checks (SQLite smoke) |
| `npm run check:bundle` | pass: initial practice 179,002 B gzip (limit 200,000), largest feature chunk 108,535 B |
| Playwright `e2e/indic-typing.spec.ts` (Chromium) | 12 pass: layout check, typewriter order, Kruti Dev Alt code, Gujarati, RRB backspace off, paste blocked, result, `/hi/` page, tutor, certificate fallback, axe at 390 and 1440 px |
| Certificate PDF | parses with pypdf (A4, title, link); the QR on the certificate decodes to the verify URL |
| Static build with a site URL | `/hi/` pages have `lang="hi"`, hreflang en/hi/x-default and full content; `sitemap.xml` 45 URLs, `sitemap-hi.xml` 11 URLs |

## Lighthouse

Lighthouse 12, mobile, simulated throttling, production build on `vite preview`. Scores out of 100.

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| `/hindi-typing-test` | 76 | 100 | 96 | 100 | 4.1 s | 410 ms | 0 |
| `/hi/cpct-typing-test` | 77 | 100 | 96 | 100 | 4.3 s | 350 ms | 0 |
| `/hindi-typing` | 74 | 100 | 96 | 100 | 3.3 s | 750 ms | 0 |
| `/typing-test` (English, for comparison) | 98 | 100 | 96 | 100 | 2.1 s | 50 ms | 0 |

Best practices loses 4 points on every page, English included, because the ad script's host is blocked in the
test machine. The Hindi pages render a much larger React tree after the route chunk loads; the static HTML
already carries the full copy for search engines. Making the hero render without waiting for the route chunk is
the next performance step.

## Sources

- Remington GAIL key map: Keyman "Remington GAIL (SIL)" 1.1.2 (MIT). Typing order: Microsoft Hindi Indic
  Input 3 user guide.
- InScript: Keyman `basic_kbdinhin` (MIT), checked against the BIS InScript layout.
- Kruti Dev 010: printed key and Alt-code chart, cross-checked with three MIT converters
  (`LICENSES/krutidev-reference-converters-MIT.txt`).
- SSC rules: "Revised guidelines for evaluation of typing test/DEST scripts", wording checked through a page
  that quotes it.
- Presets: SSC CHSL and DEO notices, CPCT rule book, RRB NTPC, UPSSSC and High Court notices (`source` in each
  file).
- Fonts: Noto Sans Devanagari and Noto Serif Devanagari (SIL OFL), self-hosted.

## Known gaps

1. **Remington CBI and DevLys 010 are beta.** No text source lists their differences from GAIL and Kruti Dev.
   A person needs to check them against Microsoft Indic Input 3 and the DevLys font.
2. **SSC rule text** was checked through a page quoting the SSC PDF, because the PDF host was unreachable.
3. **The PHP backend has not run against MySQL.** The contract suite runs on SQLite. Run
   `backend/migrations/007_hindi_typing.sql` on a staging database before release.
4. **Certificate verification and the leaderboard need the PHP backend.** Frontend-only deploys offer an
   unverified certificate, and the leaderboard has no data.
5. **Free and Pro split is a default.** Which features are Pro, and the free history limit of 10, are product
   choices for Dev to confirm. There is no payment flow; Pro is granted on `/hindi-admin`.
6. **Hindi page performance** is 74 to 77 on mobile Lighthouse (see above).
7. **Exam numbers change.** Presets show their source and date; they need a review whenever a new
   notification comes out.
