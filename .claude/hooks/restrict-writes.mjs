#!/usr/bin/env node
// PreToolUse hook for Write/Edit: allow only paths under the given prefixes.
// Usage: node restrict-writes.mjs .agent-work/ tests/ [@test-files]
// @test-files also allows colocated test files anywhere (*.test.ts, *.spec.tsx, ...).
import { readFileSync } from 'node:fs';
import path from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const args = process.argv.slice(2);
const testFiles = args.includes('@test-files');
const allowed = args.filter((a) => a !== '@test-files').map((p) => p.replace(/\\/g, '/'));
const root = (process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()).replace(/\\/g, '/');
const target = String(input?.tool_input?.file_path ?? '').replace(/\\/g, '/');
const rel = path.posix.relative(root, path.posix.resolve(root, target));

const isTestFile = testFiles && /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);
if (rel.startsWith('..') || !(isTestFile || allowed.some((p) => rel.startsWith(p) || rel.includes(`/${p}`)))) {
  process.stderr.write(`This agent may only write under: ${allowed.join(', ')}. Blocked: ${rel}\n`);
  process.exit(2);
}
process.exit(0);
