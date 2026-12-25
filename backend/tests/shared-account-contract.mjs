// The optional shared Sparow account, native PHP on in-memory SQLite.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { phpRuntime } from '../../scripts/php-runtime.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const runtime = phpRuntime();
const native = spawnSync(runtime.binary, [...runtime.args, path.join(root, 'backend/tests/shared-account-contract.php')], { encoding: 'utf8', windowsHide: true });
assert.equal(native.status, 0, native.stdout + native.stderr);
const report = JSON.parse(native.stdout);
assert.deepEqual(report.failed, []);

// Both schema tools must know every migration, or a new installation misses a table.
const migrations = readdirSync(path.join(root, 'backend/migrations')).filter(name => name.endsWith('.sql'));
for (const tool of ['install-schema', 'migrate-schema']) {
  const source = readFileSync(path.join(root, `backend/bin/${tool}.php`), 'utf8');
  for (const name of migrations) assert.ok(source.includes(name), `${tool} does not know ${name}`);
}
console.log(JSON.stringify(report));
