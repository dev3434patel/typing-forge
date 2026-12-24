# Hindi layout notes: sources, disagreements and decisions

Every Hindi layout is a versioned JSON file in this folder (`schema: 1`). The engine data lives in
`src/domain/indic/layouts/`; `npm run test:run` fails if a JSON file and the engine differ. Golden cases
for each layout are in `tests/golden/<layout>.json` (regenerate with
`GOLDEN_WRITE=1 npx vitest run src/domain/indic/__tests__/golden-generate.test.ts`).

Checked on 22 December 2026.

## Sources

| Layout | Primary source | Cross-check | Licence of data used |
|---|---|---|---|
| Remington GAIL | Keyman "Remington GAIL (SIL)" 1.1.2 key map (keymanapp/keyboards) | Microsoft Hindi Indic Input 3 user guide (typing order: ि before, reph after); help.keyman.com/keyboard/remington_gail | MIT (SIL Global) |
| Remington CBI | Same keys as GAIL | typingwale.com Remington CBI guide: "keys same as GAIL, ि typed after the consonant" | MIT key data; difference is a documented rule |
| InScript (Mangal) | Keyman basic_kbdinhin (imported from the Windows InScript DLL) | BIS IS 16350 InScript layout as published on Wikipedia "InScript keyboard" | MIT (SIL International) |
| Kruti Dev 010 | Printed Kruti Dev 010 key and Alt-code chart (`src/domain/indic/layouts/kruti-chart.ts`) | @kovapdf/krutidev-unicode 1.0.1 and legacy-fonts-to-unicode 1.0.0 conversion tables (both MIT) | Facts of the font's encoding; MIT tables, see LICENSES/ |
| DevLys 010 | Same as Kruti Dev 010 | none found | as above |

## Disagreements and decisions

1. **Kruti Dev is not Remington GAIL key for key.** The earlier Indic branch reused the GAIL map for Kruti Dev.
   The Kruti Dev chart and both reference converters agree that the number row and several symbols differ:
   `=` त्र (GAIL: ृ), `` ` `` ृ (GAIL: nukta), `~` halant (GAIL: द्य), `+` nukta (GAIL: halant), `)` द्ध (GAIL: ऋ),
   `_` ऋ, `|` द्य, `A` । (GAIL: ा), `%` visarga (GAIL: -), `-` full stop, `&` hyphen, `]` comma, `\` ?, `(` ;,
   `@` /, `#` रु. **Decision:** Kruti Dev and DevLys now have their own legacy engine: each key types the font's
   ASCII character and the text is converted to Unicode, exactly like a Kruti Dev text box.
2. **`$` in Kruti Dev.** One chart shows `+` on Shift+4; neither reference converter maps `$`. **Decision:** `$`
   types a literal `$` (no golden case) until a human checks the font.
3. **Remington CBI short i.** The only text source found says CBI keeps GAIL's keys and types ि after the
   consonant. Nothing found says whether the reph also moves to Unicode order. **Decision:** CBI types ि in Unicode
   order and keeps the typed-after reph. Marked beta. **Needs a human check against Microsoft Indic Input 3.**
4. **DevLys 010.** No text source lists DevLys glyph slots. Typing institutes describe DevLys 010 as the same
   Remington typewriter keyboard as Kruti Dev 010. **Decision:** DevLys uses the Kruti Dev keys and Alt codes.
   Marked beta. **Needs a human check of the DevLys Alt-code slots.**
5. **Keyman's GAIL types ि and reph in Unicode order;** Microsoft's GAIL types them in typewriter order.
   **Decision:** keep Keyman's key map, apply Microsoft's typing order (engine `TypewriterRules`).
6. **Alt codes on Unicode layouts.** Windows rich-text boxes insert a code point for Alt + its decimal value
   (Alt+2406 = ०). **Decision:** InScript and Remington accept Alt + a Devanagari code point; the keystroke
   planner uses it only for characters with no key (Devanagari digits on InScript).
7. **ॐ, ऌ, ॠ, ॲ, ॉ.** Rare in exam passages; the passage bank avoids them. ॐ and ऽ are reachable by Alt code
   on every layout.

## Backspace, per layout

| Layout | One Backspace removes | Why |
|---|---|---|
| Remington GAIL, Remington CBI, InScript | the last Unicode code point (a pending ि waits and is removed first) | Windows Indic Input 3 deletes code points |
| Kruti Dev 010, DevLys 010 | the last legacy character, i.e. one glyph / one key press | a Kruti Dev text box stores the font's characters |

So in Kruti Dev, `fd` (कि) + Backspace leaves `f` (a stray ि), while in Remington GAIL, कि + Backspace leaves क.
