# Content and asset attribution

The source code is under the [MIT license](../LICENSE). This page lists what has different terms. Last reviewed 23 December 2026.

## Not covered by the MIT license

- **The SparowType name, wordmark and logo** (`public/sparowtype.svg`, `public/icon-*.png`, `public/favicon.ico`, `public/og-sparowtype.png`). You may show them to refer to this project. Use another name and logo for your own version.
- **Fonts**, which are under the SIL Open Font License 1.1.
- **Practice text**, which is CC0, so anyone can use it for anything.
- **GSAP**, used by the opening animation. It is free to use under its own [standard license](https://gsap.com/standard-license), which is not an open-source license. It limits use in some no-code animation builders. `@sparowtype/core` does not contain it.
- **`audit/` and `docs/archive/`**, which quote tools and pages by others as evidence. Their owners keep their rights.
- **`audit/workman-windows-source.klc`**, a copy of the Workman layout file from the [Workman project](https://github.com/workman-layout/Workman), under that project's terms. The app does not use this file.

All other runtime dependencies use the MIT, ISC, BSD, 0BSD or Apache 2.0 license, according to `package-lock.json`.

## Inventory

No source code or assets from competing products are included.

| Asset / source | Author / provenance | License / notice |
|---|---|---|
| src/lib/content-packs.ts — all shipped curated vocabularies | Original SparowType editorial compilation | CC0-1.0; introduction order is editorial, not a frequency ranking. |
| src/lib/quotes.ts — original practice passages | SparowType | CC0-1.0; not attributed to public figures/books. |
| src/lib/content-library.ts — original code snippets | SparowType | CC0-1.0; snippet metadata carries language and source kind. |
| Classic curated200 preset | Subset of the original English vocabulary | CC0-1.0; separate content revision. |
| Structured course, adaptive drill templates, placement passages | Original SparowType content | CC0-1.0; exercise metadata retains the source contract. |
| Signal Run SVG and arcade canvas/SVG artwork | Original code-generated SparowType geometry | No external image asset. MIT, with the source code. |
| UI/switch/game sound synthesis | Original WebAudio oscillators/envelopes | No recording or third-party sample. MIT, with the source code. |
| `examples/practice-packs/` | Original SparowType passages | CC0-1.0. |
| Chakra Petch font | Cadson Demak | Preserve [bundled notice](../public/fonts/chakra-petch-LICENSE.txt). |
| Inter font | Rasmus Andersson and contributors | Preserve [bundled notice](../public/fonts/inter-LICENSE.txt). |
| JetBrains Mono font | JetBrains and contributors | Preserve [bundled notice](../public/fonts/jetbrains-mono-LICENSE.txt). |
| Sora font | Sora contributors | Preserve [bundled notice](../public/fonts/sora-LICENSE.txt). |
| PHP Unicode grapheme tables | Unicode data; existing repository-generated tables | Preserve [Unicode license](../backend/UNICODE-LICENSE.txt). |
| User-imported custom passage/font/theme | User-supplied; local only by default | Not relicensed by SparowType; never included in the distributed corpus. |

CC0-1.0 dedication: https://creativecommons.org/publicdomain/zero/1.0/. External research candidates are not shipped assets; see docs/research/2026-10-21.md. npm dependencies retain their own package license notices and are not relicensed here.
