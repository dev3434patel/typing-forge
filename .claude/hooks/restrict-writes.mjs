#!/usr/bin/env node
// PreToolUse hook for Write/Edit: allow only paths under the given prefixes.
// Usage: node restrict-writes.mjs .agent-work/ tests/
import { readFileSync } from 'node:fs';
import path from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const allowed = process.argv.slice(2).map((p) => p.replace(/\\/g, '/'));
const root = (process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()).replace(/\\/g, '/');
const target = String(input?.tool_input?.file_path ?? '').replace(/\\/g, '/');
const rel = path.posix.relative(root, path.posix.resolve(root, target));

if (rel.startsWith('..') || !allowed.some((p) => rel.startsWith(p) || rel.includes(`/${p}`))) {
  process.stderr.write(`This agent may only write under: ${allowed.join(', ')}. Blocked: ${rel}\n`);
  process.exit(2);
}
process.exit(0);
