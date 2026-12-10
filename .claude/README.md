# Agentic development team

Eleven Claude Code agents (a Tech Lead plus 10 specialists), three playbook skills, guard hooks and permission rules.
Built only on Claude Code features: subagents, hooks, skills, settings, and the claude-code-action GitHub Action.

## Contents
- `.claude/agents/`: tech-lead, product-manager, solution-architect, database-engineer, backend-engineer,
  frontend-engineer, qa-engineer, security-reviewer, code-reviewer, devops-engineer, docs-writer
- `.claude/skills/`: `/ship-feature`, `/fix-bug`, `/review-pr`
- `.claude/hooks/`: `guard-bash.mjs` (blocks pushes to main, force-push, merges, DB resets, .env reads, deploys),
  `restrict-writes.mjs` (keeps planners and QA in their folders), `quality-gate.mjs` (engineers cannot finish on red),
  `format-file.mjs` (prettier + eslint --fix on each edited file, if installed)
- `.claude/settings.json`: allow / ask / deny permission rules and the shared hooks
- `.claude/templates/`: spec and design templates used as handoff documents
- `repo-specific/<repo>/`: `CLAUDE.md` and `.claude/quality-gate.json` tuned to each repo
- `github-workflows/`: `claude.yml` (@claude on issues and PRs) and `claude-review.yml` (automatic review panel)

## Setup still needed by a human
1. On GitHub, protect `main`: require a pull request and the CI status check.
2. For the GitHub workflows, add a `CLAUDE_CODE_OAUTH_TOKEN` repository secret (`claude setup-token`) and install the
   Claude GitHub App (https://github.com/apps/claude). Until then the two workflows fail without doing anything.
3. Optional: add Prettier (`printWidth: 120`) so `format-file.mjs` formats each edited file.

## Use
- Full team: `claude --agent tech-lead`, then `/ship-feature <request or issue #>`
- Bug: `/fix-bug <description>` · Review: `/review-pr <PR # or branch>`
- One specialist: "Use the security-reviewer agent on lib/saas/webhooks.ts"
- From GitHub: comment `@claude <request>` on an issue

Requires Node 20+ for the hooks (already required by both repos).
