#!/usr/bin/env node
// PreToolUse guard for Bash. Blocks destructive or out-of-policy commands.
// Exit code 2 blocks the tool call and shows stderr to the agent.
import { readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const cmd = String(input?.tool_input?.command ?? '');

const rules = [
  [/\bgit\s+push\b[^\n]*\s(--force(-with-lease|-if-includes)?(=\S*)?|-f|\+\S+)(\s|$)/, 'Force-push (including --force-with-lease and +refspec) is not allowed. Push a new commit instead.'],
  [/\bgit\s+push\b[^\n]*\b(origin\s+)?(HEAD:)?(main|master)\b/, 'Pushing to main is not allowed. Push agent/<slug> and open a PR.'],
  [/\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f)/, 'Hard reset and git clean are not allowed. Ask the human.'],
  [/\bgit\s+(checkout|switch)\s+(main|master)\b.*&&.*\bcommit\b/, 'Committing on main is not allowed.'],
  [/\bgh\s+pr\s+merge\b|\/merge\b.*\bgh\s+api\b|\bgh\s+api\b[^\n]*\/merge\b/, 'Agents never merge pull requests. The human merges.'],
  [/\bprisma\s+migrate\s+(reset|deploy)\b|\bnpm\s+run\s+db:(reset|deploy)\b/, 'Database reset or deploy is not allowed for agents.'],
  [/\b(DROP\s+(TABLE|DATABASE)|TRUNCATE\s+TABLE)\b/i, 'Destructive SQL is not allowed.'],
  [/\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\.\s|\.$|\*)/, 'Recursive delete of a broad path is not allowed.'],
  [/(^|[\s;&|])(cat|type|less|more|head|tail|Get-Content)\s+[^\n]*\.env(?![\w.]*example)(\.(local|production|development|test)[\w.]*)?(\s|$|['\"])/, 'Reading .env files is not allowed. Use .env.example.'],
  [/\b(vercel|netlify|flyctl|fly)\s+deploy\b|\bdocker\s+push\b|\bnpm\s+publish\b/, 'Deploying or publishing is not allowed for agents.'],
  [/\bcurl\b[^\n]*\|\s*(sh|bash)\b/, 'Piping downloads into a shell is not allowed.'],
];

for (const [re, msg] of rules) {
  if (re.test(cmd)) {
    process.stderr.write(`Blocked by project policy: ${msg}\nCommand: ${cmd}\n`);
    process.exit(2);
  }
}
process.exit(0);
