# Changelog

Changes to the SparowType app. The library has [its own changelog](packages/core/CHANGELOG.md).
The format follows [Keep a Changelog](https://keepachangelog.com/). No version has been tagged so far; `package.json` has said 3.0.0 since the third design of the app. Work before December 2026 is described in the [archived README](docs/archive/root-reports/README_2026-11-11.md) and the Git history.

## Unreleased

### Added
- MIT license.
- `@sparowtype/core`, the typing engine as a package, with a React hook and two tested examples. Not published yet.
- Practice packs: open and save passages as files in custom practice.
- Guides for contributors, issue forms and a check for broken documentation links.

### Fixed
- The typing test and the lessons no longer count a half-typed Hindi or Gujarati letter as a mistake. English scoring and saved results are unchanged.
- The footer ad no longer pushes pages wider than a phone screen.
- An ad slot no longer resizes itself inside its own resize event, which made browser tests fail at random in WebKit.

### Security
- Vite updated to 7.3.8 for [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7), which affects the development server.

### Changed
- Checks run once for each pull request instead of twice.
