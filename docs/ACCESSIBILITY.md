# Accessibility

The goal is [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA. We do not claim that the app meets it, because automated checks find only part of the problems and no full manual audit has been done.

## What is in place

- Everything works with a keyboard, with visible focus. During a test, Tab then Enter restarts.
- The typing area is a normal text field, so system keyboards, input method editors and on-screen keyboards work.
- Mistakes are shown with more than color. Charts have a table with the same data.
- The app follows the reduced motion setting, and the opening animation can be skipped or turned off.
- Main controls are at least 44 pixels high.
- Pages fit a 320 pixel wide screen without sideways scrolling.

## What is checked automatically

The browser tests run [axe](https://github.com/dequelabs/axe-core) with the WCAG 2.0, 2.1 and 2.2 A and AA rules on every main page, at phone and desktop widths, and on the package's React example.

```sh
npm run test:e2e -- accessibility-audit navigation-accessibility practice-packs
npm run test:toolkit
```

## What still needs people

- NVDA, JAWS, VoiceOver and TalkBack. How a passage is read while typing matters most.
- Voice control and switch access.
- Physical phones and tablets.
- The games. Fast visual play is hard to make equal for blind players, so they are not a requirement for any lesson.

Found a barrier? Use the accessibility form when you [open an issue](https://github.com/dev3434patel/typing-forge/issues/new/choose), and mention your browser and assistive technology.
