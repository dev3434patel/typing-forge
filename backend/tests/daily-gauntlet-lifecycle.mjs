// Real HTTP + MySQL lifecycle for the online Daily Gauntlet against a LOCAL audit API:
// fetch today's words, play them with the real arcade engine, submit, read the board,
// and confirm only one ranked run per day counts. Synthetic input, not a human typist.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const api = new URL(process.env.SPAROWTYPE_TEST_API_URL || 'http://127.0.0.1:8081/api');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(api.hostname), 'Only a local audit API is allowed.');
const root = path.resolve(import.meta.dirname, '../..');
const temporary = await mkdtemp(path.join(tmpdir(), 'sparowtype-daily-'));
const run = randomBytes(5).toString('hex');

function client() {
  const cookies = new Map();
  let csrf = '';
  return {
    async call(route, body, expectedStatus = 200) {
      const response = await fetch(`${api.href.replace(/\/$/, '')}${route}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Accept: 'application/json', Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      for (const cookie of response.headers.getSetCookie()) { const pair = cookie.split(';', 1)[0]; const i = pair.indexOf('='); cookies.set(pair.slice(0, i), pair.slice(i + 1)); }
      const value = await response.json();
      if (typeof value.csrfToken === 'string') csrf = value.csrfToken;
      assert.equal(response.status, expectedStatus, `${route}: ${JSON.stringify(value.error ?? Object.keys(value))}`);
      return value;
    },
  };
}

try {
  const require = createRequire(import.meta.url);
  const { build } = createRequire(require.resolve('vite'))('esbuild');
  const file = path.join(temporary, 'arcade.mjs');
  await build({ stdin: { contents: "export { ArcadeMachine } from './src/games/engine/arcade-machine.ts';", resolveDir: root }, bundle: true, platform: 'node', format: 'esm', target: 'es2022', outfile: file, logLevel: 'silent', alias: { '@': path.join(root, 'src') } });
  const { ArcadeMachine } = await import(pathToFileURL(file));

  const play = (text, owner, sessionId, typoEvery = 0) => {
    let now = 0;
    const game = new ArcadeMachine({ gameId: 'daily-gauntlet', difficulty: 'normal', variant: 'mission', seed: `daily-${run}`, owner, sessionId, runMode: 'ranked', dailyText: text, medianWpm: 35, now: () => now, wallNow: () => Date.now() });
    game.start();
    let i = 0;
    while (game.phase === 'playing' && i < 80) {
      const target = game.pool.nearest();
      if (!target) { now += 50; game.step(50); continue; }
      if (typoEvery && i % typoEvery === typoEvery - 1) { now += 70; game.handleIntent({ kind: 'char', char: 'z', code: 'KeyZ', t: now, source: 'keyboard' }); now += 70; game.handleIntent({ kind: 'backspace', t: now }); }
      for (const ch of target.word) { now += 95; game.handleIntent({ kind: 'char', char: ch, code: `Key${ch.toUpperCase()}`, t: now, source: 'keyboard' }); }
      i++; now += 40; game.step(40);
    }
    return game.finish().session;
  };

  const today = await client().call('/arcade/daily');
  assert.equal(today.text.split(' ').length, 64);
  assert.equal(today.seed, undefined, 'the seed stays on the server');

  const alice = client(); const bob = client();
  await alice.call('/auth/session'); await bob.call('/auth/session');
  const a = await alice.call('/auth/signup', { email: `daily-a-${run}@example.test`, password: `Daily-${run}-password-42` }, 201);
  const b = await bob.call('/auth/signup', { email: `daily-b-${run}@example.test`, password: `Daily-${run}-password-42` }, 201);

  const aliceRun = play(today.text, a.user.id, `daily-a-${run}`);
  const submitted = await alice.call('/arcade/daily/submit', { expectedOwner: a.user.id, utcDate: today.utcDate, candidate: aliceRun });
  assert.equal(submitted.accepted.status, 'verified');
  assert.equal(submitted.accepted.completedWords, 64);
  assert.equal(submitted.board.you.rank, 1);

  // Same run again is idempotent; a second, different ranked run is refused.
  await alice.call('/arcade/daily/submit', { expectedOwner: a.user.id, utcDate: today.utcDate, candidate: aliceRun });
  const again = await alice.call('/arcade/daily/submit', { expectedOwner: a.user.id, utcDate: today.utcDate, candidate: play(today.text, a.user.id, `daily-a2-${run}`) }, 409);
  assert.equal(again.error.code, 'daily-already-ranked');

  // Someone else's run cannot be submitted under your account.
  const stolen = await bob.call('/arcade/daily/submit', { expectedOwner: b.user.id, utcDate: today.utcDate, candidate: aliceRun }, 403);
  assert.equal(stolen.error.code, 'daily-owner');

  const bobResult = await bob.call('/arcade/daily/submit', { expectedOwner: b.user.id, utcDate: today.utcDate, candidate: play(today.text, b.user.id, `daily-b-${run}`, 4) });
  assert.ok(bobResult.accepted.accuracy < submitted.accepted.accuracy, 'typos lower accuracy');

  const board = await client().call(`/arcade/daily/board?date=${today.utcDate}`);
  const handles = board.board.entries.map(e => e.handle);
  assert.ok(handles.includes(a.user.handle) && handles.includes(b.user.handle));
  assert.equal(board.board.you, null, 'anonymous viewers have no own row');
  const sorted = [...board.board.entries].sort((x, y) => y.score - x.score);
  assert.deepEqual(board.board.entries.map(e => e.score), sorted.map(e => e.score), 'board is sorted by score');

  const closed = await alice.call('/arcade/daily/submit', { expectedOwner: a.user.id, utcDate: '2020-01-01', candidate: aliceRun }, 410);
  assert.equal(closed.error.code, 'daily-closed');
  console.log(JSON.stringify({ status: 'PASS', date: today.utcDate, players: board.board.players, aliceScore: submitted.accepted.score, bobScore: bobResult.accepted.score }));
} finally {
  await rm(temporary, { recursive: true, force: true });
}
