# Blog

Articles live as Markdown files in `content/blog`. Drafts wait in `drafts/`, approved articles stand in `posts/`. This repository is public, so Git ignores `drafts/`: a text nobody has approved must not be readable on GitHub either. Share drafts with the reviewer another way. Until the first article is approved the site has no blog at all: no page, no footer link and no sitemap entry.

## From idea to reader

1. **Topic.** `content/blog/topics.json` lists what to write next: one search phrase, the angle, the figures to measure, our pages to link and the sources with what they say.
2. **Draft.** `npm run blog -- write` asks Claude for one draft, or a person writes the file by hand with `npm run blog -- brief` as a guide.
3. **Checks.** `npm run blog -- check` looks for thin text, missing sources, dead links, copied wording, two pages for one phrase, keyword stuffing and promises. It types every key table in our own engine. It also lists each sentence with a number.
4. **Review.** A person reads the draft as a page: `BLOG_PREVIEW=true npm run dev`, then open `/blog`. They compare the listed sentences with the facts and sources. The checks cannot tell whether a claim is true.
5. **Approval.** `npm run blog -- approve <slug> --by <name>` moves the file to `posts/` with a fingerprint of its text. If anyone changes the text later, the build stops until it is approved again.
6. **Release.** The article reaches readers when that change is merged and the site is deployed. No command here does either.

Run `npm run blog -- help` for every command, including `unpublish`.

An automated tool must never run `approve` without a person's clear yes to that article.

## The writer

`write` is off by default. It needs the package `@anthropic-ai/sdk`, which this project does not include, and `ANTHROPIC_API_KEY` in the environment, and it costs money for each draft. The project owner decides on all three. Without them, drafts are written by hand or in a Claude session from `npm run blog -- brief`. The writer uses only measured figures and the listed sources, gets one chance to repair what the checks refuse, and can only write into `drafts/`. It writes nothing while four drafts wait or when the last one is less than six days old. Google treats many pages made without added value as [scaled content abuse](https://developers.google.com/search/docs/essentials/spam-policies#scaled-content), so a slow pace is the point.

Nothing runs on a schedule. To repeat it, let a scheduler run `npm run blog -- write` and send the file to the reviewer, not to this repository.

## Choosing topics

Write only where we have something of our own: a measurement, a key table, a worked example. When Search Console has numbers, export Performance, Queries, and run `npm run blog -- topics --from-gsc Queries.csv`. It shows the phrases on positions 8 to 30, where a better answer can help most.

Measured figures come from `scripts/blog/facts.ts`. `npm run blog -- facts` measures them again.

## What an article may contain

`##` and `###` headings, paragraphs, lists, tables, **bold**, keys in backticks, links to `https://` or to our own paths, and bar charts:

````
```bars Key presses per word
InScript | 5.23 | 5.23
Remington GAIL | 5.39 | 5.39
```
````

HTML is shown as text, so a draft cannot bring a script onto the page.

## Using it for another site

`build/blog/markdown.mjs`, `store.mjs` and `review.mjs` need nothing but Node. A sister site needs its own `content/blog` folder, facts and page design.
