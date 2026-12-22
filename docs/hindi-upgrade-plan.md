# Hindi typing upgrade: plan

The goal: an exam-accurate Hindi typing test and tutor on five layouts, with no paid APIs, no third-party
services and no runtime CDNs. English features stay as they are. Dev approved the plan phase by phase in
December 2026; the result is in `docs/hindi-upgrade-report.md`.

| Phase | Scope | Done when |
|---|---|---|
| 1. Engine | Remington GAIL, Remington CBI, InScript, Kruti Dev 010, DevLys 010; Alt codes; keystroke planner; golden corpus of at least 1,000 cases per layout; 50-passage round trip | Every golden case and round trip passes |
| 2. Scoring | SSC rule set as data, practice and strict rule sets, transposition, Devanagari error patterns, formulas | Rule-set examples run as tests |
| 3. Presets and content | Exam presets as JSON with sources, 300 original passages, word lists, landing copy in English and Hindi | Boundary tests pass for every preset |
| 4. Exam UI | Setup in three steps, layout check, exam console like the exam software, results with word diff and explanations, history | Full flow works at 390 and 1440 px in both languages |
| 5. Tutor | 10-lesson path, next key and finger guide, weak-key drills, spaced review, "How do I type this?", printable charts | Each lesson only uses keys learnt so far, on all layouts |
| 6. Certificate | PDF made in the browser with a QR code, `/verify/<id>`, weekly leaderboard with plausibility checks | The QR decodes to the verify URL; the PDF parses |
| 7. SEO | 11 pages in English and `/hi/` Hindi, static HTML, hreflang, `sitemap.xml` and `sitemap-hi.xml`, offline routes | The built pages carry full content and alternates |
| 8. Plans | Free and Pro from an entitlement table, admin grant screen, preset editor; no payment SDK | Pro features are hidden without an entitlement |
| 9. Release | e2e tests, accessibility, Lighthouse, docs, report, PR | One PR with evidence, stacked on PR 24 |

## Rules kept throughout

- English WPM, accuracy and saved history are unchanged.
- TypeScript and PHP logic stay in parity, with a shared fixture.
- Schema changes are additive migrations (`backend/migrations/007_hindi_typing.sql`).
- Kruti Dev and DevLys fonts are never shipped; only `local()` fonts the user already has.
- Guests' results stay on the device (IndexedDB and localStorage). Only results the user chooses to save leave it.
- The 3D intro never blocks a test or landing page.
- The Kruti Dev text converter lives in a separate private project, not in this repository.
