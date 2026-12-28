# Contributing

Thank you for helping. Small fixes are as welcome as features: a wrong word in a lesson, a missing translation or an unclear sentence are good first changes. For anything large, open an issue first so you do not build something that cannot be merged.

**New to this?** [Your first pull request](docs/FIRST_PULL_REQUEST.md) goes through every step, also on Windows, and also without installing anything. Then pick one of the [issues for newcomers](https://github.com/dev3434patel/typing-forge/contribute).

## Set up

```sh
npm ci
npm run dev
```

You need Node 22.12 or newer. You do not need PHP or a database for most work. [Getting started](docs/GETTING_STARTED.md) covers the rest.

## Make a change

1. Fork the repository and create a branch.
2. Make the change, with a test that fails without it.
3. Run `npm run check`. If you changed the engine or `src/toolkit`, also run `npm run test:toolkit`.
4. Open a pull request and fill in the form. Add a screenshot for anything visible.

A maintainer reviews it. Pull requests from forks run the same checks and need no secrets.

**One issue, one person, one pull request.** Comment on the issue before you start, so two people do not do the same work. Pull requests that repeat another one, or change a few words without helping a reader, are closed.

## Rules that protect people's data

- **Scoring is a contract with saved history.** Speed and accuracy must not change by accident. Open an issue before changing how anything is scored.
- **TypeScript and PHP must agree.** If you change scoring or replay in one, change both in the same pull request and add a parity test.
- **Database changes are new files** in `backend/migrations/`. Never edit `backend/schema.sql` for an existing database.
- **The first page stays light.** `npm run check:bundle` enforces the limits after a build.
- **Do not collect new personal data** without discussing it first.
- **Do not weaken a test to make it pass.**

## Common tasks

### Fix a bug
Write a test that shows the bug, next to the code in a `__tests__` folder. Then fix it. Browser behavior goes in `e2e/`.

### Add practice passages
Write a [practice pack](docs/CONTENT_PACKS.md) and add it to `examples/practice-packs/`. A test checks every file there. The text must be your own, and you must be willing to release it under CC0.

### Add a language
See [adding a language](docs/MULTILINGUAL.md#add-a-language).

### Change the engine
Read [the typing engine](docs/TYPING_ENGINE.md) first.

### Change a game screen
Go through the [checklist for game screens](docs/DESIGN_SPEC.md#checklist-for-game-screens).

## License of your contribution

You agree that your code is released under the [MIT license](LICENSE) and practice text under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Only submit work you have the right to share. If you used an AI tool, you are still responsible for checking the result.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
