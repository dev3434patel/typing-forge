# Impact

What SparowTyping is for, and what is known about its use. Only add a number here with its source and date.

## The problem

- Practice in Indian languages needs scoring that treats a letter and its vowel sign as one. Testing in December 2026 showed that even SparowTyping's own main test got this wrong for Hindi. It was fixed that month.
- Teachers need to hand out their own passages without making accounts for children.
- Developers who add a typing test have to define speed and accuracy themselves. SparowTyping publishes its definitions, the code and the tests together.

## Who it is for

- **Learners** who want lessons and practice without making an account
- **Teachers** who want to hand out their own passages without collecting student data
- **Developers** who need tested typing logic, including for Indian scripts

## What exists today

| | Status on 28 December 2026 |
| --- | --- |
| Public site | [sparowtyping.com](https://sparowtyping.com/), web-only version |
| Languages | Ten built-in word lists, typing tests for ten Indian languages, and any language with custom text |
| Reusable parts | `@sparowtype/core` 0.1.0, prepared but not published. Practice pack format with three packs. |
| Release | [3.1.0](https://github.com/dev3434patel/typing-forge/releases/tag/v3.1.0), 24 December 2026 |
| Known users of the package | None |
| Outside contributors | None yet. The code is by the maintainer, with AI coding tools. |
| GitHub stars and forks | 4 and 1, read from GitHub on 28 December 2026 |
| Visitors, completed tests, returning users | **Not measured.** The site has no visitor analytics. Since 27 December 2026 it may ask "How was it?" after finished work and counts the answers per day, without an account or the typed text. |
| Schools or classes | **Not measured.** None are known. |

## How this could be measured

Nothing below is switched on. Each one would need the maintainer's agreement and a change to the Privacy page.

| Question | Way to answer it without tracking people |
| --- | --- |
| Monthly visitors | Hosting totals that use no cookies |
| Completed tests, languages used | A daily count for each language, sent without an ID or typed text |
| Returning users | Skip it. It needs an identifier for each visitor. |
| Classroom use | Ask teachers in a yearly survey they can choose to answer |
| Developers using the package | npm download totals and GitHub's list of dependent repositories. Both are public and include automated downloads. |

## Known limits

The course is English only, the Indian language tests need a check by fluent speakers, most of the interface is in English, and accessibility has not been checked by people using assistive technology.
