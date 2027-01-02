---
name: release-review
description: Review a change before it goes live. Checks the diff, secrets, known holes in packages, types, lint, tests, build and size, then gives one verdict. Use before a release, a merge or a deploy, or when asked "is this ready?"
---

# Release review

1. Run `git fetch origin main`, then `npm run review`. It takes a few minutes. `npm run review -- --quick` only looks at the change and at secrets. Before a release add `-- --browser`: it also runs the long browser tests. The line "not run" names what is still left out.
2. Read the change yourself: `git diff origin/main...`. The command cannot judge these:
   - **Other people's data.** Every place that reads or changes a record asks whose it is. Try it in your head as person B with the address of person A's record.
   - **Counting under load.** A limit, a stock or a balance that is read first and written later lets many requests through at once. It needs a lock or one single statement.
   - **Input.** Size limits, escaping on output, no address or file name straight from a visitor.
   - **Saved work.** Work saved by the version that is live now still opens, and the older version can still read it after a way back.
   - **Tests.** Each repaired fault has a test that fails without the repair. No test was skipped or loosened to get green.
   - **Speed.** Nothing new in the first load that could come later. One request for one thing, however many parts need it.
3. For each `look` line of the command, say in one sentence what you checked there.
4. Answer with a verdict first: **ready**, **ready after small changes** or **not ready**. Then only the findings, worst first, each with file and line, what goes wrong for whom, and the repair.

Rules: a secret is reported by its place and kind, never by its value, and it has to be changed at its service too. Do not merge, deploy, or write to GitHub unless the person asked for exactly that.
