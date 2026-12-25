# Hindi content

All Hindi text is original SparowTyping writing, released as CC0-1.0. No passage is copied from an exam paper,
a newspaper or another typing site.

## Passages

`src/domain/indic/passages/bank/` holds 300 passages in five styles, 60 each: administrative, legal, general,
banking and current affairs. Each style has short, medium and long passages at difficulty 1 to 3.

- `model.ts`: types, `PASSAGE_COUNT`, `PASSAGE_STYLES`, `wordCount`, `wordsNeeded` and `pickPassages`.
- `lazy.ts`: loads one style's JSON on demand, so the test page does not download all 300 passages.
- `index.ts`: the whole bank, for tests and build scripts only.

When a test needs more words than one passage has (for example 15 minutes at a high speed), passages of the
same style are joined. Every passage must be typeable on all five layouts: `passage-roundtrip.test.ts`
plans and replays 50 of them and fails on any character a layout cannot type.

## Word lists

`src/domain/indic/words/`: `frequency.json` (1,500 common words), `conjuncts.json` (500 words with
conjuncts) and `administrative.json` (400 office words). The tutor builds its drills from these, and the
golden corpus takes its word cases from them.

## Landing pages

`src/domain/indic/landing/content.json` has the English and Hindi copy for 11 pages: the Hindi typing test,
the tutor, Kruti Dev, Mangal, Remington GAIL, InScript, CPCT, SSC CHSL, RRB NTPC, the certificate and the
keyboard chart. Each page has a Hindi version under `/hi/`.

After editing it, run `node scripts/sync-hindi-seo.mjs` to update `src/lib/seo-routes.json`. The build writes
a static HTML page for every route with the full copy, FAQ, breadcrumbs and JSON-LD, and with hreflang links
and both sitemaps when a site URL is set. `hindi-seo.test.ts` fails if the two files drift apart.

## Style

- Plain modern Hindi, as used in government notices, with the । full stop.
- No rare characters (ॐ, ऌ, ॠ, ॲ, ॉ) in passages.
- UI strings live in `src/components/hindi/i18n.ts` in English and Hindi; add both together.
