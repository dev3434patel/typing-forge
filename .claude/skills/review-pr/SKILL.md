---
name: review-pr
description: Run the review panel (code and security) on a branch or pull request and produce one consolidated, de-duplicated findings report. Use when asked to review a PR or a branch.
---

# Review a pull request

Argument: a PR number or branch name.

1. Resolve the target and fetch it read-only, then diff against main:
   - PR number `N`: `git fetch origin main pull/N/head:review/pr-N`, then `git diff origin/main...review/pr-N`.
   - Branch name `B`: `git fetch origin main B`, then `git diff origin/main...origin/B`.
2. In parallel, in fresh context, give each reviewer only the diff and any linked spec: code-reviewer; security-reviewer.
3. Merge their findings into one table, de-duplicate, and sort by severity. Drop anything a reviewer marked as a guess unless you can confirm it.
4. Verdict: approve, approve with nits, or changes required.
5. Post nothing to GitHub unless the human asked; return the report.
