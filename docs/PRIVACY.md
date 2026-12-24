# Privacy, for developers

The notice for visitors is the [Privacy page](https://www.darvikstore.in/privacy) (`src/pages/Privacy.tsx`). This page tells contributors what is stored, so that a change does not break that promise.

| Data | Where | How long |
| --- | --- | --- |
| Guest results, settings and progress | The visitor's browser | Until they clear it |
| Recorded typing, needed to replay a result | Browser, and the server for synced results | 90 days |
| Result summaries and per-key practice data | Browser, and the server for signed-in users | Until deleted by the user |
| Custom passages and free writing | Browser only, unless the user agrees to upload that session | Until deleted |
| Email, password hash and public name | Server | Until the account is deleted |
| Classroom names | The teacher's device, or the server for signed-in classes | Until deleted. Use aliases, not full names. |

Recorded typing can show what someone wrote and how they type. Treat it as personal data.

## Rules for changes

- Practice must work without an account.
- Never send typed text or passages to a third party. The advertising code gets neither.
- New data on the server, or a new tracking service, needs an issue and the maintainer's agreement first, and an update to the Privacy page.
- Do not put personal data in tests, screenshots or examples.

The official site shows Google ads. Set `VITE_ADSENSE_DISABLED=true` to build a copy with no advertising code. That is the right choice for a school.

This describes the code. It is not legal advice, and it is not a claim to meet COPPA, GDPR or India's DPDP Act.
