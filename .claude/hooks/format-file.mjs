#!/usr/bin/env node
// PostToolUse hook for Edit/Write: format and lint-fix the touched file. Never blocks.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const file = String(input?.tool_input?.file_path ?? '');
if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|css|md)$/.test(file) || file.includes('.agent-work')) process.exit(0);

const bin = (n) => path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? `${n}.cmd` : n);
const run = (n, args) => { if (existsSync(bin(n))) { try { execFileSync(bin(n), args, { cwd: root, stdio: 'ignore', shell: process.platform === 'win32' }); } catch {} } };
run('prettier', ['--write', file]);
if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)) run('eslint', ['--fix', file]);
process.exit(0);
