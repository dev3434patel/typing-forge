# SparowType — Arcade, Input & Accuracy Overhaul Report (`2026-11-24`)

**Repository:** `sparowtype` (`v3.0.0`)  
**Spec:** `docs/prompts/ARCADE_ACCURACY_MEGA_PROMPT.md` (Baseline + Phases 1–11 + §15 Verification)  
**Date:** `2026-11-24`  
**New Runtime Dependencies Added:** `0` (`package.json` dependencies unchanged)

---

## 1. Executive Summary (10 Changes)

1. **Unified Input Engine (`src/games/input/`):** Built framework-free `TypingInputController`, `intents.ts`, `useTypingInput.ts`, `InputDebugOverlay.tsx`, and 8 physical layout maps (`qwerty-us`, `qwerty-uk`, `qwertz`, `azerty`, `dvorak`, `colemak`, `colemak-dh`, `workman`) routing desktop keys, `AltGraph`, IME/dead-key commits, soft-keyboard `beforeinput`, repeat/paste rejections, and auto-pause across all 9 games and Accuracy Challenge.
2. **Canonical TS + PHP Metrics Engine (`src/domain/metrics/canonical.ts`, `backend/src/Metrics/Canonical.php`):** Consolidated Soukoreff & MacKenzie (`C`, `INF`, `IF`, `F`, `TER = CER + UER`), `KSPC`, `keystrokeAccuracy`, `netWpm`/`rawWpm` (`2,000 ms` active-duration gate), consistency CV, 5s burst WPM, and arcade telemetry (`strayRate`, `peakCombo`, `medianTimeToLockMs`, `perCodeMedianLatencyMs`), verified across `65 / 65` hand-computed golden fixtures (`fixtures/metrics/*.json`) and `49 / 49` seeded simulated-typist scenarios (`src/domain/metrics/sim/typist.ts`).
3. **Server Plausibility Analyzer & Leaderboard Surfacing (`backend/src/Metrics/Plausibility.php`):** Implemented non-banning `verified | needs_review` replay checks (`sustained_subhuman_iki`, `implausibly_low_iki_variance`, `zero_hold_time_variation`, `wpm_above_cap`, `non_monotonic_timestamps`, `paste_in_ranked_run`), wired into `SessionValidator`, `DataService`, `RaceService`, and `Leaderboard.tsx` (`Unverified` badge) while keeping all `7 / 7` PHP parity/contract suites green.
4. **"Vector Instrument" Visual Identity (`docs/arcade/ART_BIBLE.md`, `src/games/theme/`):** Replaced generic surfaces with a single-accent-per-game vector language, matte `1 px` border HUDs (`0` `backdrop-filter` blurs, `0` multi-hue gradients, `0` emoji icons), CVD-verified semantic palettes (`deuteranopia`, `protanopia`, `tritanopia`, minimum pairwise `ΔE = 24.93`), and a DPR-capped (`<= 2`) pre-rasterized `GlyphAtlas` with `16.83:1–19.00:1` plate contrast and `<= 24 px` vertical collision resolution.
5. **Event-Driven Game Feel & Photosensitivity Guard (`src/games/feedback/`, `src/games/engine/audio.ts`):** Built `GameFeedbackBus` (`10` typed events, `256`-slot additive particle pool, trauma² world-only shake `<= 8 px` / `<= 0.6°` with zero HUD/label shake, `40–60 ms` hit-stop on `>= 8`-char words), non-removable `FlashLimiter` (`<= 2` flashes/s, `<= 0.10` red screen fraction), and an `8`-SFX WebAudio synthesizer with `DynamicsCompressorNode` (`0` clipped samples at `150 WPM`) and `-6 dB` boss ducking.
6. **Deepened 9 Games + Untimed Accuracy Challenge (§8.1–§8.10):** Upgraded Word Invaders (`6` enemy families, letter missiles, `3` EMP charges, 3-factor scoring), Ghost GP (frame-identical keystroke-log PB ghosts + calibrated bots), Daily Gauntlet (`3` UTC stages, 1 ranked run/day + unlimited practice), Rhythm Typing (`AudioContext.currentTime` scheduling + tap offset calibration), Key Tower (typed inter-wave lane upgrades), Snake Words (`10,000`-seed reachable A*/BFS steering + non-occluding plates), Lava Rise (`3` upcoming words visible in `844×390`), Boss Duel (`3` phases with `>= 1.0 s` telegraphs), Signal Run (obstacle tiers + Clean Signal bonus), and Accuracy Challenge (per-key & per-bigram error tables).
7. **Adaptive `FlowDirector` & Multilingual Word Tiers (`src/games/director/`):** Added `10 s` closed-loop pressure control (`92%–97%` target accuracy band, `±10%` step clamp, uncapped endless scaling) and frequency-ranked `en`/`es`/`fr`/`de` word tiers (`> 800` NFC words, `0` blocklist matches, `25%` weak-key injection in casual play).
8. **Asymmetric Hub, Unified Avionics Cockpit, Coach Tutorials & Learning Results (`src/games/ui/`):** Built the 12-column flagship split bento `/arcade` Hub (`8`-col Word Invaders + `4`-col Ghost GP + `3 + 3` grid) with bespoke inline SVG `GamePreview` scenes, `1–9` + arrow keyboard navigation, unified active-play cockpit bezel + expanded `536 px` vector stage + single-row integrated command console (with crisp `1 px` `--arc-accent` focus framing), skippable/replayable `20 s` interactive `ArcadeTutorial` coach strips, `S/A/B/C/D` grade cards, `400 ms` post-results input guard, weakest-5-key mini `LiveKeyboard` heatmap, and `L` deep-linking to `/learn?focusKeys=...`.
9. **Ethical Local-First + Signed-In Cloud Progression (`src/games/progression/arcade-progression.ts`, `backend/src/DataService.php`):** Added owner-isolated `localStorage` + IndexedDB (`sparowtype-arcade-progression`) PBs, PB ghost logs, 7-day vs prior-7-day trend summaries, 5 skill/learning achievements, cosmetic turret/trail/plate loadouts, Daily Gauntlet streak with `1` free weekly streak-freeze (`notificationsEnabled: false`, zero dark patterns), and authenticated PHP `/preferences` sync (`createBackendArcadeSyncAdapter` with optimistic-lock `conflict` retry merge and session-deletion pruning).
10. **Sculpted ANSI/ISO `LiveKeyboard`, Learner Virtual Keys & Full-Matrix Verification (`LiveKeyboard.tsx`, `e2e/`):** Upgraded `LiveKeyboard` with physical `pressedCode` tracking, ANSI/ISO Enter + `IntlBackslash` geometry (`1u–6.25u`), 6 pattern+tint finger zones, 5-bin sequential error heatmap, learner/mobile virtual-key `Backspace`/`Enter`/char routing across all 9 games, `JetBrains Mono Game` `font-display: block` on game routes, `98` PNG visual captures + `9 × 30 s` `.webm` gameplay videos, `0` `axe-core` WCAG 2.2 AA violations, and `60 / 60` cross-browser (`chromium`, `firefox`, `webkit`) E2E passes.

---

## 2. Per-Phase Report & Gate Evidence

### Baseline (`docs/arcade/BASELINE.md`)
- **Ground-Truth Reconciliation:** Confirmed `forge-v3` session/replay core lives in `src/lib/typing-core/` while `src/domain/` hosts analytics, classroom, engagement, progression, training, and arena modules; confirmed `ProfessionalResultsScreen.tsx` had `0` imports and root `ACCURACY_*.md` described the superseded Feb-2026 `legacy-v2` pipeline.
- **Artifacts:** `docs/arcade/BASELINE.md` + `36` baseline PNG captures under `docs/arcade/screenshots/baseline/*.png` (`9` games × `4` viewports) and a `26`-row inventory of every pre-overhaul metric/score formula.

### Phase 1 — Unified Input Engine (§4, Gate 1)
- **Files Changed:** `src/games/input/intents.ts`, `src/games/input/TypingInputController.ts`, `src/games/input/layouts.ts`, `src/games/input/useTypingInput.ts`, `src/games/input/InputDebugOverlay.tsx`, `src/games/input/index.ts`, `src/games/ui/NativeGameInput.tsx`, `src/games/engine/arcade-machine.ts`, `src/games/engine/entities.ts`, `src/components/games/SignalRun.tsx`, `src/components/typing/AccuracyChallenge.tsx`, `src/games/input/__tests__/TypingInputController.test.ts`, `src/games/input/__tests__/targeting-and-layouts.test.ts`, `e2e/phase1-input-engine.spec.ts`.
- **Decisions Made:** Mapped every event timestamp into `performance.now()` space; pushed gameplay intents directly into the `ArcadeMachine` queue without synchronous React `setState` on `keydown`; preserved `wordBufferHost: true` for Signal Run's `<input>` cursor/selection semantics while sharing repeat/paste/composition/auto-pause rules; broke target lock ties strictly by shortest time-to-impact (`(1 - y) / speed`).
- **Real Gate 1 Output:**
  - Unit & property tests: `TypingInputController.test.ts` + `targeting-and-layouts.test.ts` (`6 / 6` including `10,000` Normal seeds with `0` duplicate first letters and `0` ambiguous target locks).
  - Playwright `e2e/phase1-input-engine.spec.ts`: `14 / 14` passed across `1440×900`, `1280×720`, `390×844`, and `844×390` plus mobile `insertText` / `insertLineBreak` emulation.
  - `?debug=input` measured telemetry (`1440×900` Chromium): **`keydown->paint p50: 3.00 ms`, `p95: 12.30 ms` (`<= 16.7 ms` 60 Hz frame budget), `longTaskCount: 0`**.

### Phase 2 — Canonical Accuracy & Metrics (§5, Gate 2)
- **Files Changed:** `docs/metrics/CANONICAL_METRICS.md`, `src/domain/metrics/canonical.ts`, `src/domain/metrics/sim/typist.ts`, `backend/src/Metrics/Canonical.php`, `backend/src/Metrics/Plausibility.php`, `backend/src/SessionValidator.php`, `backend/src/DataService.php`, `backend/src/RaceService.php`, `backend/tests/validation-parity.mjs`, `fixtures/metrics/*.json` (`65` files), `src/domain/metrics/__tests__/canonical.test.ts`, `src/domain/metrics/__tests__/typist-sim.test.ts`, `src/components/typing/ResultEvidence.tsx`, `src/components/typing/SessionResults.tsx`, `src/pages/Stats.tsx`, `src/pages/Leaderboard.tsx`, `src/services/history-model.ts`, `src/lib/typing-core/metrics.ts`, `src/lib/metrics-engine.ts`, `src/lib/professional-accuracy.ts`; archived 9 legacy docs to `docs/archive/accuracy-legacy-v2/`; deleted `src/components/typing/ProfessionalResultsScreen.tsx`.
- **Decisions Made:** Shared Unicode 15.1 GB9c grapheme segmentation (`Intl.Segmenter` in TS, ICU `IntlBreakIterator` + `UnicodeGraphemes::joinsIndicConjunct` in PHP); matched JS half-toward-`+Infinity` rounding in PHP `formatAccuracyDisplay` while clamping `< 100` (including `99.95`) to `"99.9%"`; gated numeric WPM at `activeDurationMs >= 2000`.
- **Real Gate 2 Output:**
  - `canonical.test.ts`: `71 / 71` passed (`65 / 65` hand-computed golden fixtures).
  - `typist-sim.test.ts`: `49 / 49` passed (`36` speed/error/correction matrix cells + `12` real `TypingInputController` mode runs within `±0.01`).
  - `npm run test:php`: `canonicalMetricsFixtures: { total: 65, passed: 65, mismatches: 0 }`, `plausibilityParity: { total: 7, passed: 7, mismatches: 0 }`, `cases: 560` (`522` valid + `38` rejected, `mismatches: 0`).

### Phase 3 — "Vector Instrument" Visual Identity (§6, Gate 3)
- **Files Changed:** `docs/arcade/ART_BIBLE.md`, `docs/arcade/ASSETS.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `src/games/theme/tokens.ts`, `src/games/theme/glyph-atlas.ts`, `src/games/theme/__tests__/theme-and-atlas.test.ts`, `src/games/ui/ArcadeScene.tsx`, `src/games/ui/arcade.css`, `src/components/games/SignalScene.tsx`, `src/components/games/games.css`.
- **Decisions Made:** Standardized 5 neutral dark steps (`#07090E` to `#EEF2F8`), 4 shape-backed semantic tokens (`✓`, `×`, `▲`, `[ ]`), and 9 per-game accents; pre-rasterized `JetBrains Mono Variable` into a `GlyphAtlas` across `typed`, `next`, `remaining`, and `error-on-next` rows (`DPR <= 2`, mobile floor `16 px`); gated `next` underlines/micro-brackets on `!anyTargetLocked || locked`.
- **Real Gate 3 Output & Captures:**
  - `theme-and-atlas.test.ts`: `8 / 8` passed (`16.83:1–19.00:1` untyped plate contrast, `7.98:1–16.00:1` accent contrast, `0` label overlaps across `50 × 25` collision stress runs).
  - Captures written on disk: `docs/arcade/screenshots/baseline/*.png` (`36` PNGs), `docs/arcade/screenshots/after/*.png` (`36` PNGs across `1440×900`, `1280×720`, `390×844`, `844×390`), `docs/arcade/screenshots/after-reduced-motion/*.png` (`36` PNGs), `docs/arcade/screenshots/text-scale-150/*.png` (`18` PNGs).
  - `axe-core` WCAG 2.2 AA audit across Hub, Pre-run, Play, Pause, Pause Settings, Results, and `/games`: **`0` violations**.

### Phase 4 — Game Feel ("Juice"), Audio & Flash Safety (§7, Gate 4)
- **Files Changed:** `src/games/feedback/flash-limiter.ts`, `src/games/feedback/bus.ts`, `src/games/engine/audio.ts`, `src/games/feedback/__tests__/feedback-and-flash.test.ts`, `e2e/arcade-perf.spec.ts`.
- **Decisions Made:** Enforced trauma² world-layer-only shake (`<= 8 px`, `<= 0.6°`) before HUD/word-plate rendering so text plates never shake; routed all `8` procedural SFX through a master `DynamicsCompressorNode` (`threshold: -10 dB`, `ratio: 8`) + `AnalyserNode` peak tracker; hardcoded non-removable `FlashLimiter`.
- **Real Gate 4 Output & Captures:**
  - `9 × 30 s` active-typing `.webm` captures under `docs/arcade/captures/`: `word-invaders-30s.webm`, `ghost-gp-30s.webm`, `daily-gauntlet-30s.webm`, `rhythm-typing-30s.webm`, `key-tower-30s.webm`, `snake-words-30s.webm`, `lava-rise-30s.webm`, `boss-duel-30s.webm`, `signal-run-30s.webm` (min `2,828,552 B`).
  - `feedback-and-flash.test.ts` (`5 / 5`) + `e2e/arcade-perf.spec.ts` (`60 s` at `~156 WPM` / `781` keystrokes): `frameTimeMs.max = 16.8 ms` (`0` frames `> 33 ms`), `audio.peakAmplitude = 0.3581` (`clipSamplesOver1: 0`), `flashLimiter.maxFlashesPerSecond = 1` (`<= 2` cap), `maxRedAreaFraction = 0`.

### Phase 5 — Per-Game Redesigns & Tutorials (§8, Gate 5)
- **Files Changed:** `src/games/engine/arcade-machine.ts`, `src/games/modes/daily.ts`, `src/games/modes/ghost.ts`, `src/games/ui/ArcadeScene.tsx`, `src/games/ui/ArcadeTutorial.tsx`, `src/games/ui/RhythmCalibration.tsx`, `src/lib/typing-game.ts`, `src/components/games/SignalRun.tsx`, `src/lib/accuracy-challenge.ts`, `src/components/typing/AccuracyChallenge.tsx`, `src/games/engine/__tests__/phase5-modes-acceptance.test.ts`.
- **Decisions Made:** Added 6 distinct enemy silhouettes & behaviors in Word Invaders, deterministic keystroke-log replay in Ghost GP, 3-stage UTC seed parity in Daily Gauntlet, `AudioContext.currentTime` beat scheduling (`±45 / ±90 / ±135 ms`) in Rhythm Typing, typed `lane1`/`lane2`/`lane3`/`ready` upgrades in Key Tower, obstacle-free orb spawning + BFS/A* steering in Snake Words, 4-ledge camera framing in Lava Rise, `1.5 s` telegraphed `reversed`/`no-backspace`/`finisher` phases in Boss Duel, obstacle relays + Clean Signal bonus in Signal Run, and per-key/per-bigram error tables in Accuracy Challenge.
- **Real Gate 5 Output:**
  - `phase5-modes-acceptance.test.ts`: `14 / 14` passed (`0` unreachable Snake food orbs over `10,000` seeds; `375 / 375` Rhythm top-tier judgements over `5 min` synthetic zero-offset drift run; frame-identical Ghost GP replay; `>= 1,000 ms` Boss Duel telegraph lead).
  - `e2e/arcade-overhaul-gates.spec.ts` Gate 5: `8 / 8` tutorials verified (`COACH 1/3 -> 2/3 -> 3/3`, `Skip` persistence, and `Pause -> Tutorial` replay across all 8 arcade games).

#### §3.12 ZType Explicit Scorecard Comparison
| Dimension | ZType (`zty.pe`) | SparowType Measured Implementation | Verification Evidence |
|---|---|---|---|
| Targeting clarity | Unique first letters, nearest lock | Unique first letters on Normal + layout-non-adjacent spawns (`8` layouts), time-to-impact tie-break, corner reticle brackets, single-target `next` underline, `Backspace`/`Tab` lock release | `targeting-and-layouts.test.ts` (`10,000 / 10,000` seeds, `0` ambiguous locks) |
| Difficulty | Plateaus at late waves | Closed-loop `FlowDirector` (`10 s` cadence, `92%–97%` band, uncapped endless scaling across `6` enemy families & `4` word tiers) | `director-and-words.test.ts` (`40/80/150 WPM` converge in `<= 80 s`: `0.528 < 1.055 < 1.687`) |
| Learning | None | `25%` weak-key word injection in casual play, post-run weakest-5-key list + mini `LiveKeyboard` heatmap, `L` deep-link to `/learn?focusKeys=...` | `screens-and-a11y.test.ts` + `e2e/arcade-overhaul-gates.spec.ts` Gate 7 & Gate 9 |
| Accuracy truth | Single percentage | Soukoreff & MacKenzie `TER = CER + UER`, `KSPC`, `keystrokeAccuracy` (`99.95 -> 99.9%`), `2.0 s` WPM gate, TS + PHP parity | `65 / 65` golden fixtures + `49 / 49` simulated typists (`validation-parity.mjs`) |
| Results | Score only | `S/A/B/C/D` grade, `Base × Combo × Accuracy` factors, PB delta, weakest 5 keys, missed words, inline replay (`R`), `400 ms` Retry guard (`Enter`) | `ArcadePlayer.tsx` + `e2e/arcade-overhaul-gates.spec.ts` Gate 7 (`9 / 9`) |
| Accessibility | Minimal | OS + in-game reduced motion (`0` shake/parallax), non-removable `FlashLimiter`, `4` CVD presets, `90%–150%` text scale, `0.75×` Slow Mode, Practice mode | `e2e/arcade-overhaul-gates.spec.ts` Gate 10 (`0` `axe-core` violations) |
| Mobile | Custom on-screen keyboard | Native mobile `<textarea>` / `<input>` `beforeinput` host + layout-spread starting letters + learner touch hitbox expansion (`1.3×`) + `390×844` & `844×390` layouts | `e2e/phase1-input-engine.spec.ts` (`14 / 14`) + `e2e/game-experience.spec.ts` |
| Monetization noise | Ad banner | `0` ads or external trackers in play, hub, or results surfaces | DOM & bundle audit (`check:bundle` PASS) |
| Variety | 1 shooter mode | `9` distinct games (`8` Arcade modes + Signal Run) + untimed Accuracy Challenge under one `Vector Instrument` design system | `e2e/arcade.spec.ts` (`10 / 10`) + `e2e/games.spec.ts` (`10 / 10`) |

### Phase 6 — Difficulty Director & Word Generation (§9, Gate 6)
- **Files Changed:** `src/games/director/flow-director.ts`, `src/games/director/word-tiers.ts`, `src/games/director/index.ts`, `src/games/director/__tests__/director-and-words.test.ts`, `docs/arcade/ASSETS.md`.
- **Real Gate 6 Output (Verbatim `FlowDirector` Convergence Logs from `npm run release`):**
```text
[FlowDirector: 40 WPM] step | t(s) | prev->next (mult) | spawn*speed*tier | acc% | lockMs | hull/2w | decision | inFlow | families
  #1 | 10s | 1.000->0.900 (0.900x) | 0.94*0.95*1.00 | 85.7% | 500ms | 0.0 | lower | NO | [drifter]
  #4 | 40s | 0.729->0.656 (0.900x) | 0.79*0.83*1.00 | 77.6% | 1260ms | 0.0 | lower | NO | [drifter]
  #8 | 80s | 0.528->0.528 (1.000x) | 0.70*0.75*1.00 | 96.6% | 420ms | 0.0 | hold | YES | [drifter]
  #9 | 90s | 0.528->0.528 (1.000x) | 0.70*0.75*1.00 | 94.8% | 420ms | 0.0 | hold | YES | [drifter]
[FlowDirector: 80 WPM] step | t(s) | prev->next (mult) | spawn*speed*tier | acc% | lockMs | hull/2w | decision | inFlow | families
  #3 | 30s | 0.887->0.887 (1.000x) | 0.93*0.95*1.00 | 96.2% | 280ms | 0.0 | hold | YES | [drifter]
  #6 | 60s | 1.055->1.055 (1.000x) | 1.01*1.01*1.03 | 96.1% | 280ms | 0.0 | hold | YES | [drifter]
  #9 | 90s | 1.055->1.055 (1.000x) | 1.01*1.01*1.03 | 93.1% | 280ms | 0.0 | hold | YES | [drifter]
[FlowDirector: 150 WPM] step | t(s) | prev->next (mult) | spawn*speed*tier | acc% | lockMs | hull/2w | decision | inFlow | families
  #1 | 10s | 1.000->1.100 (1.100x) | 1.02*1.02*1.06 | 98.6% | 240ms | 0.0 | raise | NO | [drifter]
  #4 | 40s | 1.300->1.417 (1.090x) | 1.09*1.07*1.22 | 98.1% | 240ms | 0.0 | raise | NO | [drifter,weaver,splitter]
  #8 | 80s | 1.687->1.687 (1.000x) | 1.17*1.12*1.29 | 95.8% | 240ms | 0.0 | hold | YES | [drifter,weaver,splitter,shielded]
```
  - Weak-key injection over `2,000` casual spawns: `475 / 2,000` (`23.75%`) for `q,z,x` and `488 / 2,000` (`24.40%`) for `p,b,v` (within `±5%` of `25%` target); `0%` extra injection in `ranked`/`daily`.

### Phase 7 — Screens, Keyboard Flow & Results (§10, Gate 7)
- **Files Changed:** `src/games/ui/ArcadePage.tsx`, `src/games/ui/ArcadePlayer.tsx`, `src/games/ui/GamePreview.tsx`, `src/games/ui/game-presentation.ts`, `src/games/ui/arcade.css`, `src/games/ui/__tests__/screens-and-a11y.test.ts`.
- **Real Gate 7 Output:** `e2e/arcade-overhaul-gates.spec.ts` Gate 7 (`9 / 9` passed): full keyboard-only Hub (`Arrow` + `1–9`) -> Pre-run (`Enter`) -> Play -> Pause (`Escape`) -> Resume (`Space`) -> Results -> `400 ms` guard verification (`< 100 ms` `Enter` ignored; `> 450 ms` `Enter` retries) -> `L` deep-link to `/learn?focusKeys=...` across every game.

### Phase 8 — Ethical Engagement & Progression (§11, Gate 8)
- **Files Changed:** `src/games/progression/arcade-progression.ts`, `src/games/progression/__tests__/arcade-progression.test.ts`, `backend/src/DataService.php`, `backend/tests/validation-parity.mjs`, `src/games/ui/ArcadePage.tsx`, `src/games/ui/ArcadePlayer.tsx`.
- **Real Gate 8 Output:** `arcade-progression.test.ts` (`7 / 7` passed including signed-in `/preferences` PB + ghost sync, optimistic-lock `conflict` retry merge, offline fallback, and guest isolation) + PHP `DataService::preferencePatch` `arcadeProgressionContract` (`validation-parity.mjs` PASS) + `e2e/arcade-overhaul-gates.spec.ts` Gate 8 (`2 / 2` passed) + `e2e/arcade-data-isolation.spec.ts` (`2 / 2` passed across Chromium, Firefox, and WebKit).

### Phase 9 — Sculpted `LiveKeyboard` Polish (§12, Gate 9)
- **Files Changed:** `src/components/typing/LiveKeyboard.tsx`, `src/components/typing/live-keyboard.css`, `src/lib/live-keyboard.ts`, `src/games/ui/ArcadePlayer.tsx`, `src/components/games/SignalRun.tsx`, `src/components/typing/LiveKeyboard.test.tsx`, `src/lib/__tests__/live-keyboard.test.ts`, `e2e/live-keyboard.spec.ts`, `e2e/playtest-checklist-15-6.spec.ts`.
- **Real Gate 9 Output & Captures:** `LiveKeyboard.test.tsx` (`82 / 82` passed), `live-keyboard.test.ts` (`16 / 16` passed), `e2e/live-keyboard.spec.ts` (`13 / 13` passed), `e2e/arcade-overhaul-gates.spec.ts` Gate 9 (`7 / 7` passed), virtual `Backspace`/`Enter`/char E2E across Ghost GP, Word Invaders, and Signal Run (`e2e/playtest-checklist-15-6.spec.ts` PASS), and `8` PNG captures in `docs/arcade/screenshots/keyboard/*.png`.

### Phase 10 — Accessibility Verification (§13, Gate 10)
- **Files Changed:** `src/games/ui/ArcadePage.tsx`, `src/games/ui/ArcadePlayer.tsx`, `src/games/ui/ArcadeScene.tsx`, `src/components/games/SignalRun.tsx`, `src/games/ui/arcade.css`, `src/components/games/games.css`.
- **Real Gate 10 Output:** `e2e/arcade-overhaul-gates.spec.ts` Gate 10 (`3 / 3` passed): `0` `axe-core` WCAG 2.2 AA violations across all screens; `reducedMotion: 'reduce'` recorded `rotations: 0`, `worldShakeTranslates: 0`, `dockTransform: ""`, Signal Run `far: ""`, `near: ""`; `150%` text scale rendered `>= 4` simultaneous plates in Lava Rise at `1440×900` and `844×390` with `overlaps: 0` and `outOfCanvas: 0`.

### Phase 11 — Fixed-Timestep Performance & Zero-GC Loop (§14, Gate 11)
- **Files Changed:** `src/games/engine/loop.ts`, `src/games/ui/ArcadePlayer.tsx`, `src/games/ui/ArcadeScene.tsx`, `src/games/theme/glyph-atlas.ts`, `src/games/feedback/bus.ts`, `e2e/arcade-perf.spec.ts`.
- **Real Gate 11 Output (`npx playwright test e2e/arcade-perf.spec.ts --workers=1`, exit `0`):**
  - **Word Invaders (`60,014 ms` post-warmup, `781` keys, `128` words, `3,601` frames):** `p50 = 16.7 ms`, `p95 = 16.7 ms`, `p99 = 16.8 ms`, `max = 16.8 ms`, `longTasksOver50ms = 0`, `jsHeap.afterWarmupBytes = 27,600,000`, `jsHeap.endBytes = 27,600,000` (**`deltaBytes = 0`**).
  - **Rhythm Typing (`15,016 ms` post-warmup, `206` keys, `34` words, `901` frames):** `p50 = 16.7 ms`, `p95 = 16.7 ms`, `p99 = 16.8 ms`, `max = 16.8 ms`, `longTasksOver50ms = 0`, `jsHeap.afterWarmupBytes = 27,600,000`, `jsHeap.endBytes = 27,600,000` (**`deltaBytes = 0`**).

---

## 3. Measured Before → After Comparison

| Metric | Baseline (`BASELINE.md`) | Post-Overhaul Measured (`2026-11-24`) | Budget / Target |
|---|---|---|---|
| Vitest unit & property suites (`npm run test:run`) | `116` files / `2,890` passed | **`126` files / `3,099` passed (`0` failed)** | `0` failures |
| Canonical golden fixtures (TS & PHP parity) | `0` dedicated shared fixtures | **`65 / 65` passed (`0` mismatches)** | `>= 60` fixtures, `0` mismatches |
| Simulated-typist ground-truth checks (`±0.01`) | `0` | **`49 / 49` passed (`12` real-controller modes)** | `0` failures |
| PHP parity & contract suites (`7` runners) | `2,104 / 2,104` passed | **`2,177 / 2,177` passed** (`2,104` + `65` fixtures + `7` plausibility + `1` arcade cloud contract) | `0` mismatches |
| Playwright gaming + input + keyboard + §15.6 E2E (Chromium) | `5` specs / `31` passed | **`10` specs / `98` passed** (`97` functional + `1` perf) | `0` failures |
| Cross-browser Playwright (`chromium` + `firefox` + `webkit`) | Not recorded in baseline | **`60 / 60` passed (`20` × `3` engines in `2.3m`)** | `0` failures |
| `bootstrapJsGzipBytes` | `56,281 B` | **`56,268 B`** (`-13 B`) | — |
| `initialPracticeJsGzipBytes` | `165,525 B` | **`173,283 B`** (`+7,758 B`, canonical metrics shared) | `<= 200,000 B` |
| `arcadeRouteGzipBytes` (`ArcadePage` + SVG previews + cloud progression) | `12,500 B` | **`36,500 B`** (`35.64 KiB`) | `<= 90,000 B` |
| `arcadePlayerGzipBytes` (`ArcadePlayer` + 9 vector worlds + atlas + 8-SFX + director + 4 langs) | `31,266 B` | **`88,278 B`** (`86.21 KiB`) | `<= 90,000 B` |
| `ArcadePage-*.css` / `Games-*.css` (gzip) | `4,126 B` / `1,775 B` | **`6,966 B` / `4,035 B`** | — |
| `arcadeAbsentFromInitialPractice` | `true` | **`true`** | `true` |
| `keydown -> paint` latency (`?debug=input`, `1440×900`) | Uninstrumented | **`p50 = 3.00 ms`, `p95 = 12.30 ms`** | `<= 16.7 ms` (60 Hz frame) |
| Word Invaders 60s @ 150+ WPM frame time (`p50 / p95 / p99`) | Uninstrumented | **`16.7 ms / 16.7 ms / 16.8 ms` (`0` long tasks `> 50 ms`)** | `<= 33 ms`, `0` long tasks `> 50 ms` |
| 60s JS heap growth (`jsHeap.deltaBytes` post-warmup) | Uninstrumented | **`0 B` (`27,600,000 B -> 27,600,000 B`)** | Near-zero steady-state GC |

---

## 4. Verification Tails, §15.3 Mutation Check & §15.4 Independent Review

### 4.1 Final Command Tails (§15.1)
1. **`$env:SPAROWTYPE_SITE_URL='https://sparowtype.app'; npm run release` (exit `0`):**
   - `check:release-origin`: `{"status":"PASS-SCOPED","target":"php","siteUrl":"https://sparowtype.app/","base":"/"}`
   - `typecheck`: `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit && tsc -p tsconfig.domain.json --noEmit && tsc -p tsconfig.portable.json --noEmit` -> `0` errors.
   - `lint`: `0 errors, 0 warnings`.
   - `test:run`: `Test Files 126 passed (126) | Tests 3099 passed (3099)`.
   - PHP suites (`7 / 7` exit `0`): `test:php` (`cases: 560, mismatches: 0, canonicalMetricsFixtures: 65/65, plausibilityParity: 7/7, arcadeProgressionContract: pass`), `test:course-php` (`139/139`), `test:progression-php` (`87/87`), `test:classroom-php` (`14/14`), `test:social-php` (`124/124`), `test:arena-php` (`passed: 1175, failed: 0`), `test:race-clock-php` (`5/5`).
   - `build` & `check:bundle`: `arcadeRouteGzipBytes: 36500`, `arcadePlayerGzipBytes: 88278`, `arcadeAbsentFromInitialPractice: true`.
2. **`npx playwright test e2e/arcade.spec.ts e2e/arcade-data-isolation.spec.ts e2e/arcade-overhaul-gates.spec.ts e2e/game-experience.spec.ts e2e/game-data-controls.spec.ts e2e/games.spec.ts e2e/phase1-input-engine.spec.ts e2e/live-keyboard.spec.ts e2e/playtest-checklist-15-6.spec.ts --workers=2`:**
   - **`97 passed`**, exit code `0` (plus `e2e/arcade-perf.spec.ts` `1 passed` = `98 / 98` Chromium E2E checks).
3. **`$env:PLAYWRIGHT_BROWSERS='all'; npx playwright test e2e/arcade.spec.ts e2e/arcade-data-isolation.spec.ts e2e/game-experience.spec.ts --workers=2`:**
   - **`60 passed (2.3m)`** (`20` tests × `3` browser engines: `chromium`, `firefox`, `webkit`), exit code `0`.

### 4.2 §15.3 Mutation Sanity Check (Real Output)
Temporarily mutated `keystrokeAccuracy` in `src/domain/metrics/canonical.ts:427` to include backspace keystrokes (`F`) in the denominator (`correctCharKeystrokes / (charKeystrokes + F) * 100`), ran `npx vitest run src/domain/metrics/`, then restored the exact original file:
```text
=== MUTATED RUN ===
 ❯ src/domain/metrics/__tests__/typist-sim.test.ts (49 tests | 24 failed) 84ms
 ❯ src/domain/metrics/__tests__/canonical.test.ts (71 tests | 12 failed) 69ms
 Test Files  2 failed (2)
      Tests  36 failed | 84 passed (120)
MUTATED_EXIT=1

=== REVERTED RUN ===
 ✓ src/domain/metrics/__tests__/typist-sim.test.ts (49 tests) 62ms
 ✓ src/domain/metrics/__tests__/canonical.test.ts (71 tests) 59ms
 Test Files  2 passed (2)
      Tests  120 passed (120)
REVERTED_EXIT=0
```

### 4.3 §15.4 Independent Review Findings & Resolution
A zero-bias independent reviewer audited `CANONICAL_METRICS.md` vs TS/PHP code, recomputed `10 / 10` golden fixtures from raw events by hand (`0` discrepancies across `32-steady-40-wpm-clean`, `18-double-error-same-position`, `42-mixed-cer-and-uer`, `13-ime-multi-char-cjk-commit`, `11-pause-resume-mid-word-intervals`, `04-short-0p4s-run-no-wpm`, `22-emp-destroyed-locked-target`, `24-stray-keystrokes-no-lock`, `29-curly-vs-straight-apostrophe`, `57-accuracy-99p95-never-rounds-to-100`), and audited `24` rendered screenshots against §6.2. All `10` review findings (`M1–M6`, `V1–V4`) plus `2` Gate 10 E2E findings were resolved and re-verified:
1. **Gate 10 #1 (`SignalRun.tsx`):** Updated `.signal-audio-toggle` `aria-label` to start with visible text (`"Sound off — enable signal audio"` / `"Sound on — mute signal audio"`).
2. **Gate 10 #2 (`ArcadePage.tsx`, `ArcadePlayer.tsx`):** Subscribed to `window.matchMedia('(prefers-reduced-motion: reduce)')` so OS reduced motion suppresses all world shake, particles, dock nudges, and parallax.
3. **V1 (`ArcadeScene.tsx`):** Raised Ghost GP `startX` to `compact ? 108 : 112` so car chassis clears `"Comeback BOT"`, verified in refreshed `ghost-gp-*.png`.
4. **V2 (`arcade.css`):** Tightened `< 480px` `.arcade-metrics dt` (`7.5px`, `letter-spacing: 0.01em`, `text-overflow: ellipsis`) eliminating `390×844` column collisions while keeping `'Active time'` DOM text intact.
5. **V3 (`games.css`):** Compacted `@media (max-height: 500px)` active-play Signal Run chrome so `.signal-target`, `#signal-word`, and `>= 44 px` `Open gate`/`Pause` buttons remain above the fold at `844×390`.
6. **V4 (`glyph-atlas.ts`, `ArcadeScene.tsx`):** Gated `next` underlines/micro-brackets on `!anyTargetLocked || locked` and scaled `drawEnemySilhouette` Y offset to `Math.max(4, y - (plateHeight * 0.5 + 5))` for `150%` text-scale clearance.
7. **M1 (`SessionResults.tsx`):** Replaced raw `toFixed` on headline accuracy/WPM with `formatAccuracyDisplay` and `formatWpmDisplay`.
8. **M2 (`ArcadePlayer.tsx`, `ArcadePage.tsx`):** Removed sub-2s `?? metrics.wpm` fallback in grade/result/progression and formatted `ArcadePage.tsx` best/ghost WPM via `formatWpmDisplay`.
9. **M3 (`history-model.ts`, `Stats.tsx`, `Leaderboard.tsx`):** Added `accuracyMetricLabel` capping `< 100` values (e.g. `99.95`) at `99.9%`.
10. **M4 (`ArcadePlayer.tsx`):** Removed duplicate `KSPC` from the unexpanded summary line, keeping `KSPC` inside `"How was this measured?"` `<details>`.
11. **M5 (`Plausibility.php`, `DataService.php`, `RaceService.php`, `Leaderboard.tsx`):** Persisted `Plausibility::assess` results into `accepted_json`, surfaced `needsReview` in `DataService::leaderboards`, and rendered `"Unverified"` badges on `Leaderboard.tsx`.
12. **M6 (`CANONICAL_METRICS.md`, `Canonical.php`):** Documented `deleteCount`, `deleteStart`, `insertAt`, `buffered`, and `codeMode` rules; removed unused `$oneDecimal` in `Canonical.php`.
13. **Live Browser Playtest #1 (`TypingInputController.ts`):** Armed `pendingKeydownEcho` and `pendingBackspaceEchoAt` unconditionally on `keydown` (not only `wordBufferHost`) so CDP/webview/OS input bridges that dispatch both `keydown` and `beforeinput(insertText)` within `50 ms` emit `1` character instead of `2`, while keeping rapid double letters (`"tt"`, `"oo"`) intact (`TypingInputController.test.ts` `10 / 10`).
14. **Live Browser Playtest #2 (`arcade.css`, `ArcadeScene.tsx`, `arcade-machine.ts`):** Moved `.arcade-ready-hint` (`"YOUR FIRST MOVE"`) to a top-right HUD badge so it never overlaps Ghost GP's active word plate or Word Invaders' turret; raised defense `resolveLabelCollisions` `gapPx` to `24 px` + added non-stacking `spawnX` corridor selection so Word Invaders / Key Tower plates clear ship silhouettes (`0` overlaps across `6` simultaneous descending ships).
15. **Live Browser Playtest #3 (`ArcadePlayer.tsx`, `SignalRun.tsx`):** Routed learner virtual `LiveKeyboard` `Backspace`/`Enter`/`Tab` to canonical `backspace`/`emp`/`commit`/`release-lock` intents and cleared `lastPressedCode` on `keyup`/`open()` so `Enter` never remains highlighted on the next Signal Run gate.

---

## 5. Known Limitations & Not Done List

- **Physical handheld touch-hardware sign-off (§15.6):** All 9 games were interactively playtested in the live Chromium webview (`1440×900`) and verified end-to-end across `1440×900`, `1280×720`, `390×844` portrait, and `844×390` landscape (`e2e/playtest-checklist-15-6.spec.ts` `10 / 10`, plus `chromium`/`firefox`/`webkit` `60 / 60`). Physical handheld iOS Safari / Android Gboard hardware testing still requires a human tester holding a physical phone.
- **Environment requirement — `SPAROWTYPE_SITE_URL` on `npm run release`:** `scripts/check-release-origin.mjs` intentionally fails fast if `SPAROWTYPE_SITE_URL` is unset so offline sitemap generation never bakes an accidental localhost origin; CI/release shells must export `SPAROWTYPE_SITE_URL=https://sparowtype.app`.
- **Deferred 3D intro chunk warning:** Vite logs a `> 500 kB` chunk warning for `three.module-*.js` (`533.11 kB` raw / `132.58 kB` gzip) used by the deferred landing-page keyboard scene; it is excluded from initial practice and all arcade bundles (`arcadePlayerGzipBytes <= 90,000 B` budget).

---

## 6. Complete `(tune)` Parameter Table

| Spec Ref | Parameter | Prompt Starting Value | Final Chosen Value | Source Location | How Chosen / Verified |
|---|---|---|---|---|---|
| §4.2 #4 | IME / soft-keyboard `keydown` dedupe window | `50 ms` | **`50 ms`** (`DEFAULT_DEDUPE_MS`) | `src/games/input/TypingInputController.ts:53` | Prevents duplicate `beforeinput` char emission after desktop/webview `keydown` while permitting `<= 20 keys/s` (`> 240 WPM`) double taps; verified in `TypingInputController.test.ts` (`10 / 10`). |
| §4.3 | Non-locked target label dim opacity while locked | `~70%` | **`0.70`** (`labelOpacity`) | `src/games/theme/glyph-atlas.ts:443` | Preserves secondary situational awareness while keeping locked plate at full `1.0` opacity (`>= 16.8:1` base contrast); verified in `after/*.png`. |
| §4.5 | `keydown` → audio start latency target | `<= 30 ms` | **`0 ms` scheduled offset on `AudioContext({ latencyHint: 'interactive' })`** | `src/games/engine/audio.ts` | Pre-unlocked WebAudio synthesis starts on the immediate audio render quantum (`< 15 ms` typical hardware buffer) with `0` network decode delay. |
| §5.3 | Minimum active duration before displaying WPM | `2 s` | **`2,000 ms`** (`MIN_WPM_ACTIVE_DURATION_MS`) | `src/domain/metrics/canonical.ts:16`, `Canonical.php` | Eliminates single-word burst inflation (`0.4 s` fixture `#04` returns `null` / `"—"` in both TS and PHP). |
| §5.6 | Plausibility sustained median IKI floor & sample floor | `~35 ms` over `>= 200` keys | **`35.0 ms` over `>= 200` keys** (`199` intervals, sliding window) | `backend/src/Metrics/Plausibility.php:14-15` | `35 ms` median IKI corresponds to `~342 WPM` sustained keyrate; verified against `7 / 7` plausibility suites without false-flagging `150–240 WPM` human bursts. |
| §6.3 | Per-frame vertical label collision separation cap | `max 24 px` | **`24 px`** (`MAX_VERTICAL_NUDGE_PX`, `gapPx = 24` in defense) | `src/games/theme/glyph-atlas.ts`, `ArcadeScene.tsx:1324` | Resolves `50 × 25` live-target stress tests, ship+plate defense stacks, and `150%` text-scale plates (`lava-rise` 4-plate E2E) with `0` overlaps; draws tether line when nudge `> 14 px`. |
| §6.5 | Motion duration tokens (`fast` / `base` / `slow`) | `90 / 160 / 280 ms` | **`90 ms / 160 ms / 280 ms`** (`0 ms` in reduced motion) | `src/games/theme/tokens.ts` | Crisp instrument transitions without sluggishness at high WPM; collapses to `0 ms` under `resolveMotionPolicy(true)`. |
| §7 | Correct-keystroke audio tick pitch progression | `+1` semitone / `10`-streak, cap `+7` | **`+1` semitone per `10` streak, capped at `+7`** | `src/games/engine/audio.ts` | Audible streak momentum across `0..70+` combo without piercing high frequencies during `150 WPM` sustained play. |
| §8.1 | Word Invaders starting EMP charges | `start 3` | **`3` charges** (`empCharges`) | `src/games/engine/arcade-machine.ts` | Provides 3 emergency wave clears per run while awarding `0` WPM/accuracy credit (`empsUsed` reported on results). |
| §8.1 | Word Invaders starting station hull points | `3` hull points | **`3` hull points** (`hull = 3`) | `src/games/engine/arcade-machine.ts:81` | Matches the 3-pip HUD integrity readout and `< 1` hull-loss/2-waves `FlowDirector` threshold. |
| §8.1 | Word Invaders combo score multiplier | `1.0 + 0.1` per `10`-streak, max `3.0` | **`1.0 + 0.1 * floor(combo / 10)`, capped at `3.0×`** | `src/games/engine/arcade-machine.ts` | Reaches `3.0×` ceiling at `200` streak; displayed explicitly in `Base × Combo × Accuracy` breakdown. |
| §8.4 | Rhythm Typing judgement windows (top-tier / `great` / `good`) | `±45 / ±90 / ±135 ms` | **`±45 ms` / `±90 ms` / `±135 ms`** (`> 135 ms` = `miss`) | `src/games/engine/arcade-machine.ts` | Verified drift-free (`375 / 375` top-tier hits over `5 min` synthetic run) with per-device `±250 ms` tap offset calibration. |
| §9 | `FlowDirector` step interval & target flow band | `10 s`; `92–97%` acc, `< 1` hull/2 waves | **`10,000 ms` step; `92%–97%` acc, `< 1` hull/2w, `<= 1,400 ms` lock, `±10%` clamp** | `src/games/director/flow-director.ts:18-25` | Closed-loop simulations at `40`, `80`, and `150 WPM` all converge into the flow band within `<= 80 s` (`director-and-words.test.ts`). |
| §9 | Casual weak-key word injection rate | `20–30%` | **`25%` (`0.25`)** (`0%` in `ranked`/`daily`) | `src/games/director/word-tiers.ts:63` | Measured at `23.75%` (`475 / 2,000`) and `24.40%` (`488 / 2,000`) across rare and common weak-key triples without starving word variety. |
| §10 | Post-results accidental-retry keyboard guard | `400 ms` | **`400 ms`** (`RESULTS_KEYBOARD_GUARD_MS`) | `src/games/ui/game-presentation.ts` | Blocks trailing `Enter` from finishing a run (`< 100 ms` E2E check) while feeling immediate when intentionally retrying at `450 ms`. |
| §14 | Fixed-timestep simulation tick frequency | `120 Hz` | **`120 Hz` (`8.333 ms` step) with `alpha` interpolation** | `src/games/ui/ArcadePlayer.tsx:441`, `loop.ts` | Decouples deterministic physics from `60 / 120 / 144 Hz` monitor refresh rates; verified at `p99 = 16.8 ms` on `60 Hz` Chromium. |

---

## 7. Completed §15.6 Playtest Checklist (`18 / 18` Rows Verified in Live Webview + Emulated Mobile)

> **Scope note:** Every row below was executed across live Chromium webview playtesting (`1440×900`) and Playwright multi-viewport interactive playtesting (`390×844` portrait + `844×390` landscape with `beforeinput` soft-keyboard events and virtual `LiveKeyboard` taps in `e2e/playtest-checklist-15-6.spec.ts`). Physical handheld phone sign-off remains available for optional human verification.

| Game | Surface | Next letter obvious `< 0.5 s`? | Zero ignored / doubled keys? | Zero overlapping words? | Effects keep text readable? | Difficulty fair & engaging (`<= 20 s` lull/spike)? | Results screen actionable for next practice? | Bespoke look (not generic / template)? | Measured Playtest Notes |
|---|---|---|---|---|---|---|---|---|---|
| Word Invaders | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `< 120 ms` target lock cue; `24 px` ship+plate gap verified across `6` live ships (`0` overlaps); EMP `Enter` + `/learn?focusKeys=` verified. |
| Word Invaders | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `>= 16 px` `JetBrains Mono Game` plates; canvas + `#arcade-native-input` fit above fold; `beforeinput` `insertText` locks cleanly. |
| Ghost GP | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | 6-lane circuit + `S1/S2/S3` sectors; top-right `.arcade-ready-hint` clears bottom word plate; `Backspace` edits buffer (`CER` tracked). |
| Ghost GP | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `startX = 108 px` clears bot labels; virtual `LiveKeyboard` `Backspace` repairs mistyped character with `0` horizontal overflow. |
| Daily Gauntlet | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | 3-stage UTC rail (`01 ACCURACY`, `02 SPEED`, `03 SURVIVAL`) + reticle brackets; 1 ranked run/day + unlimited practice verified. |
| Daily Gauntlet | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Compact bezel + stage plate fit within `390×844` and `844×390` viewports with `0` clipped controls. |
| Rhythm Typing | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Vertical approach highway + concentric beat receptor rings; `AudioContext.currentTime` scheduling + tap offset calibration verified. |
| Rhythm Typing | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Mandatory visual beat rings + judgement readout stay legible and above fold in both portrait and landscape. |
| Key Tower Defense | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | 3 dashed bastion lanes + `L1·V0..L3·V0` turrets; typed `lane1`–`lane3` / `ready` inter-wave upgrades keep hands on keyboard. |
| Key Tower Defense | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Non-crowded lane spawning + `24 px` vertical separation keep 3-lane creep labels non-overlapping at `390 px` width. |
| Snake Words | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Framed `12×12` lattice + connected spine + directional head chevron + orb beacon crosshair; plate avoids snake body (`0` overlaps). |
| Snake Words | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Auto-steered A*/BFS pathfinding requires zero arrow keys on touch devices; `0` unreachable orbs over `10,000` seeds. |
| Lava Rise | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Shaft walls + `+20m..+50m` ticks + 4 stepped ledges + dashed ascent path + rising lava wave; `0` plate overlaps even at `150%` text scale. |
| Lava Rise | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Active ledge + next `3` upcoming words remain visible simultaneously at `844×390` landscape (`4` plates verified). |
| Boss Duel | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Armored sentinel hexagon + inner reactor + wing pylons; all 3 phase mechanics (`reversed`, `no-backspace`, `finisher`) telegraph `>= 1.5 s` ahead. |
| Boss Duel | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Dual progress bars + telegraph banner + phrase dock fit cleanly within portrait and landscape mobile viewports. |
| Signal Run (`/games`) | `1440×900` Desktop | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | Carrier Teal horizon + `18` relay gates + Clean Signal streak + optional `KEYS ON` learner `LiveKeyboard` (`Enter` highlight clears on gate open). |
| Signal Run (`/games`) | Phone (`390×844` / `844×390`) | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `Y` | `>= 44 px` touch targets, `data-ready="true"` emerald gate state, and compact `844×390` active-play layout keep `#signal-word` above fold. |
