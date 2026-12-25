# Architecture

SparowTyping is a React app that works by itself, with an optional PHP server for anything shared between people.

```mermaid
flowchart TB
  subgraph browser[Browser]
    ui[Pages and components] --> engine[Typing engine]
    engine --> result[Result with recorded edits]
    result --> store[(IndexedDB)]
    result --> learn[Weak keys, lessons and progress]
  end
  store -. signed-in users .-> api
  subgraph server[PHP server, optional]
    api[API] --> replay[Replay and scoring]
    replay --> db[(MySQL or MariaDB)]
  end
```

## The main idea

The engine records each edit with its time. Every number is calculated from that record, so the browser, an exported file and the server can all arrive at the same score. The server never accepts a speed or accuracy sent by a client.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/typing-core/` | The typing engine. No browser or React code. |
| `src/domain/` | Rules without a user interface: metrics, training, progress, classrooms, Arena |
| `src/toolkit/` | Public entry points of `@sparowtype/core` |
| `src/pages/`, `src/components/` | The user interface |
| `src/arcade/` | The four games |
| `src/services/` | Browser storage, sync and API calls |
| `backend/public/index.php` | The only public PHP file. It routes API requests. |
| `backend/src/` | Accounts, replay, scoring, races, Arena, classrooms |
| `backend/schema.sql`, `backend/migrations/` | First database tables, then numbered changes |
| `packages/core/` | Package details and build settings. Its code comes from `src/`. |
| `build/`, `scripts/` | Build plugins and commands |
| `e2e/` | Browser tests |
| `supabase/` | The earlier server. Kept for reference and one compatibility test. |

`npm run typecheck` includes `tsconfig.portable.json`, which fails if the engine starts to depend on the browser.

## Two languages, one set of rules

`src/lib/typing-core` and `src/domain/metrics/canonical.ts` have PHP versions in `backend/src/SessionValidator.php` and `backend/src/Metrics/`. The parity tests run the same recorded sessions through both and compare every number. Change them together.

## What loads first

The typing page loads without charts, games or the 3D opening. Those arrive when needed. `npm run check:bundle` fails when a group grows past its limit.

A service worker keeps a public offline copy. It never stores account responses. When you add a public page, also add it to `src/lib/seo-routes.json` and to the list in `public/sw.js`.
