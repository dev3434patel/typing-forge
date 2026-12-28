# Maintaining SparowTyping

Maintainer: [Dev Patel](https://github.com/dev3434patel).

## Review a pull request

1. Is it something the project wants? Say no early and kindly.
2. Do the checks pass? A random failure is a bug to fix, not a reason to press the button again.
3. Does it change scoring or replay? Then it needs an agreed issue, PHP parity and unchanged results for old sessions.
4. Does it store or send new data? Compare it with [the privacy rules](PRIVACY.md).
5. For text, fonts, images and word lists: where did they come from, and does the license allow it? Add them to [ATTRIBUTION.md](../LICENSES/ATTRIBUTION.md).
6. New dependency? Check its license, size and upkeep first.

Dependency updates arrive once a month in groups. Read the notes for major versions.

## Versions

The app and the package have separate versions.

- **App**, in `package.json`: major for changes that affect saved data or hosting, minor for features, patch for fixes. Tag as `v3.1.0`.
- **Package**, in `packages/core/package.json`: [semantic versioning](https://semver.org/) for what `src/toolkit/` exports. Any change to a score is at least a minor version before 1.0 and a major version after. Tag as `core-v0.1.0`.

Never move a tag or invent an old release.

## Release the app

1. `main` is green.
2. Move the notes under "Unreleased" in [CHANGELOG.md](../CHANGELOG.md) to the new version, and update `package.json`.
3. Run `npm run release` with `SPAROWTYPE_SITE_URL` set. It needs PHP.
4. If there are new files in `backend/migrations/`, back up the database and apply them before the new code goes live. Say so in the release notes.
5. Merge, tag, and create the GitHub release from the changelog.

Merging to `main` updates the public site through Vercel.

## Publish the package

Once, before the first time: npm has to know the name `sparowtype`, because `@sparowtype/core` needs it. Either sign up with `sparowtype` as the user name, or create a free organization with that name. Turn on two-factor authentication.

1. Update the version and [its changelog](../packages/core/CHANGELOG.md).
2. `npm run test:toolkit`
3. `cd packages/core && npm publish --access public --dry-run`, and read the list of files.
4. Run it again without `--dry-run`. A published version cannot be replaced, only followed by a new one.
5. Update the notes about npm in the main README and `docs/IMPACT.md`, then tag the commit you published from.

Before the first version, also replace the note "not on npm yet" in the package README with `npm install @sparowtype/core`, because npm shows that file.

## What works with what

| | Supported |
| --- | --- |
| Building the app | Node 22.12 or newer. CI uses 22. |
| Browsers | Current Chrome, Edge, Firefox and Safari. CI runs Chromium, Firefox and WebKit. |
| Server | PHP 8.2 or newer (CI uses 8.3), MySQL 8 or MariaDB 10.4 or newer (CI uses MariaDB 10.11) |
| The package | Node 18 or newer (CI uses 22), React 18 or newer (CI uses 18) |
