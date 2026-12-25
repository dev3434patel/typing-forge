# SparowTyping Arcade — "Vector Instrument" Art Bible

**Canonical Source Modules:** `src/games/theme/tokens.ts`, `src/games/theme/glyph-atlas.ts`, `src/games/feedback/bus.ts`, `src/games/feedback/flash-limiter.ts`, `src/games/engine/audio.ts`  
**Scope:** All 8 Arcade modes (`word-invaders`, `ghost-gp`, `daily-gauntlet`, `rhythm-typing`, `key-tower`, `snake-words`, `lava-rise`, `boss-duel`) plus `signal-run` (`/games`).

---

## 1. Visual Philosophy: "Vector Instrument" (§6.1)

The SparowTyping Typing Arcade pairs crisp vector-arcade world geometry (in the lineage of *Tempest*, *Asteroids*, and *Geometry Wars*) with a calm, matte avionics/oscilloscope HUD:

1. **World Layer (Canvas2D):**
   - Thin vector strokes (`1.5–2.5 px` at DPR `1.0`; canvas rasterization capped at `DPR <= 2.0`).
   - Additive blending (`globalCompositeOperation = 'lighter'`) is reserved strictly for active kinetic energy: weapon beams, thruster plumes, and pooled destruction sparks (`12–24` particles). Additive blending is **never** applied to typography, backing plates, or HUD elements.
   - Deep near-black background (`L < 0.004`) tinted with a single game-specific hue, paired with one slow parallax reference plane (tilted horizon grid, lane markers, beat staves, or contour lines) that communicates forward progress.
2. **Word Layer (Highest Visual Priority):**
   - Monospace glyphs rendered via a pre-rasterized Canvas2D `GlyphAtlas` (`src/games/theme/glyph-atlas.ts`) over a dark translucent backing plate (`#0D111A` at `0.92` alpha) achieving **`16.83:1–19.00:1` WCAG contrast** for untyped letters (well above the `7.0:1` WCAG AAA floor).
   - Never rotated, never skewed, never blurred, never motion-blurred, and **never shaken** during world camera trauma.
3. **HUD Layer (DOM):**
   - Matte, flat instrument strips pinned to viewport edges — never floating over the center play corridor.
   - Crisp `1 px` structural rules (`--arc-neutral-2`), tabular numerals (`font-variant-numeric: tabular-nums`), small-caps telemetry captions, zero backdrop-blur, zero glassmorphism.

---

## 2. Color System & Measured Contrast Ratios (§6.4)

### 2.1 Shared 5-Step Neutral Scale

| Step | CSS Custom Property | Swatch Name | Hex | HSL | Rel. Luminance | Contrast vs `step0` | Contrast vs `step1` | Primary Role |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `step0` | `--arc-neutral-0` | Void Base | `#07090E` | `hsl(223 33% 4%)` | `0.0027` | `1.00:1` | `1.05:1` | Base world canvas fill |
| `step1` | `--arc-neutral-1` | Instrument Plate | `#0D111A` | `hsl(222 33% 8%)` | `0.0056` | `1.05:1` | `1.00:1` | Word label backing plate & matte HUD surface |
| `step2` | `--arc-neutral-2` | Hairline Rule | `#1C2434` | `hsl(220 30% 16%)` | `0.0176` | `1.28:1` | `1.21:1` | `1 px` structural rules, grid dividers, inactive slots |
| `step3` | `--arc-neutral-3` | Telemetry Muted | `#93A1B8` | `hsl(217 21% 65%)` | `0.3515` | `7.62:1` | `7.22:1` | Small-caps HUD labels & secondary captions |
| `step4` | `--arc-neutral-4` | Phosphor Ink | `#EEF2F8` | `hsl(216 42% 95%)` | `0.8846` | `17.73:1` | `16.81:1` | Untyped `remaining` word letters & primary numerals |

### 2.2 Semantic Tokens & Non-Color Redundancy

Color is **never** the sole carrier of semantic state. Every semantic token is paired with a distinct geometric shape, stroke pattern, and spatial cue:

| Token | CSS Variable | Default Hex | HSL | Contrast vs `step1` | Geometric Shape | Symbol | Stroke Pattern | Spatial / Structural Cue |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `correct` | `--arc-correct` | `#4AF7D4` | `hsl(168 91% 63%)` | `13.98:1` | `check-tick` | `✓` | `solid` | Completed prefix advance + solid baseline rule |
| `error` | `--arc-error` | `#FF5C6C` | `hsl(354 100% 68%)` | `6.29:1` | `cross-notch` | `×` | `dashed` | Expected-letter split bar + top `×` tick + dashed dock border |
| `warn` | `--arc-warn` | `#FFC43D` | `hsl(42 100% 62%)` | `11.88:1` | `triangle-beacon` | `▲` | `dotted` | Top-edge telemetry strip + triangle marker |
| `focus` | `--arc-focus` | `#549BFF` | `hsl(215 100% 66%)` | `6.75:1` | `corner-brackets` | `[ ]` | `double-bracket` | 4-corner outer reticle brackets + next-letter underline |

#### Colorblind Presets & LMS Simulation Distinguishability (`src/games/theme/tokens.ts`)

| Preset | `--arc-correct` | `--arc-error` | `--arc-warn` | `--arc-focus` | Min Pairwise CIE76 `ΔE` Under Target LMS Simulator |
| --- | --- | --- | --- | --- | --- |
| `none` (Default) | `#4AF7D4` | `#FF5C6C` | `#FFC43D` | `#549BFF` | `42.60` (deutan) / `34.86` (protan) / `24.93` (tritan) |
| `deuteranopia` | `#7CE8FF` | `#E86A24` | `#FFE14D` | `#3B7CFF` | `27.11` |
| `protanopia` | `#82ECFF` | `#F07828` | `#FFE45C` | `#4280FF` | `31.93` |
| `tritanopia` | `#62F7E8` | `#FF4F64` | `#FFB899` | `#28A9C8` | `25.31` |

### 2.3 Single `--arc-accent` Per Game Across All 9 Modes

Each mode uses **one** signature phosphor accent hue over a matching deep near-black canvas tint. Multi-stop decorative gradients are forbidden.

| Game ID | Mode Title | Accent Swatch | `--arc-accent` Hex | Accent HSL | World Bg Hex | Composited Plate Hex (`α=0.92`) | Accent vs Plate | `remaining` vs Plate | `next` (`#FFFFFF`) vs Plate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `word-invaders` | Word Invaders | Ion Periwinkle | `#A99BFF` | `hsl(248 100% 80%)` | `#080913` | `#0D1019` | `7.98:1` | `16.91:1` | `19.00:1` |
| `ghost-gp` | Ghost GP | Telemetry Coral | `#FF8A80` | `hsl(5 100% 75%)` | `#11090B` | `#0D1019` | `8.32:1` | `16.91:1` | `19.00:1` |
| `daily-gauntlet` | Daily Gauntlet | Chronometer Lime | `#C6FF3D` | `hsl(78 100% 62%)` | `#0B0F07` | `#0D1118` | `16.00:1` | `16.83:1` | `18.91:1` |
| `rhythm-typing` | Rhythm Typing | Oscilloscope Cyan | `#2EE6FF` | `hsl(187 100% 59%)` | `#060E13` | `#0C1119` | `12.51:1` | `16.84:1` | `18.92:1` |
| `key-tower` | Key Tower Defense | Bastion Chartreuse | `#9BE83A` | `hsl(87 80% 57%)` | `#090F07` | `#0D1118` | `12.60:1` | `16.83:1` | `18.91:1` |
| `snake-words` | Snake Words | Vector Emerald | `#38E8A6` | `hsl(158 79% 56%)` | `#06100D` | `#0C1119` | `11.95:1` | `16.84:1` | `18.92:1` |
| `lava-rise` | Lava Rise | Thermal Amber | `#FFA14A` | `hsl(29 100% 65%)` | `#120B06` | `#0D1118` | `9.41:1` | `16.83:1` | `18.91:1` |
| `boss-duel` | Boss Duel | Signal Magenta | `#F48CFF` | `hsl(294 100% 77%)` | `#100813` | `#0D1019` | `9.09:1` | `16.91:1` | `19.00:1` |
| `signal-run` | Signal Run | Carrier Teal | `#4AF2EA` | `hsl(177 86% 62%)` | `#061012` | `#0C1119` | `13.68:1` | `16.84:1` | `18.92:1` |

---

## 3. Typography & Type Specimen (§6.3)

No screen activates more than **two** typefaces simultaneously:
- **In-run play surface:** `JetBrains Mono Variable` (word labels, key badges, live telemetry) + `Inter Variable` (HUD small-caps captions & controls).
- **Hub / Results headers:** `Sora Variable` (display titles & tabular grade/score headers) + `Inter Variable` (body copy & breakdown tables), with `JetBrains Mono Variable` confined to key/word specimens.

### 3.1 Type Specimen

```text
[WORD LABELS & TELEMETRY — JetBrains Mono Variable, OFL-1.1, font-display: block]
  Weight 500 · Base 20 px @ 1280×720 · Mobile floor 16 px CSS · Scale 90%–150%
  Homoglyph Disambiguation Specimen:
    il1I | 0OQo | rn vs m | cl vs d | () [] {} <> | ' ’ " ” - – —
    v e c t o r   s i g n a l   h o r i z o n   0 1 2 3 4 5 6 7 8 9

[DISPLAY & TABULAR READOUTS — Sora Variable, OFL-1.1, tabular-nums]
  Weight 600–700 · Tracking -0.035em · Line-height 1.18–1.30
  Specimen: WAVE 07 CLEARED · 14,280 PTS · 98.4% ACC · 112 WPM

[HUD CAPTIONS & CONTROLS — Inter Variable, OFL-1.1]
  Weight 500–600 · 10–13 px · Small-caps tracking +0.08em on instrument labels
  Specimen: HULL INTEGRITY · PEAK COMBO · LOCK TARGET · PAUSE [ESC]
```

---

## 4. Word Label Anatomy & Per-Letter State Diagram (§6.3)

### 4.1 Structural & Collision Rules
- **Pre-rasterized Atlas (`GlyphAtlas`):** Printable ASCII and Latin-1 characters are pre-baked into a 4-band Canvas2D sheet at `clamp(devicePixelRatio, 1, 2)` for crisp, cross-browser-identical rendering via `ctx.drawImage` with zero per-frame string allocations.
- **Locked Target Reticle:** Locked target displays `1.5 px` `--arc-accent` outer corner brackets at `1.0` opacity (`1.08 -> 1.00` snap over `120 ms`; static `1.00` under reduced motion). All unlocked labels dim to `0.70` opacity while keeping `>= 7.0:1` contrast.
- **Deterministic Label Separation (`resolveLabelCollisions`):** Preallocated typed-array pass nudges colliding labels vertically by `<= 24 px` (locked target and nearest threats win priority), with horizontal corridor fallback for dense clusters so zero bounding boxes overlap.

### 4.2 Per-Letter State Diagram (`[typed, next, remaining, error-on-next]`)

```text
  LOCKED WORD LABEL ("signal", typedCount = 2) — Normal Next State:
  ┌─                                                    ─┐  <-- 4-corner reticle (--arc-accent)
  │  ╭────────────────────────────────────────────────╮  │  <-- Plate: #0D111A @ 0.92 alpha
  │  │   s   i  ┌g┐  n   a   l                        │  │      1.5 px --arc-accent border
  │  │          ═══                                   │  │
  │  ╰────────────────────────────────────────────────╯  │
  └─     ▲   ▲   ▲   ▲   ▲   ▲                          ─┘
         │   │   │   └───┴───┴── remaining: #EEF2F8 (alpha 1.0, >= 16.8:1 contrast)
         │   │   └────────────── next:      #FFFFFF + 2 px underline + top micro-brackets
         │   │                              1.00 -> 1.04 pulse (static 1.00 in reduced motion)
         └───┴────────────────── typed:     --arc-accent @ 0.78 alpha

  WRONG KEY WHILE LOCKED ("signal", typedCount = 2, errorOnNext = true):
  ┌─                                                    ─┐
  │  ╭────────────────────────────────────────────────╮  │
  │  │   s   i   ×                                    │  │  <-- Top cross-tick shape cue
  │  │          ‹g›  n   a   l                        │  │  <-- ONLY 'g' nudges <= ±2 px
  │  │          ═ ═                                   │  │  <-- Split baseline bar (--arc-error)
  │  ╰────────────────────────────────────────────────╯  │      Plate & other letters stay still!
  └─                                                    ─┘      (0 px nudge in reduced motion)

  State Transitions per Letter Index `i`:
  [remaining] ──(i === typedCount)──► [next] ──(correct char)──► [typed]
                                        │ ▲
                             (wrong key)│ │(160 ms decay or next valid char)
                                        ▼ │
                                  [error-on-next]
```

---

## 5. Annotated Reference Frame Layouts — All 9 Games (§6.6)

Spacing follows a strict `4 px` grid. HUD telemetry strips stay docked to top/bottom perimeter edges; the central playfield remains clear of modal cards or decorative overlays during play.

### 5.1 Word Invaders (`word-invaders` · Accent `#A99BFF`)
```text
+------------------------------------------------------------------------------+
| [IN PLAY] WORD INVADERS        HULL ■■■  EMP ●●●  COMBO ×1.4   SCORE 014,200 | <- Top HUD (1px rule)
+------------------------------------------------------------------------------+
|      \        ·         ╭─────────╮                  ·              /        |
|       \    [drifter]    │  orbit  │ (dim 0.70)                     /         |
|        \                ╰─────────╯         ┌─ ╭──────────╮ ─┐    /          |
|         \         ╭────────╮                │  │ v e[c]tor│  │   /           | <- Locked target +
|          \        │  flare │                └─ ╰──────────╯ ─┘  /            |    reticle + beam
|           \       ╰────────╯                       ╱           /             |
|            \──────────────[tilted horizon grid]───╱───────────/              |
|──────────────────────────────────────────────────╱───────────────────────────| <- Defense perimeter
|                                     ╱▲╲         ╱                            | <- Turret + thruster
+------------------------------------------------------------------------------+
| LOCKED: ve[c]tor                              LAST KEY [C]  [textarea focus] | <- Matte Input Dock
+------------------------------------------------------------------------------+
```

### 5.2 Ghost GP (`ghost-gp` · Accent `#FF8A80`)
```text
+------------------------------------------------------------------------------+
| [IN PLAY] GHOST GP             SECTOR 02/04   CER 0.8%   NET 094 WPM  00:31.4|
+------------------------------------------------------------------------------+
|  YOU       ═══════════════[===▶] - - - - - - - - - - - - - - - - - - - - ╫   | <- Car x = exact
|  PB GHOST  ════════════[==▷] - - - - - - - - - - - - - - - - - - - - - - ╫   |    credited chars
|  PACE BOT  ══════════[==▷] - - - - - - - - - - - - - - - - - - - - - - - ╫   | <- Finish line ╫
|                                                                              |
|        ╭────────────────────────────────────────────────────────────╮        |
|        │ steady  lines  carry  [s]peed  across  the  narrow  ridge  │        | <- Monospace passage
|        ╰────────────────────────────────────────────────────────────╯        |    (backspace active)
+------------------------------------------------------------------------------+
| PASSAGE BUFFER: [steady lines carry |                              ] [ESC]   |
+------------------------------------------------------------------------------+
```

### 5.3 Daily Gauntlet (`daily-gauntlet` · Accent `#C6FF3D`)
```text
+------------------------------------------------------------------------------+
| [UTC SEED 2026-11-24] DAILY GAUNTLET   STAGE 2/3 SPEED   ACC 97.6%   088 WPM |
+------------------------------------------------------------------------------+
|                                                                              |
|        ●══════════●══════════●══════════◉─ ─ ─ ─ ─ ○─ ─ ─ ─ ─ ○              | <- 6-node stage rail
|      STG 1                  48%         ▲                                    |    (--arc-accent)
|                                                                              |
|             ╭──────────────────────────────────────────────────╮             |
|             │ clear  harbor  signals  [g]uide  every  vessel   │             | <- Atlas word strip
|             ╰──────────────────────────────────────────────────╯             |
+------------------------------------------------------------------------------+
| ATTEMPT MODE: RANKED DAILY #1 · BACKSPACE REQUIRED        [input dock]       |
+------------------------------------------------------------------------------+
```

### 5.4 Rhythm Typing (`rhythm-typing` · Accent `#2EE6FF`)
```text
+------------------------------------------------------------------------------+
| [110 BPM · OFFSET +08ms] RHYTHM TYPING    STREAK 042    GREAT/EXACT   09,840 |
+------------------------------------------------------------------------------+
|                       ╭──────────╮                                           |
|                       │  [p]ulse │                                           |
|                       ╰────┬─────╯                                           |
|                            ▼                                                 |
|   ───────┃────────┃────────◎════════◉════════◎────────┃────────┃───────      | <- Mandatory visual
|                        [-135ms]  [BEAT]   [+135ms]                           |    beat staves + ring
|                       AudioContext.currentTime sync                          |    (deaf-accessible)
+------------------------------------------------------------------------------+
| TIMING WINDOW: ±45ms EXACT · ±90ms GREAT · ±135ms GOOD    [input dock]       |
+------------------------------------------------------------------------------+
```

### 5.5 Key Tower Defense (`key-tower` · Accent `#9BE83A`)
```text
+------------------------------------------------------------------------------+
| [WAVE 04] KEY TOWER DEFENSE     HULL ■■■   SCRAP 065   COMBO ×1.3    011,450 |
+------------------------------------------------------------------------------+
|      LANE 1                  LANE 2                  LANE 3                  |
|        ┆   ╭───────╮           ┆                       ┆   ╭──────────╮      |
|        ┆   │ [r]ay │           ┆   ┌─ ╭─────────╮ ─┐   ┆   │ splitter │      |
|        ┆   ╰───────╯           ┆   │  │ a[n]chor│  │   ┆   ╰──────────╯      |
|        ┆                       ┆   └─ ╰─────────╯ ─┘   ┆                     |
|     ┌──┴──┐                 ┌──┴──┐                 ┌──┴──┐                  |
|     │■■   │                 │■■■  │                 │■    │                  | <- Turrets + pips
+------------------------------------------------------------------------------+
| TYPE UPGRADE BETWEEN WAVES: [lane2] +25 SCRAP             [input dock]       |
+------------------------------------------------------------------------------+
```

### 5.6 Snake Words (`snake-words` · Accent `#38E8A6`)
```text
+------------------------------------------------------------------------------+
| [IN PLAY] SNAKE WORDS           LENGTH 09   SPEED 1.3×   ACC 98.1%   006,120 |
+------------------------------------------------------------------------------+
|                ┌────────────────────────────────────────┐                    |
|                │  ·   ·   ·   ·   ·   ·   ·   ·   ·   · │                    |
|                │  ·   ■═══■═══▶   ·   ·   ╭─────────╮ · │                    | <- Label never
|                │  ·   ║   ·   ·   ·   ·   │ [g]lade │ · │    occluded by
|                │  ·   ■   ·   ·   ·   ·   ╰────┬────╯ · │    snake segments
|                │  ·   ·   ·   ·   ·   ·   ·    ◎      · │ <- Food beacon ◎   |
|                └────────────────────────────────────────┘                    |
+------------------------------------------------------------------------------+
| STEER TARGET: [g]lade (auto-pathing active)               [input dock]       |
+------------------------------------------------------------------------------+
```

### 5.7 Lava Rise (`lava-rise` · Accent `#FFA14A`)
```text
+------------------------------------------------------------------------------+
| [IN PLAY] LAVA RISE       ALTITUDE 018m   HEAT SHIELD ■■□   PACE 0.8×  07,900|
+------------------------------------------------------------------------------+
|             [ledge +3]  ╭──────────╮                                         | <- Next 3 words
|                         │  summit  │                                         |    always visible
|                         ╰──────────╯     [ledge +2]  ╭─────────╮             |    (even @ 844×390)
|             [ledge +1]  ┌─ ╭─────────╮ ─┐            │  ridge  │             |
|                         │  │ c[r]est │  │            ╰─────────╯             |
|                         └─ ╰─────────╯ ─┘       ●                            | <- Climber avatar
|                                              ═══════                         |
| ≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈[thermal surface line]≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ |
+------------------------------------------------------------------------------+
| NEXT LEDGE: c[r]est                                       [input dock]       |
+------------------------------------------------------------------------------+
```

### 5.8 Boss Duel (`boss-duel` · Accent `#F48CFF`)
```text
+------------------------------------------------------------------------------+
| [PHASE 2/3] BOSS DUEL           TELEGRAPH 1.0s   ACC 96.9%   TIME 00:52.0    |
+------------------------------------------------------------------------------+
|                            ╱──────╲                                          |
|                           │  ╲  ╱  │  [▲ GLITCH: NO BACKSPACE]               | <- 1.0s telegraph +
|                            ╲──────╱                                          |    -6 dB music duck
|                                                                              |
|                ┌─ ╭──────────────────────────────────╮ ─┐                    |
|                │  │  s h i e l d   [h] a r m o n i c │  │                    | <- Counter/attack
|                └─ ╰──────────────────────────────────╯ ─┘                    |    phrase plate
|   YOU  ████████████████████████░░░░░░░░░░                                    |
|   BOSS ███████████████████░░░░░░░░░░░░░░░                                    |
+------------------------------------------------------------------------------+
| PHRASE INPUT: shield [h]armonic                           [input dock]       |
+------------------------------------------------------------------------------+
```

### 5.9 Signal Run (`signal-run` · Accent `#4AF2EA`)
```text
+------------------------------------------------------------------------------+
| [STAGE 02 · CLEAN SIGNAL +2] SIGNAL RUN      GATES 09/12   97.4%    086 WPM  |
+------------------------------------------------------------------------------+
|        ╱╲                 ╱╲                        ╱╲                       | <- Minimal vector
|   ────╱──╲───●═══════════◉──╲─── ─ ─ ○ ─ ─ ────────╱──╲──────                |    contour route
|             GATE 08     ▲ TRAVELLER  GATE 09                                 |    (single accent)
|                                                                              |
|                     ┌─ ╭──────────────────╮ ─┐                               |
|                     │  │  b e a c o n [s] │  │   [data-ready="true" ✓]       | <- Enter-to-commit
|                     └─ ╰──────────────────╯ ─┘                               |    word gate
+------------------------------------------------------------------------------+
| BUFFER: [beacons               ] [COMMIT ↵]               [STAGE TELEMETRY]  |
+------------------------------------------------------------------------------+
```

---

## 6. Motion, Juice & Photosensitivity Safety (§6.5 & §7)

- **Shared Duration & Easing Tokens (`src/games/theme/tokens.ts`):**
  - `fast`: `90 ms` | `base`: `160 ms` | `slow`: `280 ms`
  - Entrances: `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out) | Exits: `cubic-bezier(0.7, 0, 0.84, 0)` (ease-in)
- **World-Only Trauma Shake (`src/games/feedback/bus.ts`):**
  - `shake = trauma²`, capped strictly at **`<= 8.0 px`** radial translation and **`<= 0.6°`** rotation.
  - Applied **only** to the world canvas group — `hudTransform` and `wordLabelTransform` remain frozen at `{ offsetX: 0, offsetY: 0, rotationDeg: 0 }`.
- **Hit-Stop:** `40–60 ms` exclusively on `word-destroyed` when `wordLength >= 8`, and `80 ms` on `boss-phase` telegraph (`0 ms` on routine keystrokes or short words).
- **Photosensitivity Flash Limiter (`src/games/feedback/flash-limiter.ts`):**
  - Always active and non-removable. Blocks any full-screen or `>= 20%`-area luminance transition beyond **`2` approvals per rolling `1,000 ms` window**, and clamps red-dominant flash area to **`<= 10%` (`0.10`)** of the screen.
- **Reduced Motion Contract (`prefers-reduced-motion` / In-Game Toggle):**
  - `shake = 0`, `hitStop = 0`, `activeParticleCount = 0`, `parallax = off`, `pulse = 1.0`. Word clears display a static flash-free burst marker and static score readout.

---

## 7. Anti-"AI Look" Audit Checklist (§6.2)

Mirrored in `.github/PULL_REQUEST_TEMPLATE.md`; every arcade screen and PR must pass:

### Forbidden Visual & Copy Patterns
- [x] **Zero** purple-to-blue or pink-to-orange gradients
- [x] **Zero** glassmorphism or `backdrop-filter: blur(...)` panels
- [x] **Zero** gradient text fills
- [x] **Zero** indiscriminate glow on all UI elements (additive blending restricted to shots, explosions, thrusters, and expected-key cue)
- [x] **Zero** generic `rounded-2xl` cards with soft drop shadows in the game HUD
- [x] **Zero** emoji used as icons (geometric symbols `✓`, `×`, `▲`, `[ ]` and crisp vector strokes only)
- [x] **Zero** decorative icon confetti (sparkles, rockets, lightning) next to headings
- [x] **Zero** centered-everything layouts
- [x] **Zero** identical stock card grids for mode selection
- [x] **Zero** motivational filler copy ("Unleash your potential", "Level up your skills", "Elevate your typing")
- [x] **Zero** random floating background blobs
- [x] **Zero** raw default Tailwind palette colors on arcade surfaces
- [x] **Zero** conflicting shadow light directions
- [x] **At most two** active typefaces on any single screen

### Required Craft Standards
- [x] Strict `4 px` spacing grid and aligned baselines
- [x] Clear hierarchy (word layer dominates play; one primary focal metric on results)
- [x] Purposeful asymmetry in HUD and hub layouts
- [x] Mode-specific vector geometry authored for SparowTyping
- [x] Event-driven motion only, with deterministic `prefers-reduced-motion` parity
