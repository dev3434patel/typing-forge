# @sparowtype/core

The typing engine behind [SparowType](https://www.darvikstore.in/): sessions, speed, accuracy, error tracking and replay.

- No runtime dependencies. Works in browsers and in Node 18 or newer.
- Counts whole characters, so é, 👩‍🏫, कि and ક્ષ are one each.
- Every result can be scored again from its recorded edits.
- Optional React hook and components.

This is version 0.1. The API can still change between minor versions.

## Install

When a version is [on npm](https://www.npmjs.com/package/@sparowtype/core), use `npm install @sparowtype/core`. Before the first one is there, build it from the repository and install the archive:

```sh
git clone https://github.com/dev3434patel/typing-forge.git
cd typing-forge
npm ci
npm run build:toolkit
npm pack ./packages/core
# in your project:
npm install /path/to/typing-forge/sparowtype-core-0.1.0.tgz
```

It ships as ES modules with TypeScript types. TypeScript needs `moduleResolution` set to `bundler`, `node16` or `nodenext`.

## Plain JavaScript

```ts
import { createTypingSession, editFromText, sessionStatistics, splitPendingCluster } from '@sparowtype/core';

const text = 'calm hands type well';
const session = createTypingSession({ text });

input.addEventListener('input', () => {
  const { committed } = splitPendingCluster(input.value, text);
  const edit = editFromText(session.currentText, committed);
  if (edit) session.input(edit);
  if (session.result) show(sessionStatistics(session.result));
});
```

`splitPendingCluster` matters for Hindi, Gujarati and similar scripts. Typing कि sends क first, and this waits for the finished letter instead of recording a mistake. If your page supports input method editors, skip `input` events while `event.isComposing` is true and send the text on `compositionend`. The React hook does both for you.

## React

```tsx
import { TypingInput, TypingPassage, TypingResults, useTypingSession } from '@sparowtype/core/react';

export function Practice() {
  const session = useTypingSession({ text: 'calm hands type well', onFinish: result => save(result) });
  return (
    <>
      <TypingPassage session={session} />
      <TypingInput session={session} />
      <TypingResults session={session} />
      <button onClick={session.restart}>Again</button>
    </>
  );
}
```

The components have no styles. `TypingPassage` gives each letter a `data-status` of `correct`, `incorrect`, `missed` or `untyped`, and marks the next one with `data-current`. Show mistakes with more than color, for example an underline. [examples/react-typing-test](https://github.com/dev3434patel/typing-forge/tree/main/examples/react-typing-test) is a complete page.

| Export | What it does |
| --- | --- |
| `useTypingSession(options)` | Runs a session. Returns `snapshot`, `statistics`, `inputProps`, `pause`, `resume`, `finish` and `restart`. |
| `TypingPassage` | The text to type. Screen readers get it as one plain passage. |
| `TypingInput` | A text area. Blocks paste and drop, and handles input method editors. |
| `TypingProgress` | A `<progress>` element. |
| `TypingResults` | Speed, accuracy and mistakes, announced when the session ends. |

## Sessions

`createTypingSession(options)` returns a `SessionController`. The clock starts at the first typed character.

| Option | Meaning |
| --- | --- |
| `text` | The text to type. Required. |
| `durationMs` | Makes the session timed. Without it, the session ends when the text is typed. |
| `scoringPolicy` | `prose` (default) scores word by word. `code` compares every character, including spaces. `free` has no target. |
| `correctionPolicy` | Leave unset to allow any correction. `current-word` locks each finished word. `correct-words-locked` locks only correct ones. |
| `rejectIncorrect` | Wrong characters are counted but not inserted. |
| `clock` | `{ now, wallNow }` for tests and simulations. |

| Method | Meaning |
| --- | --- |
| `input(edit, at?)` | Apply an edit. Returns a snapshot. |
| `tick()` | Update the clock. Call it a few times a second in timed sessions. |
| `pause()`, `resume()` | Paused time is left out of every number. |
| `appendTarget(text)` | Add text to a timed session. |
| `finish()` | End now and return the result. |
| `snapshot()`, `result` | Live state, and the final result once finished. |

## Results

`sessionStatistics(result)` returns:

| Field | Meaning |
| --- | --- |
| `wpm` | Correct words, with five characters counted as one word. |
| `rawWpm` | All text still there at the end. |
| `accuracy` | Correct keystrokes out of all typed characters. A corrected mistake still counts. |
| `finalTextAccuracy` | Correct characters in the finished text. |
| `mistakes` | `typed`, `corrected` and `uncorrected`. |
| `errorRates` | `total`, `corrected` and `uncorrected` rates as defined by Soukoreff and MacKenzie (2003). |
| `keystrokesPerCharacter` | 1 is perfect. |

A result is plain JSON. Score it again with `replaySession(result.configuration, result.events, result.elapsedMs, options)`. For a session that ended on its text, pass `{ finiteFinal: true }`. The [Node example](https://github.com/dev3434patel/typing-forge/tree/main/examples/node-replay) shows it.

Replay proves that a score matches its recorded edits. It does not prove that a person typed them.

## Practice packs

`parsePracticePack(json)` reads the [shared passage format](https://github.com/dev3434patel/typing-forge/blob/main/docs/CONTENT_PACKS.md), checks it and explains any problem in plain words. `serializePracticePack` writes it.

## Limits

- Character counting uses `Intl.Segmenter`. Browsers with older Unicode data can split some conjuncts, such as क्ष, differently. `SEGMENTATION_POLICY` tells you if the simple fallback is in use.
- A timed session does not add text by itself. Call `appendTarget` before the typist reaches the end.
- There are no keyboard layout maps for Indian languages yet.

MIT licensed. The SparowType name and logo are not covered by the license.
