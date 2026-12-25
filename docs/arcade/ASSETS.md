# Arcade Assets & License Inventory

All assets used by the SparowTyping Typing Arcade (`src/games/`) and Signal Run (`src/components/games/`, `src/lib/typing-game.ts`) are original or permissively licensed. Zero code, sprites, fonts, audio files, or word lists are copied from ZType (`zty.pe` / `phoboslab.org`) or any other game.

| Asset / Component | Path | Author / Provenance | License |
| --- | --- | --- | --- |
| Arcade editorial word pool (`ORIGINAL_WORDS`) | `src/games/modes/catalog.ts` | Original SparowTyping editorial selection | CC0-1.0 (repository source license applies to code) |
| Arcade frequency-tiered vocabulary (`WORD_TIER_PACKS`) | `src/games/director/word-tiers.ts` | Original SparowTyping 4-tier editorial compilation (NFC-normalized, profanity-filtered) | CC0-1.0 |
| Signal Run stage word pools (`SIGNAL_RUN_STAGES`) | `src/lib/typing-game.ts` | Original SparowTyping editorial selection | CC0-1.0 |
| Practice language packs & layouts (`CONTENT_PACKS`, `LAYOUTS`) | `src/lib/content-packs.ts` | Original SparowTyping editorial compilation (Workman layout reference per OJ Bucao public layout spec) | CC0-1.0 |
| Arcade 2D Canvas visuals & SVG previews | `src/games/ui/ArcadeScene.tsx`, `src/games/ui/GamePreview.tsx` | Original procedural Canvas2D / SVG vector geometry authored for SparowTyping | Repository source license (no external image assets) |
| Signal Run SVG landscape | `src/components/games/SignalScene.tsx` | Original procedural SVG geometry authored for SparowTyping | Repository source license |
| Arcade & keyboard procedural sound synthesis | `src/games/engine/audio.ts`, `src/lib/keyboard-audio.ts` | Original Web Audio API oscillators and gain envelopes (zero recorded audio samples) | Repository source license |
| JetBrains Mono Variable font | `node_modules/@fontsource-variable/jetbrains-mono` / `public/fonts/jetbrains-mono-LICENSE.txt` | JetBrains s.r.o. and contributors | SIL Open Font License 1.1 (`OFL-1.1`) |
| Inter Variable font | `node_modules/@fontsource-variable/inter` / `public/fonts/inter-LICENSE.txt` | Rasmus Andersson and contributors | SIL Open Font License 1.1 (`OFL-1.1`) |
| Sora Variable font | `node_modules/@fontsource-variable/sora` / `public/fonts/sora-LICENSE.txt` | Sora contributors (Barnbrook Fonts / Google Fonts) | SIL Open Font License 1.1 (`OFL-1.1`) |
| Unicode grapheme break tables (PHP) | `backend/src/UnicodeGraphemes.php`, `backend/UNICODE-LICENSE.txt` | Unicode Consortium data tables | Unicode License v3 |

*Zero new runtime npm dependencies were added in Phase 1.*
