# The typing engine

This page is for people changing the engine. To use it in your own app, read the [package guide](../packages/core/README.md). The exact scoring rules are in [METRICS.md](METRICS.md).

## From a key press to a score

1. A text field changes. An adapter compares the old and new text and makes one **edit**: a range and its replacement. `edit.ts` does this for the app and the package.
2. `SessionController` in `session.ts` checks the edit, gives it a number and a time, and stores it.
3. `transcript.ts` applies it to the typed text and records whether each new character matched.
4. `metrics.ts` lines the typed text up with the passage and calculates the numbers.
5. At the end, the controller **replays all edits from the start** and freezes that result. Live numbers and final numbers therefore use the same rules.

## Files

| File | Job |
| --- | --- |
| `types.ts` | Shapes of settings, edits, snapshots and results |
| `transcript.ts` | Splitting text into characters, applying edits, lining up words |
| `metrics.ts` | Speed, accuracy, rhythm, replay |
| `session.ts` | The clock, pausing, ending, building the result |
| `edit.ts` | Turning text field changes into edits |

## Rules to keep

- **No browser code.** The clock is passed in. The engine must run in Node.
- **Characters are graphemes.** Ranges count what a reader sees as one character, not bytes or code points.
- **Edits are the evidence.** Never trust or store a client's own claim that something was correct.
- **Old results must keep their score.** The files in `src/lib/typing-core/__tests__/fixtures` and `fixtures/metrics` pin real sessions. A change that alters them needs agreement in an issue first, a new version name and the same change in PHP.

## Two sets of numbers

`metrics.ts` gives the speed and accuracy that people see and that history stores. `src/domain/metrics/canonical.ts` adds the research error rates (total, corrected, uncorrected) and keystrokes per character. Both read the same edits. `sessionStatistics` in the package joins them, so there is no third calculation.

## Check a change

```sh
npm run test:run -- src/lib/typing-core src/domain/metrics src/toolkit
npm run test:php        # the same sessions in PHP
npm run test:toolkit    # the package in a separate project
```
