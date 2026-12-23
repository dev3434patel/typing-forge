# Security

## Report a problem

Please report privately, not in a public issue: open the [security page](https://github.com/dev3434patel/typing-forge/security/advisories/new) and choose **Report a vulnerability**. If that button is missing, open an issue that says only that you have a security report, without details, and the maintainer will arrange a private channel.

Include what you did, what happened and what someone could do with it. Test on your own copy, and do not open other people's accounts or data.

You can expect a first answer within two weeks. Fixes go to the `main` branch, which is the only supported version.

## What matters most

- Sign-in, sessions and access to another person's data in `backend/`
- Accepting a score that its recorded typing does not support
- Running code through a passage, practice pack, theme or font that someone shared
- Secrets in the repository or in a build

A score in browser storage can be edited by its owner. That is expected: only results the server has replayed count as verified, and even then replay cannot prove that a person did the typing.

## Running your own copy

Keep `backend/config.php` outside the public folder, set your own `app_key`, use HTTPS with secure cookies, and give the app's database user only the rights listed in the [PHP guide](docs/PHP_XAMPP_SETUP.md). Values starting with `VITE_` end up in the browser, so never put a secret there.
