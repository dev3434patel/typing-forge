# SparowTyping (typing-forge): rules for Claude and the agent team

## What this is
Typing-practice web app: React + TypeScript + Vite + Tailwind (with an optional Three.js intro), and a PHP backend on
MySQL/MariaDB for accounts, rankings, races, Arena and classrooms. The `supabase/` tree is historical, not the active backend.
Frontend-only builds (Vercel, GitHub Pages) must keep working without PHP.

## Commands
- Quality gate: `npm run typecheck`, `npm run lint`, `npm run test:run`
- Full check: `npm run check` (adds the build). Bundle budget: `npm run check:bundle`.
- PHP parity and contract suites: `npm run test:php` and the other `test:*-php` scripts.
- Reusable package (`src/toolkit`, `packages/core`): `npm run test:toolkit`. Documentation links: `npm run check:docs`.
- Release gate (`npm run release`) is run by a human, not by agents.

## Rules
1. Accuracy, WPM and scoring semantics are a contract with saved history. Do not change them without a human-approved spec.
2. TypeScript and PHP logic stay in exact parity: change both in the same PR, with a parity test.
3. Never reimport `backend/schema.sql` over an existing database; schema changes are additive migrations in `backend/migrations/`.
4. Do not add new report or audit markdown files. Evidence goes in the PR body; `audit/` is not for agent output.
5. Keep the bundle within `npm run check:bundle` limits and the 3D scene deferred and skippable.
6. All work happens on `agent/<slug>` branches through a PR. Never commit to `main`.

Agent team: see `.claude/README.md`. Personal overrides go in `.claude/settings.local.json` (gitignored).
