# Online Daily Gauntlet

Signed-in players on a configured PHP backend play the same 64 words each UTC day and
share one board. Offline or signed-out players keep the local daily challenge and streak.

## Flow

1. `GET /api/arcade/daily` (public) returns today's words: 18 accuracy, 22 speed and
   24 survival words, chosen by `HMAC-SHA256(app_key, "daily-gauntlet-v1:<date>")`.
   The seed never leaves the server, so the words cannot be predicted ahead of time.
2. The client plays a **ranked** run with exactly those words and posts the finished
   canonical session to `POST /api/arcade/daily/submit` (signed in, CSRF, 10/min).
3. The server checks the configuration, that the issued targets are today's words in
   order, the owner, and the duration (2 s – 15 min), then **replays every keystroke**
   with `SessionValidator::replay`. Client-side numbers are never trusted.
4. Score = Net WPM × (accuracy / 100)² × 10 + 5 × completed words.
   Plausibility flags send a run to review instead of the board.
5. One ranked run per account per day counts (resubmitting the same session is
   idempotent; a second session gets `409 daily-already-ranked`). A run started just
   before UTC midnight may be submitted for 15 minutes after.
6. `GET /api/arcade/daily/board?date=YYYY-MM-DD` (public) returns the verified top 50,
   the player count, and your own rank when signed in.

## Install

Apply `backend/migrations/006_daily_gauntlet.sql` (or run `backend/bin/migrate-schema.php
--apply`). Schema version becomes 6.

## Tests

- `npm run test:daily-php` – native PHP rules: deterministic words, replay of a real
  arcade session fixture, and rejection of other days, reordered words, unfinished runs,
  other games, free scoring, too-short runs and non-monotonic events.
- `node backend/tests/daily-gauntlet-lifecycle.mjs` – real HTTP + MySQL against a local
  audit API: two accounts play with the real engine, submit, read the board, and are
  refused a second ranked run or someone else's run.
