# SparowType game experience upgrade

## Brief and research

Improve the existing Signal Run and all eight arcade games so that the playfield, target, actual input, and outcome are easy to understand on desktop and mobile. Keep the SparowType wordmark, existing fonts, theme preferences, and canonical typing evidence.

Relevant skills installed and applied on 12 November 2026 are `frontend-design` from Anthropic and `playwright-interactive` from OpenAI. The current OpenAI skill catalog no longer contains the previously published `develop-web-game` path, so the implementation uses the available design and persistent-browser skills alongside this project's existing game tests.

| Primary source | Finding | Product decision |
| --- | --- | --- |
| [Z-Type developer article](https://phoboslab.org/log/2011/01/z-type), checked 12 Nov 2026 | Typing drives the shooter directly. | Put readable target words and visible per-letter progress inside the playfield. Use original scene art and existing game rules. |
| [Monkeytype](https://monkeytype.com/about), checked 12 Nov 2026 | In-place typing feedback and attempt accuracy keep corrections understandable. | Show the actual draft, matching prefix, next expected character, and corrected-error cost together. |
| [Game Accessibility Guidelines on text size](https://gameaccessibilityguidelines.com/use-an-easily-readable-default-font-size/), checked 12 Nov 2026 | Small game text obstructs play, especially on small screens. | Increase target text, maintain contrast, and fit labels to the available canvas width. |
| [Game Accessibility Guidelines on flashing](https://gameaccessibilityguidelines.com/avoid-flickering-images-and-repetitive-patterns/), checked 12 Nov 2026 | Repetitive high-contrast motion can obstruct access. | Replace constant grid decoration and hit shake with restrained, action-linked feedback and a quieter reduced-motion presentation. |

## Design plan

The main composition is a game stage with its input dock attached. The scene carries the visual identity. Controls and measurements provide a quiet frame around it.

- Palette foundations use ink `#07070A`, graphite `#0E0E14`, raised graphite `#151520`, paper `#EDEDF2`, sky blue `#27AAE1`, and the existing brand lime `#C6FF3D`. Actual surfaces and text resolve through the established theme variables so light themes remain supported. Individual game accents identify their worlds.
- Sora supplies headings and game results, Inter supplies controls, and JetBrains Mono supplies targets and actual input.
- Left-align navigation, objectives, controls, and the dock's current target. Group speed, accuracy, score, and time into one HUD.
- Give every game an original scene identity. Avoid an identical rectangular grid treatment across the collection.
- Show the relevant play controls and primary input together. Move detailed evidence and export information into the result's secondary area.

```text
Collection                         Active game
wordmark / navigation              game title        sound / pause / finish
headline + featured preview        WPM   accuracy   score   active time
game previews + purpose            +----------------------------------+
local best when present            |          readable game world     |
                                   |      current target and progress |
Ready game                         +----------------------------------+
game preview | difficulty / run     | attached native typing input     |
instructions | Play button          +----------------------------------+
```

The initial proposal's generic numbered cards and repeated technical badges have been removed from the plan. A preview should show the kind of interaction a game offers. The collection retains actual device bests and gives a clear first-run state when no result exists.

## Accuracy contract

1. The canonical controller supplies every speed and accuracy measurement.
2. Every inserted unit remains an attempt, including mistakes later corrected. Game score, powerups, and visual effects create no typing credit.
3. Preparation and modifier keys leave the clock ready. The first inserted character, including a wrong character, starts the run.
4. Pause excludes paused time. Resume keeps the same target and actual draft.
5. Wrong-key feedback identifies the actual entered key and the expected character at the first mismatch.
6. IME drafts remain provisional until composition commits. Paste/drop and repeated composition echoes retain the existing guard behavior.
7. Results distinguish game score, credited WPM, raw WPM, and attempt accuracy with useful language.

## QA inventory

| Claim or control | Functional check | Visual check |
| --- | --- | --- |
| Collection and ready view | Open all eight games and difficulty/run controls. | Desktop and 390 px initial viewport, readable previews and reachable Play button. |
| Game-first layout | Start a run and focus native input. | Scene, HUD, and typing dock read as one interface. |
| Each game scene | Start and type in every mode. | Distinct scene identity, legible labels, correct state-linked effects. |
| Actual wrong input | Insert a wrong key, correct it, and finish a target. | Actual draft and expected character remain clear. |
| Accuracy | Compare canonical attempts and result/export metrics. | Corrected errors remain visible in result explanations. |
| Ready clock | Wait, press modifiers, then type a first wrong/right key. | The ready state clearly prompts the first character. |
| Pause/resume | Exercise Escape, Pause, Resume, blur, and visibility changes. | Overlay preserves target context and offers a clear resume action. |
| Sound and volume | Toggle on/off and vary volume after a gesture. | Accessible labels and visible state. |
| Focus presentation | Toggle both directions. | Quieter effects and readable targets. |
| Powerups and tower upgrades | Exercise enabled and unavailable states. | Controls remain visible and distinguish their availability. |
| Results and retry | Finish, export, share, and start another run. | Coherent result hierarchy with measured data. |
| Mobile input | Type with native input and exercise composition/deletion. | Portrait and landscape layouts, space for the soft keyboard. |
| Themes and reduced motion | Inspect dark/light and reduced motion. | Contrast, focus rings, stable targets, restrained effects. |
| Dense scene | Allow multiple threats to appear and resize. | Target words remain readable and within the stage. |
| Workspace changes | Clear data or leave while active. | Recovery state is understandable and stale results stay discarded. |

Two exploratory checks cover resizing during a partially typed word and pausing before the first character. Final verification records will describe observed outcomes and remaining limitations.

## Implemented changes

1. Rebuilt the collection with original SVG previews for every game, useful objectives, a daily featured pick, and a responsive card layout. The game engine still loads only after Play.
2. Replaced the oversized active-game introduction with a compact title, options menu, five-metric HUD, playfield, and attached native typing dock. Portrait and landscape have different layouts; landscape puts the scene beside the input. The scene also responds to the visual viewport changing size.
3. Increased target text from 17 px to 21–24 px, with fitting for unusually long labels. Typed prefixes and the next character are visible both in the scene and input dock. Incorrect input shows the actual attempted key and marks the native field invalid.
4. Added collision-aware target placement. Locked targets receive first priority, followed by the nearest threats. Leader lines preserve the relationship to an actor's position. If an arena is physically too small for every label, a count identifies additional approaching targets; the full target list remains available. Placement never mutates game entities or awards credit.
5. Replaced the shared rectangular-grid scene with a ship and horizon, measured race lanes, daily route, rhythm pulse, lane turrets, larger snake board, climbing platforms/lava, and a distinct boss. Removed the 40 ms visual freeze after a completed word and full-scene hit shake. Reduced motion and Focus Mode retain quieter presentation.
6. Corrected expected-letter feedback to use the actual recorded incorrect attempt. A mixed composition such as `cxt` against `cat` now names `x` and expected `a`, rather than inferring the expectation from the final draft length.
7. Added one-click replay. Every retry creates a new controller, clock, and attempt history. A daily retry intentionally keeps its daily passage/seed while mounting a fresh run. Focus Mode carries over.
8. Simplified the result hierarchy, removed duplicate live/final metrics, kept measured attempts and exports, and moved formula/session details into a disclosure. Null accuracy/consistency now display a dash without a stray percent sign.
9. Tightened Signal Run's scene, progress, word, and native input layout. Its traveller now follows completed beacons. All 18 gates and the existing scoring model remain intact.
10. Corrected an existing CSS-token mismatch: `--border` holds an RGBA color, so wrapping it in `hsl()` silently removed borders. Game styles now use the established HSL `--ui-border`; native input uses the stronger input-border token. Games navigation now stays selected on collection and individual arcade routes.

## Final verification — 12 November 2026

The compiled frontend-only build was served locally on port 5187. Its offline version is `97af216b724e04b24a27`. These checks do not certify the hosted PHP database, account authentication, or public leaderboards.

| Area | Status | Test performed | Observed result |
| --- | --- | --- | --- |
| Whole-project unit suite | PASS | `npm run test:run` | 116 files, 2,887 tests passed. Includes game modes, canonical evidence, fuzz/limits, corrections, timing, and the new placement regressions. |
| Type safety | PASS | `npm run typecheck` | Application, Node, domain, and portable checks passed. |
| Lint | PASS WITH WARNINGS | `npm run lint` | Zero errors; nine existing Fast Refresh export warnings outside the new game components. |
| Production build | PASS | Vite build to an isolated delivery directory | Build completed. Existing dependency-comment, shared quote import, and large Three.js chunk notices remain. |
| Four-browser regression | PASS | 27 scenarios each in Chromium, WebKit, Firefox, and installed Edge | 108 passed; zero skipped, unexpected, or flaky results. Final run took about 101 seconds. |
| Collection and navigation | PASS | Eight links, active Games tab, engine lazy-loading assertion | All routes work; collection does not load the player before Play. |
| Word Invaders | PASS | Real input, wrong attempt, completion, JSON export, automated accessibility, portrait fit | Attempt counts and exported accuracy matched the typed word plus the deliberate error. |
| Ghost GP | PASS | Same evidence checks in landscape; mobile and compact-race screenshots | Bots are labelled, shown in light gray, and distinct from the player; displayed progress stays measured. |
| Daily Gauntlet | PASS | Evidence checks and one-click retry | Retry resets attempts/time while retaining the daily challenge. |
| Rhythm Typing | PASS | Evidence checks, timing-model unit tests, visual review | Pulse and target remain readable; beat timing does not change typing correctness. |
| Key Tower Defense | PASS | Evidence checks, mode tests, three-lane visual review | Correct target type appears in the dock; word labels and turrets remain readable. |
| Snake Words | PASS | Evidence checks, steering tests, mobile visual review | The board uses the scene height; the actual next direction is visible in the typing dock. |
| Lava Rise | PASS | Evidence checks, model tests, platform/lava visual review | Words build progress; measured accuracy remains independent of game score. |
| Boss Duel | PASS | Evidence checks, duration/win-rule unit tests, visual review | Player/BOT progress is distinct; the 90-second/95% rule remains visible. |
| Signal Run | PASS | Full 18-gate journey, all stages, corrected errors, paused/resumed word, paced deadline, native replacement, IME, cross-tab records | All flows passed in all four browser projects. |
| First-character timing | PASS | Wait/modifiers/backspace/pre-typing pause and first wrong/right character | Preparation spends no test time; the first actual insertion starts it. |
| Accuracy and IME | PASS | Wrong/correct/mixed-composition unit tests and native browser edit tests | Original mistakes remain counted, provisional composition is not scored twice, expected-letter hint uses recorded evidence. |
| Pause and resize | PASS | Escape, Resume, resized partially entered word, volume/Focus controls | Draft and accuracy survive; the input resumes focus. |
| Small viewport fit | PASS | Canvas/input bounds at 360×640, 390×844, 844×390, and 1440×900; all eight game flows also check fit | Scene and native input fit together, without horizontal page overflow. |
| Dense targets | PASS | Seven-threat mobile scene staged with about 22 simulated active seconds; small-arena saturation and placement unit tests | Labels remain separated, selected word stays visible, and placement leaves simulation state unchanged. |
| Result and replay | PASS | Completed run, image/JSON export, repeated run, daily repeated run, retained Focus Mode | Fresh clock and empty attempt history; no duplicate live metric panel. |
| Share image | PASS | Browser download and PNG header/dimension inspection | Valid 1200×630 PNG. Native mobile sharing is not covered by this download check. |
| Light/dark presentation | PASS, TARGETED | Eight mobile game screenshots; light playing/result screenshots and light-state automated checks | Readable text and visible input feedback; no violations in the targeted light checks. |
| Automated accessibility | PASS, TARGETED | Axe WCAG 2 A/AA, 2.1 A/AA, and 2.2 AA tags on exported-result journeys in every game/browser; additional light playing/result checks | Zero reported violations. This is not a full manual WCAG conformance certification. |
| Sound controls | PASS, TARGETED | User-gesture enable/mute, `aria-pressed`, volume keyboard changes | Control state and volume respond correctly; audible quality was not assessed. |
| Powerups and upgrades | PASS, ENGINE | Existing game-mode/canonical/fuzz tests; initial available/disabled control rendering | Existing rules and credit separation pass. A complete earned-powerup/tower-upgrade touch journey is UNVERIFIED. |
| Bundle budgets | PASS | Existing bundle-check rules pointed at the isolated build, without changing thresholds | Initial practice 163,247 gzip bytes; arcade route 12,502; player graph 30,354; deferred intro 168,001, below its 220,000-byte budget. Arcade remains absent from initial typing practice. |
| 3D intro preservation | PASS, SOURCE/ASSET CHECK | Git file scope and SHA-256 comparison to the existing built assets | Keyboard scene and bloom bundles are byte-identical. No intro quality settings or geometry were changed. |
| Physical phones and native assistive tech | UNVERIFIED | No physical iOS/Android or native screen-reader playthrough in this environment | Browser-emulated viewport/input checks do not substitute for these devices. |
| Lighthouse, real-device INP, sustained FPS, capacity | UNVERIFIED THIS PASS | No new lab benchmark or capacity result claimed | The work passes functional/build/bundle checks; it does not establish new latency or Lighthouse numbers. |
| Live backend, multiplayer, hosted database | OUTSIDE THIS PASS | No live account creation or database mutation | Existing hosting issues must be assessed separately from the local game redesign. |

The earlier development-server run hit two initial WebKit heading assertions while the workspace loader was still fetching development modules. Trace inspection showed the loading screen rather than an in-game exception. The final compiled build passed every WebKit case with the existing timeouts unchanged. This result does not prove that every development-server cold load will finish inside five seconds.

## Evidence and reproduction

Local artifacts are in `delivery/game-experience-2026-11-12/`: the isolated build, `browser-results.json`, an adapted copy of the unchanged bundle checker, and screenshots for all eight game scenes, dense targets, collection, light results, and compact race lanes. This delivery directory is ignored by Git. The two unrelated pre-existing test edits in `e2e/live-keyboard.spec.ts` and `e2e/studio-polish.spec.ts` were preserved.

Applied skill sources:

- [frontend-design](C:/Users/DELL/.codex/skills/frontend-design/SKILL.md): design planning, intentional scene identity, and screenshot critique.
- [playwright-interactive](C:/Users/DELL/.codex/skills/playwright-interactive/SKILL.md): persistent browser QA, real input, viewport inspection, dense-state and off-happy-path review.
- [skill-installer](C:/Users/DELL/.codex/skills/.system/skill-installer/SKILL.md): discovery and installation from the official source repositories.

Run the existing quality checks from the repository root:

```powershell
npm run typecheck
npm run lint
npm run test:run
```

With the compiled local preview running, reproduce the browser checks:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:5187'
$env:PLAYWRIGHT_BROWSERS = 'chromium,webkit,firefox,edge'
npx playwright test e2e/arcade.spec.ts e2e/games.spec.ts e2e/game-experience.spec.ts --workers=2
```

The main remaining verification work is physical phone keyboards, native screen readers, long earned-powerup playthroughs, and device-level performance measurements. Game evidence and local bests remain local practice; this upgrade does not create a verified public game ranking.
