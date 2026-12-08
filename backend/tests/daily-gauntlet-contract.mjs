// Native PHP contract for the online Daily Gauntlet: deterministic server words,
// canonical replay of a real arcade session, and rejection of mismatched evidence.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { phpRuntime } from '../../scripts/php-runtime.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const candidate = JSON.parse(await readFile(path.join(root, 'backend/tests/fixtures/daily-gauntlet-run.json'), 'utf8'));
const clone = () => structuredClone(candidate);
const tamper = (fn) => { const c = clone(); fn(c); return c; };
const date = '2026-12-08';
const cases = [
  { name: 'challenge-a', challenge: date, secret: 'test' },
  { name: 'challenge-a-again', challenge: date, secret: 'test' },
  { name: 'challenge-next-day', challenge: '2026-12-09', secret: 'test' },
  { name: 'challenge-other-secret', challenge: date, secret: 'other' },
  { name: 'invalid-date', challenge: '2026-02-30', secret: 'test' },
  { name: 'score-formula', score: [100, 95, 64] },
  { name: 'accept-real-run', date, secret: 'test', candidate: clone() },
  { name: 'reject-other-day', date: '2026-12-09', secret: 'test', candidate: clone() },
  { name: 'reject-reordered-words', date, secret: 'test', candidate: tamper(c => { const s = c.issuedTargetSegments; [s[0].text, s[1].text] = [s[1].text, s[0].text]; }) },
  { name: 'reject-unfinished', date, secret: 'test', candidate: tamper(c => { c.status = 'active'; }) },
  { name: 'reject-other-game', date, secret: 'test', candidate: tamper(c => { c.configuration.settings.arcadeGame = 'word-invaders'; }) },
  { name: 'reject-free-scoring', date, secret: 'test', candidate: tamper(c => { c.configuration.scoringPolicy = 'free'; }) },
  { name: 'reject-too-short', date, secret: 'test', candidate: tamper(c => { c.elapsedMs = 1000; }) },
  { name: 'reject-generated-input', date, secret: 'test', candidate: tamper(c => { for (const e of c.events) e.provenance = 'generated'; }) },
  { name: 'reject-one-pasted-event', date, secret: 'test', candidate: tamper(c => { c.events[3].provenance = 'paste'; }) },
  { name: 'reject-autocorrect-input', date, secret: 'test', candidate: tamper(c => { c.events[7].provenance = 'autocorrect'; }) },
  { name: 'reject-time-travel-events', date, secret: 'test', candidate: tamper(c => { c.events[5].offsetMs = -1; }) },
];
const runtime = phpRuntime();
const native = spawnSync(runtime.binary, [...runtime.args, path.join(root, 'backend/tests/daily-gauntlet-driver.php')], { input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true });
assert.equal(native.status, 0, native.stderr || native.stdout);
const out = JSON.parse(native.stdout);
const byName = Object.fromEntries(cases.map((c, i) => [c.name, out[i]]));

const a = byName['challenge-a'].value;
assert.equal(a.text.split(' ').length, 64);
assert.deepEqual(a.stageBoundaries, [18, 40, 64]);
assert.deepEqual(byName['challenge-a-again'].value, a, 'same day and secret give the same words');
assert.notEqual(byName['challenge-next-day'].value.text, a.text, 'words change every day');
assert.notEqual(byName['challenge-other-secret'].value.text, a.text, 'words depend on the server secret');
for (const [i, w] of a.text.split(' ').entries()) if (i < 18) assert.ok(w.length >= 5, `accuracy stage uses longer words: ${w}`);
assert.equal(byName['invalid-date'].errorCode, 'daily-date');
assert.equal(byName['score-formula'].value, Math.round(100 * 0.95 ** 2 * 10 + 64 * 5));

const accepted = byName['accept-real-run'].value;
assert.equal(accepted.completedWords, 64);
assert.equal(accepted.status, 'verified');
assert.ok(accepted.wpm > 60 && accepted.wpm < 200, `replayed WPM ${accepted.wpm}`);
assert.ok(accepted.inputAccuracy > 90 && accepted.inputAccuracy < 100, `replayed accuracy ${accepted.inputAccuracy}`);
assert.equal(accepted.score, Math.round(accepted.wpm * (accepted.inputAccuracy / 100) ** 2 * 10 + 64 * 5));

const expectRejected = { 'reject-other-day': 'daily-words', 'reject-reordered-words': 'daily-words', 'reject-unfinished': 'daily-unfinished', 'reject-other-game': 'daily-configuration', 'reject-free-scoring': 'daily-configuration', 'reject-too-short': 'daily-duration', 'reject-generated-input': 'daily-assisted', 'reject-one-pasted-event': 'daily-assisted', 'reject-autocorrect-input': 'daily-assisted' };
for (const [name, code] of Object.entries(expectRejected)) assert.equal(byName[name].errorCode, code, name);
assert.ok(byName['reject-time-travel-events'].error, 'replay rejects non-monotonic events');
console.log(JSON.stringify({ status: 'PASS', cases: cases.length }));
