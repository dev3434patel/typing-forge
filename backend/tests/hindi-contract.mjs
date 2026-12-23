// Native PHP contract for the Hindi typing rules: certificate eligibility (shared fixture with
// src/domain/indic/certificate-rules.ts), summary validation, leaderboard plausibility and ids.
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { phpRuntime } from '../../scripts/php-runtime.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const runtime = phpRuntime();
const native = spawnSync(runtime.binary, [...runtime.args, path.join(root, 'backend/tests/hindi-contract.php')], {
  encoding: 'utf8',
  maxBuffer: 4 * 1024 * 1024,
  windowsHide: true,
});
assert.equal(native.error, undefined, `PHP could not start: ${native.error?.message}`);
let report;
try {
  report = JSON.parse(native.stdout);
} catch {
  assert.fail(`The PHP contract printed unreadable output:\n${native.stdout}\n${native.stderr}`);
}
assert.deepEqual(report.failures, [], 'every Hindi rule check passes');
assert.equal(native.status, 0, native.stderr || native.stdout);
assert.ok(report.checks >= 80, `expected the full contract to run, ran ${report.checks} checks`);
console.log(JSON.stringify({ status: 'PASS', checks: report.checks, serviceSmoke: report.serviceSmoke }));
