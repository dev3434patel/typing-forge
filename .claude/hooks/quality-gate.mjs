#!/usr/bin/env node
// Stop/SubagentStop hook: runs the repo's quality gate when files changed.
// Commands come from .claude/quality-gate.json: { "commands": ["npm run lint", ...] }
// Exit 2 keeps the agent working and shows it the failing output. Gives up after 3 tries.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const sh = (c) => execSync(c, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 << 20 });

let changed = '';
try { changed = sh('git status --porcelain') + sh('git diff --name-only origin/main...HEAD'); } catch { changed = 'unknown'; }
if (!changed.trim()) process.exit(0);

const cfgPath = path.join(root, '.claude', 'quality-gate.json');
const commands = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')).commands : ['npm run lint', 'npm test'];

const stateDir = path.join(root, '.agent-work');
mkdirSync(stateDir, { recursive: true });
const counter = path.join(stateDir, `.gate-${input.session_id || 'x'}-${input.agent_id || 'main'}`);
const tries = existsSync(counter) ? Number(readFileSync(counter, 'utf8')) || 0 : 0;

for (const c of commands) {
  try { sh(c); } catch (e) {
    const out = `${e.stdout || ''}\n${e.stderr || ''}`.split('\n').slice(-60).join('\n');
    if (tries >= 3) {
      writeFileSync(counter, '0');
      console.log(JSON.stringify({ systemMessage: `Quality gate still failing after 3 attempts: ${c}. Escalate to the human.` }));
      process.exit(0);
    }
    writeFileSync(counter, String(tries + 1));
    process.stderr.write(`Quality gate failed on: ${c}\nFix the cause, then finish. Last output:\n${out}\n`);
    process.exit(2);
  }
}
writeFileSync(counter, '0');
process.exit(0);
