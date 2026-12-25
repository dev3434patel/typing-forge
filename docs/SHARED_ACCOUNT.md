# One Sparow account

SparowTyping can sign people in through an account service that several Sparow sites share. It is off by default. An installation without it keeps its own email and password accounts, and frontend-only builds have no accounts at all.

## How it works

- The account service answers at `/sparow-account/api.php` on the same address as the site. It holds the email, the password hash and the sign-in cookie, and sends the codes for a new account or a forgotten password.
- `backend/src/SharedAccount.php` asks it who is signed in and finds, or makes, the local row in `users`. Sessions, preferences, rankings, rooms and classes belong to that row as before.
- The browser part is `src/account/` (the window, shared by all Sparow sites), `src/account-items.ts` and `src/components/layout/SparowAccount.tsx`. Hindi and Indian language results and lessons, which this installation keeps only in the browser, are saved in the account.
- `backend/bin/shared-account-hooks.php` lets "Delete account" and "Download everything" of the account service reach the data here.

## Switch it on

1. Back up the database and apply `backend/migrations/008_shared_account.sql` (or run `backend/bin/migrate-schema.php`).
2. In `backend/config.php` set `'sparow_account'` to the folder of the account service, such as `/www/apps/sparow-account`. PHP of this site must be allowed to read that folder and its settings (`open_basedir`).
3. In the settings of the account service add `'also' => ['typing' => '<private folder>/bin/shared-account-hooks.php']` and run its installer again.
4. Build the frontend with `VITE_ACCOUNT=on`. Do steps 2 and 4 together: each alone leaves people with a sign-in that does not reach the other half.

An older account of this installation with the same email address is taken over when its owner signs in through the service, which has checked the address by a code. Its own password stops working.

To switch it off, empty `sparow_account` and build without `VITE_ACCOUNT`. Accounts that came from the service have no password here and cannot sign in then; their data stays.

Test: `npm run test:account-php`.
