---
name: fix-bug
description: Reproduce, root-cause and fix a bug with a regression test, then open a PR. Use when asked to fix a bug, error, failing test or broken behaviour.
---

# Fix a bug

1. Branch `agent/fix-<slug>` from `origin/main`; create `.agent-work/fix-<slug>/status.md`.
2. Reproduce. qa-engineer writes a failing regression test that captures the bug. If it cannot be reproduced, stop and report what was tried.
3. Root cause. For non-obvious bugs, run two or three Explore subagents in parallel, each testing a different hypothesis, and keep the one the evidence supports. Write the root cause in two sentences in `status.md`.
4. Fix. The owning engineer (backend, frontend or database) makes the smallest change that fixes the cause, not the symptom. Quality gate must pass.
5. Review. code-reviewer always; security-reviewer if the bug touches auth, the API or untrusted input.
6. Open a PR with: symptom, root cause, fix, regression test, risk. Human merges.

A fix that touches scoring or accuracy semantics, auth or migrations needs human approval of the root cause before step 4.
