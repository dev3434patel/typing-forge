<p align="center"><a href="https://www.darvikstore.in/"><img src="public/sparowtype.svg" alt="SparowType" width="96" /></a></p>
<h1 align="center">SparowType</h1>
<p align="center">A typing practice app for the web, and the typing engine behind it as a TypeScript library.</p>
<p align="center">
  <a href="https://github.com/dev3434patel/typing-forge/actions/workflows/ci.yml"><img src="https://github.com/dev3434patel/typing-forge/actions/workflows/ci.yml/badge.svg?branch=main" alt="Checks on the main branch" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
</p>
<p align="center">
  <a href="https://www.darvikstore.in/"><strong>Try it</strong></a> ·
  <a href="docs/GETTING_STARTED.md">Run it locally</a> ·
  <a href="packages/core/README.md">Use the engine</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

![A timed typing test with the on-screen keyboard showing the next key](docs/images/readme/typing-test.jpg)

## What you can do with it

- **Practice.** Timed, word, quote, code, custom and free-writing tests that work without an account.
- **Learn.** 36 lessons from the home row to 80 WPM, plus adaptive practice that repeats your weak keys.
- **Play.** Four typing games: Sky Strike, Word Stack, High Wire and Ghost Sprint.
- **Teach.** Share [practice packs](docs/CONTENT_PACKS.md), small files of passages anyone can write. Classrooms work on one device without student accounts.
- **Compete.** Races, friends, eight-player Arena rooms and rankings, when you run the PHP server.
- **Build.** Put the same engine in your own app with [`@sparowtype/core`](packages/core/README.md).

| Results you can check | Structured lessons | Typing games |
| --- | --- | --- |
| ![Results page with speed, accuracy and a speed chart](docs/images/readme/results.jpg) | ![Lesson overview with the next lesson](docs/images/readme/lessons.jpg) | ![Games page](docs/images/readme/games.jpg) |

## Quick start

You need Node 22.12 or newer. This runs everything that does not need an account.

```sh
git clone https://github.com/dev3434patel/typing-forge.git
cd typing-forge
npm ci
npm run dev
```

Open <http://localhost:8080>. For accounts, races and rankings, add PHP and MySQL or MariaDB with the [full setup](docs/GETTING_STARTED.md#run-the-full-app).

## Use the engine in your app

```ts
import { createTypingSession, editFromText, sessionStatistics } from '@sparowtype/core';

const session = createTypingSession({ text: 'calm hands type well' });
input.addEventListener('input', () => {
  const edit = editFromText(session.currentText, input.value);
  if (edit) session.input(edit);
  if (session.result) console.log(sessionStatistics(session.result));
});
```

It has no runtime dependencies and also includes a React hook. Version 0.1.0 is prepared but not published: until it appears [on npm](https://www.npmjs.com/package/@sparowtype/core), [build it from this repository](packages/core/README.md#install). The [React example](examples/react-typing-test) and the [Node example](examples/node-replay) are tested in CI from a clean project.

## Languages and keyboards

| | Supported now |
| --- | --- |
| Word lists | English, Spanish, French, German, Portuguese, Italian, Russian, Hindi, Arabic, Gujarati in Latin letters |
| Your own text | Any language, including Gujarati script |
| Keyboard guides | QWERTY, Dvorak, Colemak, Colemak-DH, Workman, AZERTY, QWERTZ |
| Course | English on US QWERTY |

There are also [separate typing tests](docs/INDIC_TYPING.md) for Hindi, Gujarati, Marathi and seven more Indian languages. They bring their own InScript keyboard, and Remington and Kruti Dev for Hindi. See [languages](docs/MULTILINGUAL.md) for how scoring treats each script and what is missing.

## How it fits together

```mermaid
flowchart LR
  keys[Keyboard or input method] --> engine[Typing engine]
  engine --> results[Results and history in the browser]
  engine --> package["@sparowtype/core"]
  results -. optional .-> api[PHP server]
  api --> replay[Replays the typing and scores it again]
  replay --> db[(MySQL or MariaDB)]
```

The engine records edits and calculates every number from them. The PHP server replays the same edits with matching rules, so it does not have to trust a score sent by a browser. More in [architecture](docs/ARCHITECTURE.md).

## Check your changes

```sh
npm run check          # types, lint, unit tests and build
npm run test:toolkit   # the package, installed in a separate project
npm run test:e2e       # browser tests
```

[Testing](docs/TESTING.md) explains each suite and what it needs.

## Project

- [Documentation](docs/README.md), [roadmap](ROADMAP.md) and [changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md), [code of conduct](CODE_OF_CONDUCT.md) and [getting help](SUPPORT.md)
- [Reporting a security problem](SECURITY.md)
- [What the project is used for, and what has not been measured](docs/IMPACT.md)

Maintained by [Dev Patel](https://github.com/dev3434patel).

## License

The code is under the [MIT license](LICENSE). The SparowType name and logo are not part of that license. Fonts, practice text and dependencies have their own terms, listed in [LICENSES/ATTRIBUTION.md](LICENSES/ATTRIBUTION.md).

SparowType uses fonts by the Inter, JetBrains Mono, Sora and Chakra Petch projects, the Workman layout by OJ Bucao, and error rates defined by Soukoreff and MacKenzie.
