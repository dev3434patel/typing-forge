# Testing

Run the smallest check that covers your change, then `npm run check` before you open a pull request.

| Command | What it checks | Needs |
| --- | --- | --- |
| `npm run typecheck` | Types, and that the engine stays free of browser code | |
| `npm run lint` | Code rules | |
| `npm run test:run` | Unit tests, about 15 seconds | |
| `npm run test:coverage` | The same, with minimum coverage for the important modules | |
| `npm run check` | All of the above except coverage, then a build | |
| `npm run check:docs` | Links between documentation files | |
| `npm run check:bundle` | Download size limits | A build |
| `npm run test:toolkit` | The package, installed in separate projects | Chromium |
| `npm run test:e2e` | The app in a browser | Chromium |
| `npm run test:content` | Lesson and code passages are valid | Python 3.11, Rust |
| `npm run test:php` and the other `test:*-php` commands | PHP gives the same results as TypeScript | PHP 8.2 |
| `npm run test:database` | Old database history still converts | |

Install the browser once with `npx playwright install chromium`.

## Browser tests

```sh
npm run test:e2e -- typing-test                    # files with this in the name
PLAYWRIGHT_BROWSERS=all npm run test:e2e           # Chromium, Firefox and WebKit
```

Some tests need the production build, because the development server has no offline copy:

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
PLAYWRIGHT_BASE_URL=http://127.0.0.1:4173 npm run test:e2e
```

The tests of the 3D opening need WebGL and can fail on a computer without a graphics chip. Tests against a real server are skipped unless you set `PHP_E2E_ACCEPTANCE=1`, and need a separate database with a name ending in `_test` or `_audit`.

## What GitHub runs

Every pull request runs all the unit, content, size, package and PHP checks, and the browser tests in three browsers. The browser tests take about 45 minutes. No secrets are used, so this also works from a fork.

## Good tests here

- Test what a person sees or a caller gets, not private details.
- For typing, use the real text field and the real engine.
- Pass in the clock instead of waiting.
- When a test fails now and then, find out why. Do not add retries.
