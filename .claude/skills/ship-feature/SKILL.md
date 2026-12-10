---
name: ship-feature
description: Take a feature request from idea to an open pull request using the full agent team, with human approval at spec, design and merge. Use when asked to build, add or change a feature.
---

# Ship a feature

Argument: a feature request, an issue number, or a path to a brief. Pick a short kebab-case slug.

## Stage 0: Set up
1. `git fetch origin && git switch -c agent/<slug> origin/main`
2. Create `.agent-work/<slug>/status.md` with the request, slug, branch and stage.

## Stage 1: Spec (product-manager)
Brief the product-manager with the request and slug. Output: `spec.md`.
**Human gate 1.** Show a five-line summary (goal, stories, criteria count, non-goals, open questions) and the path. Wait for approval or edits. Do not continue without it.

## Stage 2: Design (solution-architect, then reviewers in parallel)
1. solution-architect writes `design.md` from the approved spec.
2. In parallel, in fresh context: security-reviewer threat-models the design; database-engineer reviews any schema change. Each returns findings; append them to `design.md` under "Design review".
3. architect resolves Blocker and High findings.
4. qa-engineer writes `test-plan.md`.
**Human gate 2.** Show the approach, the file plan by owner, migrations, risks, and the test plan size. Wait for approval.

## Stage 3: Build
1. qa-engineer writes failing tests for the criteria (test files only).
2. database-engineer applies schema changes first, if any.
3. backend-engineer and frontend-engineer implement their assigned files. They may run in parallel only when their file sets do not overlap.
4. Each engineer's Stop hook runs the quality gate; they finish only on green.
5. Commit in small, logical commits with clear messages (`feat(scope): ...`).

## Stage 4: Verify (qa-engineer)
qa-engineer runs the full verification and writes `verification.md`. Any failure goes back to the owning engineer.

## Stage 5: Review (parallel, fresh context)
Run code-reviewer and security-reviewer in parallel on `git diff origin/main...HEAD`. Save each to `review-<role>.md`.
Route Blocker and High findings to the owning engineer, then re-run only the reviewer that raised them. At most 3 rounds; then escalate to the human.

## Stage 6: Ship
1. docs-writer updates docs and drafts `pr.md`.
2. devops-engineer confirms the branch is current with `origin/main` and the gate is green.
3. Push `agent/<slug>` and open a pull request with `pr.md` as the body. Request the human's review.
**Human gate 3.** The human reviews and merges. Agents never merge.

Update `status.md` at the end of every stage.
