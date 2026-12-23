# Practice packs

A practice pack is a small JSON file of passages. A teacher can write one in a text editor, share it by email or on a USB stick, and students can open it without an account.

## Open one

Choose **Custom** on the typing test, then **Open a pack**. The file is read on your device and not uploaded. **Save as a pack** turns the passage in the box into a file you can share.

## Write one

Copy [english-classroom.json](../examples/practice-packs/english-classroom.json) and change the text. There are also [Hindi](../examples/practice-packs/hindi-basics.json) and [Gujarati](../examples/practice-packs/gujarati-basics.json) packs.

```json
{
  "format": "sparowtype-practice-pack",
  "version": 1,
  "title": "Week 1",
  "language": "en",
  "author": "Ms. Shah",
  "license": "CC0-1.0",
  "passages": [
    { "id": "day-1", "title": "Day 1", "text": "calm hands type well" }
  ]
}
```

| Field | Rule |
| --- | --- |
| `format`, `version` | Exactly as shown |
| `title` | Up to 200 characters |
| `language` | A language tag, such as `en`, `hi` or `gu` |
| `author`, `license` | Optional |
| `passages` | 1 to 200. Each needs a different `id`, a `title` and a `text` of up to 10,000 characters. |

The whole file can be up to 1 MB. Save it as UTF-8. If something is wrong, the app says which passage to fix. Extra fields are ignored and are not kept when the pack is saved again.

Leave student names out of packs. Only share text you wrote or are allowed to share.

## Use packs in your own app

```ts
import { createTypingSession, parsePracticePack } from '@sparowtype/core';

const pack = parsePracticePack(await file.text());
const session = createTypingSession({ text: pack.passages[0].text, language: pack.language });
```

Passages are plain text. Show them as text and never as HTML.
