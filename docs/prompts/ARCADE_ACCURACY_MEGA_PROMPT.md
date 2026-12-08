# SparowType — Arcade, Input & Accuracy Overhaul
## Mega Prompt for the coding agent (paste this whole file at the repo root)

> **How to use:** Save this file as `docs/prompts/ARCADE_ACCURACY_MEGA_PROMPT.md` in the SparowType repo and tell your coding agent:
> *"Read docs/prompts/ARCADE_ACCURACY_MEGA_PROMPT.md completely, then execute it phase by phase. Stop at every GATE, run the listed checks, and report real output before continuing."*
>
> It is written to be executed in order. Each phase has a goal, exact requirements, acceptance criteria, and a gate. Numbers marked **(tune)** are researched starting values that must be adjusted by playtesting, not treated as final truths.

---

## 0. Role and mission

You are a senior game engineer, gameplay designer, and typing-metrics specialist working inside the **SparowType** repository (React 18 + TypeScript + Vite + Tailwind v4 frontend, native PHP + MySQL backend, Vitest + Playwright + PHP parity suites).

Your mission has three parts, in this priority order:

1. **Input that feels perfect.** Every keystroke in every game is captured, interpreted, and shown on screen correctly, instantly, and predictably — on desktop keyboards, laptop keyboards, non-QWERTY layouts, IME/dead keys, and mobile soft keyboards.
2. **Accuracy that is provably correct.** One canonical, documented, research-grounded metric definition shared by the practice test, lessons, races, every arcade game, and the PHP backend — verified by golden fixtures and simulated typists with known ground truth.
3. **A Typing Arcade that looks and feels hand-crafted, not AI-generated.** It must be more polished, more readable, more satisfying and more useful for learning than ZType (zty.pe), which is the reference bar for browser typing shooters.

You are not done when it compiles. You are done when every gate in §15 passes with real, pasted output and the manual playtest checklist in §15.6 has been completed.

---

## 1. Ground truth about this repo (read before touching code)

Confirm each of these by reading the files; do not assume. If something here is wrong, say so in your report and follow the code.

- **Arcade (8 modes):** Word Invaders, Ghost GP, Daily Gauntlet, Rhythm Typing, Key Tower (Defense), Snake Words, Lava Rise, Boss Duel. Core files include `src/games/**/arcade-machine.ts`, `ArcadePlayer.tsx`, `ArcadeScene.tsx`, `ArcadePage.tsx`, `arcade.css`, `NativeGameInput.tsx`, `native-game-guards.ts`, `modes.test.ts`.
- **Signal Run** on `/games` (`SignalRun.tsx`, `games.css`), plus the **Accuracy Challenge**.
- **Live keyboard:** `LiveKeyboard` component + `live-keyboard.css` (uses `data-expected-key`, `data-pressed-key`).
- **Result explanations:** `ResultEvidence.tsx` (already shows KSPC).
- **Accuracy pipeline:** the current "forge-v3" pipeline in `src/domain/**`. The nine root `ACCURACY_*.md` files describe the **superseded Feb-2026 legacy-v2 pipeline** — do not use them as a spec. `ProfessionalResultsScreen.tsx` has zero imports (dead code).
- **Backend:** `backend/src/**` services for session replay validation, races, arena, progression; parity/contract suites in `backend/tests/` (last known: 2,104/2,104 passing).
- **Quality gates already in place:** `npm run typecheck`, `npm run lint`, `npm run test:run`, `npm run build`, `npm run check:bundle`, Playwright `e2e/` (arcade, arcade-data-isolation, game-experience, games, game-data-controls specs), `npm run release`.
- **Recent fixes you must not regress:** cross-tab discard notice, phantom missed chars on unmatched first key, stray Enter / mobile `insertLineBreak` blocking, stale draft on external target clear, Caps Lock live release detection, paste/drop warning auto-clear.

**Before Phase 1, write `docs/arcade/BASELINE.md`** containing: current screenshots of all 9 games at 1440×900, 1280×720, 390×844 portrait and 844×390 landscape; current test counts; current bundle sizes for the arcade route and player; and a list of every place in the codebase that computes accuracy, WPM, errors, or score (file + function + formula as written).

---

## 2. Non-negotiable rules

1. **One source of truth for metrics.** No game, page, or PHP service may compute accuracy/WPM with its own private formula. All go through the canonical module from §5 (TS) and its PHP twin, checked by shared golden fixtures.
2. **Game logic is deterministic and lives outside React.** The simulation consumes timestamped input intents and a seeded RNG. React renders HUD and screens; the canvas renders the world. No per-frame React re-renders.
3. **Never lose or invent a keystroke.** Every physical character-producing press results in exactly one intent or exactly one documented rejection (repeat, composition-in-progress, modifier shortcut, paused). This is tested.
4. **No copying.** Do not copy ZType's code, art, sounds, music, fonts, name, or word lists, or any other game's assets. Learn from design principles only. Use only assets that are original or under a license that permits this use, and record each asset's license in `docs/arcade/ASSETS.md`.
5. **Honest reporting.** Report only checks you actually ran, with their real output. If something is not done, list it under "Not done" with the reason. Never write "100%", "perfect", or "world-class" in reports — write the measured numbers.
6. **Budgets.** Keep the arcade lazy-loaded and out of the initial practice bundle (`arcadeAbsentFromInitialPractice: true`). Any new dependency needs a one-line justification and its gzip cost in the report. Prefer zero new runtime dependencies.
7. **Accessibility is a feature, not a phase.** Reduced motion, photosensitivity limits, and readable text apply from the first commit of every phase.
8. **Small, reviewable commits.** One concern per commit, conventional commit messages, tests in the same commit as the behavior they cover.

---

## 3. Research brief — what the best games teach (and how we beat them)

Use this section as design rationale. Cite it in code comments only where a rule would otherwise look arbitrary.

### 3.1 ZType (phoboslab, 2011 — the reference bar)
Verified from the author's own write-ups:
- **Unambiguous targeting.** If two enemies share a first letter, the game locks onto the one closer to the player, and the spawner tries to pick a first letter no other live enemy is using.
- **Feel over realism.** Every shot has a visible and audible effect and every hit produces an explosion; hitboxes are much smaller than sprites; the stated principle is to always decide in the player's favor and, when unsure about difficulty, to err on "too easy".
- **Restraint in audio.** Only four sound effects, chosen specifically to stay pleasant during very fast typing.
- **Visual identity.** Glow via additive blending (Geometry Wars-inspired), a two-layer background (static gradient + slowly scrolling tilted grid to suggest progress), and bitmap fonts so text looks identical in every browser.
- **Mobile lessons.** Custom on-screen keyboard instead of the system one; only one word per starting letter on screen; starting letters spread across the layout to avoid neighbor-key mis-taps; enlarged hit area for the next valid key; release-based input with a short-tap correction.
- **EMP:** Enter triggers a limited-charge area clear (per third-party guides; verify behavior yourself by playing, don't copy it blindly).
- **Its weaknesses — our opportunity:** the author admitted the difficulty "plateaus at a certain level"; ZType is a pure arcade game with no learning layer (no weak-key analysis, no accuracy coaching, no error taxonomy, no progress over time), it is ad-supported, and it offers little accessibility configuration.

> Note: `ztype.com`, `z-type.pages.dev`, and similar sites are third-party clones, not phoboslab's game. Reference only zty.pe / phoboslab.org.

### 3.2 The Typing of the Dead: Overkill
Typing without missing letters fills a revolver-chamber meter that acts as a score multiplier. **Lesson:** make the *accuracy streak* the multiplier, visible as a physical object in the HUD, not a number.

### 3.3 Epistory — Typing Chronicles
Forgiving input (no backspace required, wrong letters don't destroy progress), elemental powers switched by *typing the power's name* so hands never leave home row, adaptive difficulty that learns from the player's speed, and support for QWERTY, QWERTZ, AZERTY, BEPO, Dvorak, Workman and Colemak. **Lessons:** every action reachable by typing; difficulty adapts per player; layout support is a first-class feature.

### 3.4 Nitro Type / TypeRacer
Car moves only on correct text; bots matched near your average WPM fill empty races; Nitro Type's "nitro" skips a word but does not raise WPM (so the metric stays honest). TypeRacer's practice "ghosting" lets you race your own previous runs. **Lessons:** bots/ghosts calibrated to the player; power-ups must never corrupt measured skill.

### 3.5 Monkeytype / Keybr (metric and learning standards)
- Monkeytype: WPM = characters in correctly typed words (including spaces) ÷ 5, normalized to 60 s; raw WPM includes incorrect words; accuracy = % of correctly pressed keys; consistency from the coefficient of variation of raw WPM mapped to 0–100.
- Keybr: per-key statistics for every keypress, a *target letter* (the weakest) included in every generated word, new letters unlocked only after target speed is reached.
- **Lesson:** our arcade must feed and consume the same per-key model as Learn mode — games become targeted practice, which ZType never does.

### 3.6 HCI research — the accuracy standard
Soukoreff & MacKenzie (CHI 2003) split errors into **corrected** (committed then fixed — invisible in final text) and **uncorrected** (left in the text), and unify them as **Total Error Rate = Corrected Error Rate + Uncorrected Error Rate**, alongside KSPC. This is the canonical framework for §5.

### 3.7 Game-feel canon
Jonasson & Purho, *Juice it or lose it* (2012) and Nijman, *The Art of Screenshake* (2013): tweening, impact effects, hit reactions, permanence, camera lerp, screenshake, hit-pause, recoil — each small, layered, and tied to a gameplay event. Counter-point (also from this canon): juice must echo the core action; uniform shake for every event destroys its meaning. Hit-stop works around 60–120 ms; longer reads as lag.

### 3.8 Accessibility standards
WCAG 2.3.1: nothing flashes more than three times in any one-second period (red flashes are especially risky). Xbox Accessibility Guideline 118 adds flash-area (~20% of screen) and pattern rules. WCAG 2.2.2: moving content > 5 s needs pause. Honor `prefers-reduced-motion`.

### 3.9 Input platform facts
`KeyboardEvent.code` identifies the physical key independent of layout; `key` gives the produced character. During IME composition, key events carry `isComposing = true`; `beforeinput` exposes `inputType` (e.g. `insertText`, `insertLineBreak`, `deleteContentBackward`) and is cancelable for most types.

### 3.10 Prior art and patents (context only)
- US 6,669,562 ("Game device") describes a keyboard typing game where words are shown with enemy characters and correct input in time defeats them — the genre is long-established prior art.
- Keystroke-dynamics literature and patents (e.g., US 8,763,127 on keystroke-based bot detection; surveys of hold-time/latency features) inform the **plausibility checks** in §5.6.
- Do not implement any specific patented claim. Using general, long-public game mechanics is the intent. (This is not legal advice; flag anything you are unsure about.)

### 3.11 Market signal
Google Trends could not be queried as data from the research environment, so do not invent trend numbers. Competitive-traffic signals show the established players are TypingClub, Typing.com, Monkeytype, Keybr, 10FastFingers, TypeRacer and Nitro Type — learning platforms plus competitive racing. **Positioning:** SparowType's arcade wins by being the only one that is simultaneously a *great arcade game* and a *measurable, adaptive trainer*.

### 3.12 How we beat ZType — the explicit scorecard
| Dimension | ZType | SparowType target |
|---|---|---|
| Targeting clarity | Unique first letters, nearest lock | Same + visible reticle, lock-release rule, layout-aware letters, zero ambiguous states (tested) |
| Difficulty | Plateaus | Adaptive director in a flow band, never plateaus, never spikes |
| Learning | None | Weak keys injected into words, per-key heatmap after every run, feeds Learn mode |
| Accuracy truth | Simple % | TER/CER/UER/KSPC + keystroke accuracy, identical in TS and PHP |
| Results | Score | Grade, PB delta, weakest keys, missed words, replay ghost, "Retry" on one key |
| Accessibility | Minimal | Reduced motion, flash-safe, colorblind-safe, text scale, slow mode, remappable specials |
| Mobile | Custom keyboard | Same principles + our own soft-keyboard handling and portrait layouts |
| Monetization noise | Ads | None in play surface |
| Variety | One mode | 9 distinct, coherent games under one visual language |

---

## 4. PHASE 1 — Unified input engine (the heart of everything)

**Goal:** one input layer used by all 9 games and the Accuracy Challenge, replacing per-game key handling. Keep `NativeGameInput` as the DOM host if it is sound, but route everything through the controller below.

### 4.1 Architecture
Create `src/games/input/`:
- `TypingInputController.ts` — framework-free class. Attaches to one focusable host element (the existing native `<textarea>`), listens to `keydown`, `keyup`, `beforeinput`, `input`, `compositionstart/update/end`, `paste`, `drop`, `blur`, `focus`, `visibilitychange`.
- `intents.ts` — the only thing games receive:
  ```ts
  type InputIntent =
    | { kind: 'char'; char: string; code: string | null; t: number; source: 'key' | 'ime' | 'soft' }
    | { kind: 'backspace'; t: number }
    | { kind: 'commit'; t: number }            // Enter/Space where the mode defines it
    | { kind: 'special'; action: 'pause' | 'emp' | 'release-lock' | 'retry' | 'menu'; t: number }
    | { kind: 'rejected'; reason: 'repeat' | 'composing' | 'shortcut' | 'paused' | 'paste' | 'blurred'; raw: string; t: number };
  ```
- `useTypingInput.ts` — thin React hook that owns the controller lifecycle and exposes focus state, Caps Lock state, layout hint, and the last rejection reason for the HUD.

### 4.2 Event rules (exact)
1. **Timestamp** every intent with `event.timeStamp` mapped to `performance.now()` space — never `Date.now()`.
2. **Desktop char path:** on `keydown` with a single-character `key`, no Ctrl/Meta/Alt (AltGr allowed — detect via `getModifierState('AltGraph')`), and `!isComposing` → emit `char` and `preventDefault()` so the textarea never accumulates text. `code` is recorded for per-physical-key stats and heatmaps.
3. **Key repeat:** `event.repeat === true` → `rejected:'repeat'` (setting "Allow key repeat" defaults off in games).
4. **IME / dead keys / soft keyboards:** do not preventDefault during composition. On `compositionend` (or `beforeinput insertText` when keydown gave `key === 'Unidentified'` / `'Process'`), emit one `char` per committed grapheme (`Intl.Segmenter`), `source:'ime'|'soft'`. Dedupe: if a `keydown` already emitted the same char within 50 ms **(tune)**, drop the duplicate.
5. **Line breaks:** `insertLineBreak` / `insertParagraph` / Enter → `commit` only in modes that use commit (Signal Run, Boss Duel phrases); otherwise `special:'emp'` in Word Invaders, else ignored with no accuracy effect. (Preserves the existing guard behavior.)
6. **Backspace:** `deleteContentBackward` or Backspace key → `backspace`. Each mode declares its policy (§4.4).
7. **Paste/drop:** always `rejected:'paste'`, never counted as typed text, warning auto-clears on next valid key (existing behavior).
8. **Escape** → `special:'pause'`. **Tab** is never trapped outside of play; during play it is reserved for `special:'release-lock'` only if the user enabled that binding.
9. **Focus loss / tab hidden** → auto-pause within one frame; resume requires an explicit key (Space/Enter) with a 3-2-1 countdown (skippable in settings) so the first keystroke after resume is never an error.
10. **Caps Lock:** read `getModifierState('CapsLock')` on every key event; HUD warns while on. Matching is case-insensitive by default (setting: "Case-sensitive mode" for advanced players and Boss Duel phrases).
11. **Unicode normalization:** normalize both target text and typed chars to NFC; treat curly quotes/apostrophes and their ASCII forms as equal by default (setting to make strict).

### 4.3 Targeting rules (all target-based games)
- **No lock:** a `char` is matched against the *first remaining letter* of each live target. If one matches → lock it. If several match → lock the one closest to its fail line (time-to-impact, not pixel distance). If none match → it is a **stray** keystroke (counted as an error, shown as a small "miss" spark at the cannon; never removes progress anywhere).
- **Locked:** only the locked target's next letter is valid. Wrong char → error on that target's expected letter; progress is kept; combo breaks.
- **Spawner guarantee:** among live targets, first letters are unique (Normal difficulty). Hard mode may relax this, but the tie-break above always applies. Test it with 10,000 seeds.
- **Layout-aware first letters:** first letters of simultaneously live targets should not be physically adjacent on the player's layout (use `code` adjacency from the active layout map). Required on mobile, preferred on desktop.
- **Lock release:** `special:'release-lock'` (default Backspace on an untouched locked word, or Tab if bound) releases the lock, keeps typed progress on that target, costs the combo. Document this in the tutorial.
- **Lock visibility:** the locked target always shows a reticle/bracket and its next letter is emphasized; all other labels dim to ~70% opacity **(tune)**.
- **Stale draft rule:** if the locked target is destroyed externally (EMP, boss, wave end), clear the draft and the lock in the same frame (preserve the existing fix).

### 4.4 Per-mode backspace policy (declare in each mode's config)
| Mode | Backspace | Rationale |
|---|---|---|
| Word Invaders, Key Tower, Lava Rise, Snake Words | Not needed (letters can't be "wrong" in the buffer). Backspace = release lock. | Forgiving shooter input (ZType/Epistory). |
| Ghost GP, Daily Gauntlet | Required to fix errors, Monkeytype-style; corrected errors tracked. | Mirrors real typing; feeds CER. |
| Rhythm Typing | Disabled; wrong key = miss judgement. | Timing game. |
| Boss Duel | Phrase attacks require correction; boss "glitch" words may forbid backspace (telegraphed). | Variety, still fair. |
| Signal Run | Keep current word-buffer model; backspace edits buffer; Enter commits. | Existing design. |

### 4.5 Latency budget
- keydown → visible change on screen: **next animation frame** (≤ 16.7 ms at 60 Hz; ≤ 8.3 ms at 120 Hz).
- keydown → sound start: ≤ 30 ms **(tune)** — pre-decoded `AudioBuffer`s, `AudioContext({ latencyHint: 'interactive' })`, created/resumed on first user gesture.
- No `setState` in the keydown handler path for the game world; push the intent into the simulation queue and let the rAF loop consume it.
- Add a dev-only overlay (`?debug=input`) showing: last 20 intents, rejection reasons, measured keydown→paint latency (p50/p95), FPS, and long tasks.

### 4.6 Layout support
Ship layout maps for QWERTY (US/UK), QWERTZ, AZERTY, Dvorak, Colemak, Colemak-DH, Workman. The live keyboard, adjacency rules, heatmaps and mobile letter spreading use the active map. Auto-detect via `navigator.keyboard.getLayoutMap()` where available; always allow a manual override.

### 4.7 Tests (must exist before the gate)
- Unit: every rule in 4.2–4.4 has a test, including AltGr, dead keys (`´` + `a` → `á`), IME commit of multi-char strings, repeat rejection, paste rejection, duplicate suppression, blur-pause.
- Property test: for random intent streams, `typed + rejected` accounts for every raw event; no intent is emitted twice.
- Playwright: real keyboard typing in Word Invaders, Ghost GP and Signal Run at 4 viewports; mobile emulation using `insertText` and `insertLineBreak` events.

**GATE 1:** all of the above pass; `BASELINE.md` exists; the dev overlay shows p95 keydown→paint ≤ one frame on a mid-range laptop profile (paste the overlay numbers).

---

## 5. PHASE 2 — Canonical accuracy & metrics (whole project)

**Goal:** one metrics module, used by practice, lessons, races, arcade, Accuracy Challenge, and mirrored in PHP.

### 5.1 Module
`src/domain/metrics/canonical.ts` (TS) and `backend/src/Metrics/Canonical.php` (PHP). Both consume the same **keystroke log** format:
```ts
type KeystrokeEvent = { t: number; kind: 'char' | 'backspace' | 'commit'; char?: string; expected?: string | null; code?: string | null; targetId?: string };
```
and the presented text(s) / final transcribed text(s).

### 5.2 Definitions (write these verbatim into `docs/metrics/CANONICAL_METRICS.md`)
Classification follows Soukoreff & MacKenzie:
- **C** — correct characters in the final transcribed text.
- **INF** — incorrect-not-fixed: errors remaining in the final text (minimum string distance between presented and transcribed).
- **IF** — incorrect-fixed: characters typed and later deleted that were errors.
- **F** — fixes: backspace/delete keystrokes.

Then:
- **Total Error Rate (TER)** = (INF + IF) / (C + INF + IF) × 100
- **Corrected Error Rate (CER)** = IF / (C + INF + IF) × 100
- **Uncorrected Error Rate (UER)** = INF / (C + INF + IF) × 100 (so TER = CER + UER)
- **KSPC** = total keystrokes (chars + fixes) / characters in the transcribed text
- **Keystroke accuracy** (the headline "Accuracy %" shown to users) = correct character keystrokes / all character keystrokes × 100. A character keystroke is correct iff it equals the expected character at that moment. Backspaces are neither correct nor incorrect.
- **Net WPM** = (characters in correctly completed words, including the separating spaces) / 5 / minutes. **Raw WPM** = all typed characters / 5 / minutes. Minutes = from first character keystroke to last character keystroke of the run (not from page load), excluding paused intervals.
- **Consistency** = 100 × (1 − clamp(CV of per-second raw WPM, 0, 1)) where CV = stdev/mean, using only full seconds with ≥ 1 keystroke. Document the exact mapping.
- **Burst WPM** = best rolling 5-second raw WPM (window documented).
- **Arcade additions:** *stray rate* (stray keystrokes / character keystrokes), *words completed*, *words missed*, *peak combo*, *time-to-lock* (median ms from spawn to first correct letter), *per-key latency* (median ms from previous keystroke, per `code`).

Display rules: show one decimal for accuracy below 100, never round 99.95 up to "100%" (show "99.9%" unless all keystrokes were correct). Show TER/CER/UER and KSPC in the expandable "How was this measured?" panel (extend `ResultEvidence.tsx`), not on the main card.

### 5.3 Edge cases (each needs a fixture)
Run with zero keystrokes; run ended by death mid-word; pause/resume mid-word; IME multi-char commit; error then correct the same position twice; backspace past a word boundary (practice mode only); target destroyed by EMP while locked (its partial letters count as correct keystrokes but the word is not "completed"); stray keystrokes with no lock; Caps Lock run in case-insensitive mode (no errors); curly vs straight apostrophe; 0.4-second run (no WPM shown below a minimum duration of 2 s **(tune)** — show "—").

### 5.4 Golden fixtures and parity
- `fixtures/metrics/*.json`: ≥ 60 hand-verified cases (input log + presented text + expected outputs). Each expected value is computed by hand in the fixture's `notes` field.
- TS and PHP suites both run every fixture; any mismatch fails the build. Extend the existing parity runner rather than adding a new one.

### 5.5 Simulated typists (ground-truth verification)
Build `src/domain/metrics/sim/typist.ts`: a seeded bot that types a presented text at a chosen WPM (40/80/150), error rate (0/2/5/10%), correction probability (0/50/100%), and timing jitter. Because the bot knows exactly what it did, assert the canonical module reports exactly the true C/INF/IF/F, TER, keystroke accuracy and WPM (±0.01). Run in practice, a race, and every arcade mode through the real input controller (not by calling the metrics function directly).

### 5.6 Backend replay validation & plausibility (anti-cheat)
- Server recomputes every submitted metric from the keystroke log; client numbers are never trusted.
- Plausibility flags (never auto-ban; mark `needs_review`): sustained median inter-key interval below a human floor **(tune, start ~35 ms over ≥ 200 keys)**; inter-key timing variance implausibly low for the speed; zero keydown/keyup hold-time variation where hold times are logged; WPM above an absolute cap; log timestamps non-monotonic; paste events present in a ranked run.
- Store flags with reasons; show "Unverified" badges on leaderboards for flagged runs.

### 5.7 Cleanup
Move the nine root `ACCURACY_*.md` files to `docs/archive/accuracy-legacy-v2/` with a README that says they are superseded by `docs/metrics/CANONICAL_METRICS.md`. Delete `ProfessionalResultsScreen.tsx` after confirming zero imports.

**GATE 2:** every call site found in `BASELINE.md` now uses the canonical module; all fixtures pass in TS and PHP; simulated-typist assertions pass in all modes; paste the summary table.

---

## 6. PHASE 3 — Visual identity: hand-crafted, not AI-generated

**Goal:** one art direction for the whole arcade that a person would recognise as deliberate.

### 6.1 Art direction: "Vector Instrument"
A precise, vector-line arcade look in the lineage of Tempest/Asteroids/Geometry Wars (which ZType also draws from), presented through a calm instrument-panel HUD. Rules:
- **World layer (canvas):** thin vector strokes (1.5–2.5 px at DPR 1), additive blending for energy (shots, explosions, thrusters) only — never for text or HUD. Deep, near-black backgrounds with a single hue tint per game; a slow parallax layer (grid, terrain lines, or starfield) that moves to signal progress.
- **Word layer:** the most important element on screen — see 6.3.
- **HUD layer (DOM):** matte, flat, no glass, no blur. Thin 1 px rules, tabular numerals, labels in small caps. Lives at the screen edges, never over the play area's center.
- **Per-game accent:** each game gets exactly one accent hue plus the shared neutrals and the shared semantic colors (correct, error, warning). No rainbow.

### 6.2 Anti-"AI look" checklist (every screen must pass; add to PR template)
Do **not** use: purple-to-blue or pink-to-orange gradients; glassmorphism/backdrop blur panels; gradient text; glow on every element; generic `rounded-2xl` cards with soft drop shadows in the game HUD; emoji as icons; decorative icon confetti (sparkles, rockets, lightning) next to headings; centered-everything layouts; identical card grids for game selection with stock descriptions; filler copy ("Unleash your potential", "Level up your skills", "Elevate your typing"); random floating blobs; default Tailwind palette colors unchanged; shadows that disagree on light direction; more than two typefaces.
**Do** use: a strict 4 px spacing grid; aligned baselines; real hierarchy (one dominant element per screen); purposeful asymmetry; illustrations drawn for this game; motion that only happens because something happened.

### 6.3 Word labels (spend the most time here)
- Font: one highly legible monospace with unambiguous `l/1/I`, `0/O`, `rn/m` (candidates: JetBrains Mono, IBM Plex Mono — both OFL; verify license, self-host, subset to the needed glyphs, `font-display: block` for the game route so labels never flash in a fallback font). Render to canvas via a pre-rasterized glyph atlas at the current DPR for crisp, identical text across browsers (ZType's bitmap-font lesson).
- Size: base 20 px at 1280×720, scaling with the play-area height; never below 16 px CSS on mobile. Never rotated, never skewed, never blurred, never motion-blurred.
- Plate: a dark, slightly translucent plate behind each label (contrast ≥ 7:1 for untyped letters).
- States per letter: *typed* (accent color, slightly dimmed), *next* (white, underline or bracket, subtle 1.0→1.04 pulse — static in reduced motion), *remaining* (high-contrast neutral), *error-on-next* (semantic error color + small shake of that letter only, ≤ 2 px).
- Collision: labels never overlap. Run a simple label-separation pass each frame (vertical nudge, max 24 px **(tune)**), and the spawner avoids spawning where labels would collide.
- Long words wrap? No — cap word length per difficulty tier instead.

### 6.4 Color and tokens
Create `src/games/theme/tokens.ts` (+ CSS custom properties in `arcade.css`): neutrals (5 steps), semantic `--arc-correct`, `--arc-error`, `--arc-warn`, `--arc-focus`, one `--arc-accent` per game. All semantic states must also differ by shape/position, not color alone. Validate pairs for deuteranopia/protanopia/tritanopia using a simulator in tests (or a documented manual check with screenshots).

### 6.5 Motion system
Shared easing + duration tokens (e.g., `fast 90 ms`, `base 160 ms`, `slow 280 ms` **(tune)**), ease-out for entrances, ease-in for exits, springs only for physical objects. All transitions interruptible. Under `prefers-reduced-motion` (or the in-game setting): no shake, no parallax, no hit-stop, no particles beyond a single static flash-free marker; color/opacity changes only.

### 6.6 Deliverable
`docs/arcade/ART_BIBLE.md` with: palette swatches, type specimen, label state diagram, one annotated reference frame per game, and the anti-AI checklist. Then update `ArcadeScene.tsx`, `arcade.css`, `games.css` to match.

**GATE 3:** side-by-side before/after screenshots for all 9 games at 4 viewports in the report; the checklist in 6.2 ticked per screen with a one-line justification for any exception; axe-core 0 violations.

---

## 7. PHASE 4 — Game feel ("juice") specification

Every effect is tied to an event, scaled by importance, and capped. Implement as a small `feedback/` module with a central event bus so effects are consistent across games.

| Event | Visual | Audio | Camera/time | Reduced motion |
|---|---|---|---|---|
| Correct keystroke | Projectile/beam same frame; target letter flips to typed state; target recoils 2–3 px for ~60 ms | Short tick; pitch rises one semitone per 10-streak, capped at +7 **(tune)** | None (never shake per keystroke) | Letter state change only |
| Wrong keystroke | Next letter shows error state; small spark at the cannon; input dock nudges ±4 px for ~120 ms | Soft low "thunk", quieter than tick | None | Error color + icon, no motion |
| Stray keystroke | Tiny "miss" spark at cannon | Same thunk at lower volume | None | Icon only |
| Lock on | Reticle snaps in (scale 1.08→1 over ~120 ms); others dim | Subtle lock click | None | Reticle appears, no scale |
| Word destroyed | Explosion particles (12–24, pooled, additive), score pop floats ~600 ms, debris persists briefly | Explosion layered by word length | Shake trauma 0.1–0.2; hit-stop 40–60 ms only for words ≥ 8 letters | Static burst marker + score text |
| Combo milestone (10/25/50) | HUD multiplier object animates (e.g., chamber fills) | Rising chime | None | Number change only |
| Damage taken | Edge vignette in error hue, opacity ≤ 0.35, 250 ms, no flicker | Low impact | Shake trauma 0.4 | Static border for 1 s |
| Wave clear | 1.2 s interstitial with wave stats; input buffered, not lost | Short sting | Camera eases | Same, no motion |
| Boss phase change | Telegraph 1 s before the attack: boss outline + text cue | Warning tone | Hit-stop 80 ms | Text cue only |
| New personal best | Distinct, earned celebration on results only (never mid-run) | Unique sting | — | Static badge |

**Shake model:** trauma-based (shake = trauma², decays per second), translation ≤ 8 px, rotation ≤ 0.6°, never applied to the HUD or word labels — labels must stay readable during shake (shake the world layer only).
**Flash safety:** a global limiter blocks any full-screen or ≥ 20%-area luminance change from occurring more than twice per second (stricter than WCAG's three), and red flashes never exceed 10% of the screen.
**Audio:** ≤ 8 core SFX, designed or licensed originals; master/music/SFX sliders; `M` toggles mute; no sound before user gesture; music ducks −6 dB during boss telegraphs; all sounds normalized so typing at 150 WPM never clips (use a compressor node on the SFX bus).

**GATE 4:** a 30-second screen capture per game in the report; a test that drives 150 WPM input for 60 s and asserts no frame > 33 ms, no audio clipping (peak meter), and the flash limiter's counter never exceeds its cap.

---

## 8. PHASE 5 — Per-game redesign specs

For each game: reconcile with its existing `arcade-machine` mode, keep what works, and implement the spec below. Each game needs a 20-second interactive tutorial on first play (skippable, replayable from the pause menu) and its own results screen section.

### 8.1 Word Invaders (flagship — must beat ZType)
- **Fantasy:** defend a station; you are a turret at the bottom center.
- **Loop:** ships descend with words; typing fires shots that visibly travel and hit letter by letter; finished word = ship destroyed.
- **Targeting:** §4.3 exactly. Ships also fire small "letter missiles" (single-character targets) in later waves.
- **EMP:** Enter; limited charges (start 3 **(tune)**); clears targets within a radius; using it does not raise WPM or accuracy and is shown in results ("EMPs used: 2").
- **Enemy families (each a distinct silhouette and behavior):** drifter (straight), weaver (sine path), splitter (spawns two short words on death), shielded (first letter must be typed twice), carrier (releases letter missiles), boss every 10 waves (multi-word armor plates, each plate a word).
- **Difficulty:** adaptive director (§9) — no plateau.
- **Failure:** 3 hull points **(tune)**; contact costs one.
- **Score:** base = word length × 10; × combo multiplier (1.0 + 0.1 per 10-streak, max 3.0 **(tune)**); × accuracy factor at wave end. Display all three factors on results.
- **Acceptance:** zero ambiguous-lock states over 10,000 seeds; label readability at 390×844; 60 fps with 25 live targets.

### 8.2 Ghost GP
- Race a ghost of your own best run (TypeRacer ghosting lesson), or a calibrated bot near your recent median WPM. Car position = correctly typed progress only (Nitro Type lesson).
- Text: real sentences from the existing content library, length tiers.
- Backspace required; corrected errors tracked (CER).
- Ghost replay is rendered from the stored keystroke log at original timing.
- **Acceptance:** ghost replays are frame-identical across runs; finish-line order matches metric order exactly.

### 8.3 Daily Gauntlet
- One seed per UTC day for everyone; 3 stages (accuracy stage, speed stage, survival stage). One ranked attempt per day + unlimited practice attempts flagged as practice.
- Leaderboard shows server-validated runs only (§5.6).
- **Acceptance:** two clients with the same date produce identical word sequences (test).

### 8.4 Rhythm Typing
- Letters/words arrive on beats; judgement windows Perfect ±45 ms, Great ±90 ms, Good ±135 ms **(tune)**; outside = Miss.
- Schedule with `AudioContext.currentTime`, never `setTimeout`. First-run **latency calibration** screen (tap along to clicks) stores an input/audio offset per device.
- Visual beat cues are mandatory in addition to audio (deaf/hard-of-hearing players).
- **Acceptance:** with a synthetic perfect player and zero offset, 100% Perfect over 5 minutes (drift test).

### 8.5 Key Tower (Defense)
- Lanes of creeps carrying words; typing a word fires that lane's turret. Between waves, spend earned points by *typing upgrade names* (Epistory lesson — hands never leave the keys).
- **Acceptance:** every menu action in this mode reachable by typing.

### 8.6 Snake Words
- The snake moves continuously; typing the word on a food orb steers the snake to it (pathfinding), so the player never needs arrow keys. Longer snake = higher speed and longer words.
- **Comfort rule:** words never appear behind the snake's body; label always on top.
- **Acceptance:** no unreachable food orb over 10,000 seeds.

### 8.7 Lava Rise
- Vertical climb; each word typed lifts you one ledge; lava rises steadily; accuracy streak gives a "heat shield" buffer.
- Camera keeps the current ledge and the next 3 words in view at all viewports.
- **Acceptance:** the next 3 words are always fully visible at 844×390 landscape.

### 8.8 Boss Duel
- Turn-based phrase combat: the boss telegraphs an attack phrase; type it to block; type your own attack words to damage. 3 phases with distinct mechanics (e.g., reversed-order letters telegraphed clearly, a "no backspace" glitch phrase, a long sentence finisher).
- **Acceptance:** every boss mechanic is telegraphed ≥ 1 s before it requires input; no unwinnable phase.

### 8.9 Signal Run (`/games`)
- Keep the Enter-to-commit word buffer. Upgrade to the shared art bible, feedback bus, input controller and metrics. Add obstacles whose words get longer with speed, and a "clean signal" bonus for error-free stretches.
- Preserve the green `data-ready="true"` state and compact mobile fit.

### 8.10 Accuracy Challenge
- No time pressure; every error is shown with what you typed vs what was expected; ends with a per-key and per-bigram error table that links to a targeted Learn lesson.

**GATE 5:** per-game acceptance tests pass; tutorial E2E for each game; screenshots and 30 s captures in the report.

---

## 9. PHASE 6 — Difficulty director and word generation

- **Director:** each game exposes *pressure* (spawn rate × speed × word length). Every 10 s **(tune)** compare the player's rolling performance (keystroke accuracy, time-to-lock, hull/health trend) to a target band (e.g., 92–97% accuracy with < 1 hull loss per 2 waves **(tune)**). Above the band → raise pressure by small steps; below → lower it. Never change by more than 10% per step; never lower below the run's starting pressure in ranked modes (ranked uses fixed curves for fairness; the director applies to casual play).
- **No plateau:** pressure has no ceiling in endless modes; new enemy families and word tiers unlock with pressure.
- **Word tiers:** frequency-ranked English lists split into tiers by length and difficulty (rare letters, awkward bigrams). Build from a permissively licensed corpus; record the license. Profanity/slur filter with a test that the shipped lists contain none of a blocklist.
- **Weak-key injection (Keybr lesson):** read the player's per-key model from Learn mode; 20–30% **(tune)** of spawned words contain at least one of the player's three weakest keys. Toggle: "Train my weak keys" (default on in casual, off in ranked/daily).
- **Language support:** word lists keyed by language; NFC normalization; layout maps per §4.6.

**GATE 6:** simulated typists at 40/80/150 WPM each converge to the target band within 90 s in casual Word Invaders (paste the director logs); weak-key injection rate measured within ±5% of setting.

---

## 10. PHASE 7 — Screens and flow

- **Arcade hub:** not a grid of identical cards. Each game gets a hand-made thumbnail scene in its accent, your best score, last played, and a one-line description written in the game's voice. Keyboard navigable (arrows + Enter, number keys 1–9).
- **Pre-run:** difficulty, mode (casual/ranked/practice), "Train weak keys" toggle, and a one-line goal ("Beat 14,200 · 96.8%"). Start with Space/Enter.
- **Pause (Esc):** resume, restart, settings, tutorial, quit. Clearly shows the game is paused; nothing moves.
- **Results screen (the learning moment):**
  1. Grade (S/A/B/C/D) from a documented formula combining keystroke accuracy and pace for that game.
  2. Score with its factors; PB delta (+/−).
  3. Accuracy %, net WPM, peak combo, time-to-lock median.
  4. Weakest 5 keys with mini heatmap on the live keyboard component; missed words list (max 10).
  5. "How was this measured?" → TER/CER/UER/KSPC panel.
  6. Actions: **Enter = Retry**, **Esc = Arcade**, **L = Practice these keys** (deep-links to Learn with those keys targeted), **R = Watch replay**.
  The first keystroke after results must never accidentally start a run: ignore input for 400 ms **(tune)** after results appear, shown via a short progress bar on the Retry button.
- **Settings (in-game):** text scale (90–150%), reduced motion, effects intensity (off/low/full), screen shake on/off, flash limiter (always on, not removable), colorblind preset, case-sensitive, key repeat, lock-release key, audio sliders, latency calibration, layout override, slow mode (0.75× speed for learners).
- **Copy voice:** short, specific, game-world verbs ("Hull breached", "Wave 7 cleared"), never generic motivational filler.

**GATE 7:** keyboard-only E2E walkthrough of hub → run → pause → results → retry → practice deep-link for every game.

---

## 11. PHASE 8 — Engagement and progression (ethical)

- Personal bests per game/difficulty; ghost replays of your PB; weekly personal summary (accuracy trend, weakest keys trend).
- Daily Gauntlet streak with **one free streak-freeze per week**; no guilt copy, no notifications by default.
- Achievements that reward skill and learning (e.g., "100 words with no stray keys", "Raise your weakest key above 95%"), not grinding.
- Cosmetics (existing progression/Studio) apply to the arcade: turret skins, trails, label plate styles — cosmetic only, never affecting gameplay or measured metrics.
- Explicitly forbidden: loot boxes, paid randomness, fake countdown timers, confirm-shaming copy, auto-starting the next run without consent, hiding the quit button.

**GATE 8:** PB/ghost persistence tests (IndexedDB + backend when signed in); cross-tab isolation tests still pass.

---

## 12. PHASE 9 — Live keyboard polish

- Keep the sculpted keycap work; audit it against the anti-AI checklist (no glow on everything; glow only on the expected key).
- Accurate geometry per layout (ANSI vs ISO Enter, ISO extra key) with correct 1u/1.25u/1.5u/1.75u/2u/2.25u/2.75u/6.25u widths.
- Finger-zone coloring option (subtle, colorblind-safe pattern + color).
- Heatmap mode for results (per-key error rate, sequential palette, legend with numbers).
- `data-pressed-key` reflects the physical `code`, so AZERTY/Dvorak users see the key they actually pressed.
- In games, the keyboard is hidden by default on desktop (eyes on the play area) and available as a "learner" toggle; on mobile, our own soft-keyboard principles from ZType (bigger hit area for the next valid key, neighbor-key spreading) apply where we render an on-screen keyboard.

**GATE 9:** visual snapshot tests of the keyboard in 3 layouts × 2 themes; heatmap legend values match the metrics output.

---

## 13. PHASE 10 — Accessibility (verify everything again)

- WCAG 2.2 AA for all DOM screens (axe-core 0 violations), visible focus, logical tab order outside play.
- Live region announces wave changes, damage, and results summary (polite), never per keystroke.
- Reduced motion and effects-intensity settings respected in every game; flash limiter always active.
- Text scale setting up to 150% without overlapping labels (test at 150%).
- Color never the only signal (shape/position/icon backup).
- Slow mode and a no-fail "Practice" mode for every game.
- All game actions are keyboard-reachable; no hover-only information.

**GATE 10:** axe report, reduced-motion E2E run (assert no transforms on the world layer), 150% text-scale screenshots.

---

## 14. PHASE 11 — Performance

- 60 fps sustained on a mid-range laptop at 1440×900; correct behavior at 120/144 Hz (fixed-timestep simulation at 120 Hz **(tune)** with interpolated rendering).
- Canvas DPR capped at 2; object pools for particles, projectiles and labels; zero allocations per frame in the hot loop (verify with a heap snapshot diff over 60 s).
- HUD stats update via refs or a throttled store (≤ 10 Hz for non-critical numbers).
- No long task > 50 ms during play (PerformanceObserver in a Playwright perf test).
- Arcade route and player bundle sizes reported before/after; stay within the existing `check:bundle` budget or justify any increase.

**GATE 11:** paste the perf test output (frame-time p50/p95/p99, long tasks, heap delta) for Word Invaders at peak pressure and Rhythm Typing.

---

## 15. Verification — final gates and report

### 15.1 Commands (all must pass; paste the real tail of each output)
```
npm run typecheck
npm run lint
npm run test:run
npm run build && npm run check:bundle
npx playwright test e2e/arcade*.spec.ts e2e/game*.spec.ts e2e/games.spec.ts
PLAYWRIGHT_BROWSERS=all npx playwright test e2e/arcade*.spec.ts e2e/game-experience.spec.ts
npm run release
```
### 15.2 New test suites that must exist
Input controller unit + property tests; metrics golden fixtures (TS + PHP); simulated-typist ground-truth tests per mode; director convergence; spawner uniqueness/adjacency (10,000 seeds); determinism/replay identity; flash limiter; perf test; visual snapshots (9 games × 4 viewports × reduced-motion on/off); keyboard-only flow E2E.

### 15.3 Mutation sanity check
Deliberately break the accuracy formula (e.g., count backspace as an error) on a throwaway branch and confirm the fixture and simulated-typist suites fail. Report that they did, then discard the branch.

### 15.4 Independent review
Before declaring done, have a fresh reviewer (a separate agent or a human who did not write the code) check: the metrics doc against the code, 10 random fixtures by hand, and the anti-AI checklist against the screenshots. Include their findings and your fixes.

### 15.5 Report format (`docs/arcade/OVERHAUL_REPORT_<date>.md`)
1. Summary of what changed (max 10 bullets).
2. Per phase: files changed, decisions made, gate output (real), screenshots/captures.
3. Metrics before → after (test counts, bundle sizes, frame times, latency p95).
4. Known limitations and **Not done** list with reasons.
5. Every **(tune)** value: final chosen value and how it was chosen (playtest notes or data).

### 15.6 Manual playtest checklist (a human must do this; you prepare it)
For each game, at 1440×900 and on a phone: Is the next letter always obvious within half a second? Did any keystroke feel ignored or doubled? Did any word overlap another? Did any effect make text hard to read? Did the difficulty ever feel unfair or boring for more than 20 seconds? Was the results screen useful — would you know what to practice next? Did anything look generic or "template-like"? Record answers in the report.

---

## 16. Definition of done

- One input controller and one metrics module, used everywhere, with TS/PHP parity proven by fixtures and simulated typists.
- All 9 games follow the art bible, the feedback spec, and their per-game acceptance criteria.
- Word Invaders demonstrably beats ZType on every row of the §3.12 scorecard, with evidence in the report.
- Every gate passed with pasted output, the independent review is addressed, and the manual playtest checklist is completed.
- No regression in any previously passing test, bundle budget, or accessibility check.

---

### Appendix A — Research sources used for this prompt
- Dominic Szablewski (phoboslab): "Game On Spotlight: Z-Type" (2011) and "What makes an On-Screen Keyboard Fun?" (2015).
- Soukoreff & MacKenzie, "Metrics for text entry research: An evaluation of MSD and KSPC, and a new unified error metric", CHI 2003.
- Monkeytype "about" page (WPM, raw, accuracy, consistency definitions); keybr.com help and README (target letter, unlock rules).
- MobyGames / store pages and reviews for The Typing of the Dead: Overkill and Epistory — Typing Chronicles; Nitro Type help center (nitros) and Nitro Wiki; TypeRacer (Wikipedia).
- Jonasson & Purho, "Juice it or lose it" (2012); Jan Willem Nijman, "The Art of Screenshake" (2013) and derived breakdowns.
- W3C WCAG 2.3.1 Understanding doc; Xbox Accessibility Guideline 118 (photosensitivity).
- W3C UI Events (KeyboardEvent.code, composition events) and Input Events Level 2; MDN beforeinput / isComposing.
- US Patent 6,669,562 ("Game device"); US Patent 8,763,127 and keystroke-dynamics surveys (arXiv 2303.04605).
- Similarweb competitor listings for typing sites (2025–2026) as a market signal; Google Trends was not reachable as data.
