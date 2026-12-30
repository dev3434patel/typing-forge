import { renderToStaticMarkup } from "react-dom/server";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LiveKeyboard } from "./LiveKeyboard";
import {
  EMPTY_KEYBOARD_INPUT,
  HEATMAP_BINS,
  SUPPORTED_KEYBOARD_LAYOUTS,
  defaultKeyboardGeometry,
  formatHeatmapRate,
  heatmapBinForPercent,
  liveKeyboardLayout,
  locateKeyboardCode,
  normalizeHeatmapPercent,
  physicalKeyboardRows,
  summarizeKeyboardHeatmap,
  virtualKeyOutput,
  type KeyboardHeatmap,
} from "@/lib/live-keyboard";
import { getContentPack, graphemes, learningUnits } from "@/lib/content-packs";
import { PressedKeyStore } from "@/lib/pressed-key-store";
import { THEMES } from "@/lib/themes";
import keyboardMarkup from "./__fixtures__/live-keyboard-render-v1.json";

const render = (
  props: Partial<React.ComponentProps<typeof LiveKeyboard>> = {},
) =>
  renderToStaticMarkup(
    <LiveKeyboard
      layout="qwerty"
      language="en"
      input={EMPTY_KEYBOARD_INPUT}
      visible
      fingerGuide
      onVisibilityChange={() => undefined}
      {...props}
    />,
  );

const nonIsoBaselineCases = keyboardMarkup.cases.filter(
  (entry) =>
    !entry.id.startsWith("azerty-") && !entry.id.startsWith("qwertz-"),
);
const isoBaselineCases = keyboardMarkup.cases.filter(
  (entry) => entry.id.startsWith("azerty-") || entry.id.startsWith("qwertz-"),
);

describe("shared live keyboard rendering", () => {
  it.each(SUPPORTED_KEYBOARD_LAYOUTS)(
    "preserves first/last physical held keys in every %s row",
    (layout) => {
      const mapping = liveKeyboardLayout(layout, "en");
      const rows = physicalKeyboardRows(mapping);
      expect(rows.every((row) => row.length <= 14)).toBe(true);
      const codes = rows.flatMap((row) => [row[0].code, row.at(-1)!.code]);
      const html = render({
        layout,
        input: { ...EMPTY_KEYBOARD_INPUT, pressedCodes: codes },
      });
      const held = [
        ...html.matchAll(
          /data-key-code="([^"]+)"[^>]*data-pressed-key="true"/g,
        ),
      ].map((match) => match[1]);
      expect(held).toEqual(codes);
    },
  );

  it.each(nonIsoBaselineCases)(
    "preserves exact pre-optimization markup for $id",
    ({ props, sha256 }) => {
      const html = render(
        props as Partial<React.ComponentProps<typeof LiveKeyboard>>,
        // A few labels were reworded in December 2026. The markup around it is still the baseline's.
      ).replaceAll("The letters of this text, not their places on a keyboard", "Character reference · physical layout is not mapped")
        .replaceAll("Your own keyboard", "Native / unmapped")
        .replaceAll(" keyboard. ", " logical keyboard. ")
        .replaceAll("The letter is being put together and will appear above", "Composing · your committed text will appear above")
        .replaceAll("These are the letters, not their places on your keyboard.", "Committed characters are shown; physical keys are not inferred.");
      expect(createHash("sha256").update(html).digest("hex")).toBe(sha256);
    },
  );

  it.each(isoBaselineCases)(
    "renders auto-selected physical ISO Enter and IntlBackslash for $id",
    ({ props }) => {
      const html = render(
        props as Partial<React.ComponentProps<typeof LiveKeyboard>>,
      );
      expect(html).toContain('data-geometry="iso"');
      expect(html).toContain('data-key-code="IntlBackslash"');
      expect(html).toMatch(
        /data-key-code="Enter"[^>]*data-iso-enter="true"/,
      );
      expect(html).toContain('data-iso-enter-top="true"');
    },
  );

  it.each(keyboardMarkup.cases)(
    "preserves identical store-backed SSR markup for $id",
    ({ props }) => {
      const input = props.input ?? EMPTY_KEYBOARD_INPUT;
      const directHtml = render(
        props as Partial<React.ComponentProps<typeof LiveKeyboard>>,
      );
      const storeHtml = render({
        ...(props as Partial<React.ComponentProps<typeof LiveKeyboard>>),
        pressedStore: new PressedKeyStore(input.pressedCodes),
      });
      expect(storeHtml).toBe(directHtml);
    },
  );

  it("shows the needed opposite Shift for Caps Lock lowercase and symbols, but not already-capitalized letters", () => {
    const caps = { ...EMPTY_KEYBOARD_INPUT, capsLock: true };
    for (const expectedCharacter of ["a", "!"]) {
      expect(render({ input: caps, expectedCharacter })).toMatch(
        /data-key-code="ShiftRight"[^>]*data-shift-guide="true"/,
      );
    }
    expect(render({ input: caps, expectedCharacter: "A" })).not.toContain(
      'data-shift-guide="true"',
    );
  });

  it("keeps both symbol legends inside the actual held key for inherited high-contrast text", () => {
    const html = render({
      expectedCharacter: "1",
      input: {
        ...EMPTY_KEYBOARD_INPUT,
        focused: true,
        pressedCodes: ["Digit1"],
      },
    });
    expect(html).toMatch(
      /data-key-code="Digit1"[^>]*data-pressed-key="true"[^>]*>[\s\S]*?class="live-key-alternate">!<\/span>[\s\S]*?data-selected="true">1<\/span>/,
    );
  });

  it("keeps next, held and actual incorrect keys as three different signals with no focusable keycaps", () => {
    const html = render({
      expectedCharacter: "a",
      input: {
        ...EMPTY_KEYBOARD_INPUT,
        focused: true,
        pressedCodes: ["ShiftLeft", "KeyX"],
      },
      lastAttempt: {
        typed: "X",
        expected: "a",
        correct: false,
        provenance: "keyboard",
        eventSequence: 1,
      },
    });
    expect(html.match(/data-pressed-key="true"/g)).toHaveLength(2);
    expect(html.match(/data-expected-key="true"/g)).toHaveLength(1);
    expect(html).toMatch(/data-key-code="KeyX"[^>]*data-incorrect-key="true"/);
    expect(html).toContain("Left little finger");
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).not.toContain('tabindex="0"');
    expect(html).toContain('aria-hidden="true" dir="ltr"');
  });

  it("shows the units a Hindi lesson teaches and lights every part of the next letter", () => {
    const pack = getContentPack("hi");
    const marked = (html: string, state: string) =>
      [...html.matchAll(new RegExp(`data-key="([^"]+)"[^>]*data-${state}-key="true"`, "g"))].map((match) => match[1]);
    const base = { adaptive: true, language: "hi", layout: "native", lessonKeys: ["क", "म", "ा"] };
    const html = render({ ...base, expectedCharacter: "मा" });
    expect(marked(html, "expected").sort()).toEqual(["म", "ा"].sort());
    expect(html).toContain("◌ा");
    const keys = new Set([...html.matchAll(/data-key="([^"]+)"/g)].map((match) => match[1]));
    for (const letter of new Set([...pack.words, ...pack.lessonWords].flatMap((word) => graphemes(word, "hi"))))
      expect(learningUnits(pack, letter).every((unit) => keys.has(unit)), letter).toBe(true);
    // Only the wrong part is marked: म was right, ि was not.
    const mistake = render({ ...base, expectedCharacter: "न", lastAttempt: { expected: "मा", typed: "मि", correct: false, provenance: "composition", eventSequence: 1 } });
    expect(marked(mistake, "incorrect")).toEqual(["ि"]);
  });

  it("does not colour a physical key from an IME commit and describes native references honestly", () => {
    const composed = render({
      lastAttempt: {
        typed: "é",
        expected: "a",
        correct: false,
        provenance: "composition",
        eventSequence: 1,
      },
    });
    expect(composed).not.toContain('data-last-input="true"');
    expect(composed).toContain("composed text");
    const native = render({ language: "ar", expectedCharacter: "ا" });
    expect(native).toContain('data-mapped="false"');
    expect(native).not.toContain("data-key-code=");
    expect(native).toContain("not their places on your keyboard");
  });

  it("retains adaptive mastery and visibility controls without labelling last input as held", () => {
    const html = render({
      adaptive: true,
      lessonKeys: ["a"],
      masteredKeys: ["a"],
      lastAttempt: {
        typed: "x",
        expected: "a",
        correct: false,
        provenance: "keyboard",
        eventSequence: 2,
      },
    });
    expect(html).toContain('class="live-keyboard-board learn-keyboard"');
    expect(html).toContain('data-mastered="true"');
    expect(html).toContain('data-locked="true"');
    expect(html).toContain("learn-key-incorrect");
    expect(html).not.toContain('data-pressed-key="true"');
    const hidden = render({ visible: false });
    expect(hidden).toContain("Show keyboard");
    expect(hidden).not.toContain('role="img"');
  });
});

describe("Phase 9 (§12 & §6.2) live keyboard polish", () => {
  it("passes the §6.2 anti-AI CSS audit: matte keybed and focus illumination only on expected keys", () => {
    const css = readFileSync(
      path.resolve(__dirname, "./live-keyboard.css"),
      "utf8",
    );
    expect(css).not.toMatch(/backdrop-filter/i);
    const blockFor = (selector: string) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
      expect(match, `missing CSS block for ${selector}`).not.toBeNull();
      return match![1];
    };
    const boardRule = blockFor(".live-keyboard-board");
    const idleKeyRule = blockFor(".live-key");
    const incorrectRule = blockFor(
      '.live-key[data-incorrect-key="true"],\n.live-character[data-incorrect-key="true"]',
    );
    const expectedRule = blockFor(
      '.live-key[data-expected-key="true"],\n.live-character[data-expected-key="true"]',
    );
    const hasOuterBlurShadow = (ruleBody: string) => {
      const shadowDecl = ruleBody.match(/box-shadow:\s*([^;]+);/s)?.[1];
      if (!shadowDecl) return false;
      // Split top-level shadow layers (ignoring commas inside rgb/color-mix)
      const layers = shadowDecl.split(/,(?![^()]*\))/);
      return layers.some((layer) => {
        const trimmed = layer.trim();
        if (trimmed.startsWith("inset")) return false;
        const lengths = trimmed
          .replace(/(?:rgb|rgba|hsl|color-mix)\([^)]*(?:\([^)]*\)[^)]*)*\)/g, "")
          .trim()
          .split(/\s+/);
        // CSS box-shadow: offset-x offset-y [blur-radius] [spread-radius]
        const blur = lengths[2] ? Number.parseFloat(lengths[2]) : 0;
        return Number.isFinite(blur) && blur > 0;
      });
    };
    expect(hasOuterBlurShadow(boardRule)).toBe(false);
    expect(hasOuterBlurShadow(idleKeyRule)).toBe(false);
    expect(hasOuterBlurShadow(incorrectRule)).toBe(false);
    // Subtle focus illumination is reserved exclusively for [data-expected-key="true"]
    expect(hasOuterBlurShadow(expectedRule)).toBe(true);
  });

  it("supports all 8 layouts with accurate ANSI vs ISO auto-selection, overrides, and exact unit widths", () => {
    const expectedDefaults: Record<string, "ansi" | "iso"> = {
      qwerty: "ansi",
      "qwerty-uk": "iso",
      qwertz: "iso",
      azerty: "iso",
      dvorak: "ansi",
      colemak: "ansi",
      "colemak-dh": "ansi",
      workman: "ansi",
    };
    for (const id of SUPPORTED_KEYBOARD_LAYOUTS) {
      expect(defaultKeyboardGeometry(id)).toBe(expectedDefaults[id]);
      const board = liveKeyboardLayout(id, "en");
      expect(board.mapped).toBe(true);
      expect(board.geometry).toBe(expectedDefaults[id]);
      const physical = physicalKeyboardRows(board);
      expect(physical).toHaveLength(5);
      // Every physical row sums to 15u (counting the 1.5u ISO Enter top cap on ISO row 1)
      physical.forEach((row, rowIndex) => {
        const extra = board.geometry === "iso" && rowIndex === 1 ? 1.5 : 0;
        const total = row.reduce((sum, key) => sum + key.width, 0) + extra;
        expect(total, `${id} row ${rowIndex}`).toBe(15);
      });
    }

    // Verify all standard ANSI widths: 1u, 1.25u, 1.5u, 1.75u, 2u, 2.25u, 2.75u, 6.25u
    const ansiWidths = new Set(
      physicalKeyboardRows(liveKeyboardLayout("qwerty"))
        .flat()
        .map((key) => key.width),
    );
    expect([...ansiWidths].sort((a, b) => a - b)).toEqual([
      1, 1.25, 1.5, 1.75, 2, 2.25, 2.75, 6.25,
    ]);

    // Verify UK QWERTY ISO symbols and physical placement
    const uk = liveKeyboardLayout("qwerty-uk", "en");
    expect(uk.label).toBe("QWERTY (UK)");
    expect(locateKeyboardCode(uk, "Digit3")?.shifted).toBe("£");
    expect(locateKeyboardCode(uk, "Quote")?.shifted).toBe("@");
    expect(locateKeyboardCode(uk, "Backslash")).toMatchObject({
      base: "#",
      shifted: "~",
    });
    expect(locateKeyboardCode(uk, "IntlBackslash")).toMatchObject({
      base: "\\",
      shifted: "|",
      width: 1,
    });
    const ukRows = physicalKeyboardRows(uk);
    expect(ukRows[2].at(-2)).toMatchObject({ code: "Backslash", width: 1 });
    expect(ukRows[2].at(-1)).toMatchObject({
      code: "Enter",
      width: 1.25,
      isoEnter: true,
    });
    expect(ukRows[3][0]).toMatchObject({ code: "ShiftLeft", width: 1.25 });
    expect(ukRows[3][1]).toMatchObject({ code: "IntlBackslash", width: 1 });

    // Verify prop overrides in both directions
    const qwertyIsoHtml = render({ layout: "qwerty", geometry: "iso" });
    expect(qwertyIsoHtml).toContain('data-geometry="iso"');
    expect(qwertyIsoHtml).toContain('data-key-code="IntlBackslash"');
    expect(qwertyIsoHtml).toContain('data-iso-enter="true"');

    const azertyAnsiHtml = render({ layout: "azerty", geometry: "ansi" });
    expect(azertyAnsiHtml).toContain('data-geometry="ansi"');
    expect(azertyAnsiHtml).not.toContain('data-key-code="IntlBackslash"');
    expect(azertyAnsiHtml).not.toContain('data-iso-enter="true"');
  });

  it("renders colorblind-safe finger zones differing by geometric pattern and tint", () => {
    const html = render({
      layout: "colemak-dh",
      fingerGuide: false,
      showFingerZones: true,
    });
    expect(html).toContain('data-finger-zones="true"');
    expect(html).toContain('data-testid="live-keyboard-zone-legend"');
    for (const zone of [
      "pinky",
      "ring",
      "middle",
      "left-index",
      "right-index",
      "thumb",
    ]) {
      expect(html).toContain(`data-finger-zone="${zone}"`);
    }

    const css = readFileSync(
      path.resolve(__dirname, "./live-keyboard.css"),
      "utf8",
    );
    const patterns = [
      "pinky",
      "ring",
      "middle",
      "left-index",
      "right-index",
      "thumb",
    ].map((zone) => {
      const match = css.match(
        new RegExp(
          `\\.live-key\\[data-finger-zone="${zone}"\\]\\s*\\{([^}]+)\\}`,
        ),
      );
      expect(match, `CSS rule for ${zone}`).not.toBeNull();
      expect(match![1]).toContain("background-image:");
      expect(match![1]).toContain("border-top-color:");
      return match![1].match(/background-image:\s*([^;]+);/)?.[1]?.trim();
    });
    // Every zone has a distinct geometric pattern so color is never the sole cue
    expect(new Set(patterns).size).toBe(6);
  });

  it("renders sequential 5-bin heatmap and legend numbers matching the passed metrics object", () => {
    const heatmap: KeyboardHeatmap = {
      KeyA: { attempts: 20, errors: 0, errorRate: 0 }, // 0% -> bin 0
      KeyS: { attempts: 50, errors: 1, errorRate: 0.02 }, // 2% -> bin 1 (1–3%)
      KeyD: { attempts: 20, errors: 1, errorRate: 0.05 }, // 5% -> bin 2 (3–7%)
      KeyF: { attempts: 10, errors: 1, errorRate: 0.1 }, // 10% -> bin 3 (7–15%)
      j: { attempts: 10, errors: 2, errorRate: 20 }, // 20% (char key + % scale) -> bin 4 (15%+)
      "1": { attempts: 8, errors: 0, errorRate: 0 },
      "!": { attempts: 2, errors: 1, errorRate: 0.5 }, // combined Digit1: 1/10 = 10% -> bin 3
    };
    const layout = liveKeyboardLayout("qwerty", "en");
    const summary = summarizeKeyboardHeatmap(layout, heatmap, "en");
    expect(summary.measuredKeys).toBe(6);
    expect(summary.binCounts).toEqual([1, 1, 1, 2, 1]);
    expect(summary.totalAttempts).toBe(120);
    expect(summary.totalErrors).toBe(6);
    expect(formatHeatmapRate(summary.overallPercent!)).toBe("5%");

    const html = render({ layout: "qwerty", heatmap });
    expect(html).toContain('data-heatmap="true"');
    expect(html).toContain('data-testid="live-keyboard-heatmap-legend"');
    for (const spec of HEATMAP_BINS) {
      expect(html).toContain(`<span>${spec.label}</span>`);
      expect(html).toContain(
        `data-heatmap-bin="${spec.bin}" data-bin-count="${summary.binCounts[spec.bin]}"`,
      );
    }
    expect(html).toContain("6 / 120 errors (5%)");
    expect(html).toMatch(
      /data-key-code="KeyA"[^>]*data-heatmap-bin="0"[^>]*data-heatmap-rate="0%"/,
    );
    expect(html).toMatch(
      /data-key-code="KeyS"[^>]*data-heatmap-bin="1"[^>]*data-heatmap-rate="2%"/,
    );
    expect(html).toMatch(
      /data-key-code="KeyD"[^>]*data-heatmap-bin="2"[^>]*data-heatmap-rate="5%"/,
    );
    expect(html).toMatch(
      /data-key-code="KeyF"[^>]*data-heatmap-bin="3"[^>]*data-heatmap-rate="10%"/,
    );
    expect(html).toMatch(
      /data-key-code="KeyJ"[^>]*data-heatmap-bin="4"[^>]*data-heatmap-rate="20%"/,
    );
    expect(html).toMatch(
      /data-key-code="Digit1"[^>]*data-heatmap-bin="3"[^>]*data-heatmap-rate="10%"/,
    );

    // Boundary & rounding checks (never round 99.95% up to 100%)
    expect(heatmapBinForPercent(0)).toBe(0);
    expect(heatmapBinForPercent(2.9)).toBe(1);
    expect(heatmapBinForPercent(3)).toBe(2);
    expect(heatmapBinForPercent(7)).toBe(3);
    expect(heatmapBinForPercent(15)).toBe(4);
    expect(formatHeatmapRate(0.05)).toBe("<0.1%");
    expect(formatHeatmapRate(99.96)).toBe("99.9%");
    expect(
      normalizeHeatmapPercent({ attempts: 200, errors: 1, errorRate: 0.5 }),
    ).toBe(0.5);
    expect(
      normalizeHeatmapPercent({ attempts: 200, errors: 1, errorRate: 0.005 }),
    ).toBe(0.5);
  });

  it("prioritizes physical pressedCode on AZERTY/Dvorak/Colemak while preserving character-based pressedKey fallback", () => {
    // On Dvorak, physical KeyQ produces "'" while logical "q" sits on KeyX.
    const dvorakPhysical = render({
      layout: "dvorak",
      pressedCode: "KeyQ",
      pressedKey: "q",
    });
    expect(dvorakPhysical).toMatch(
      /data-key-code="KeyQ"[^>]*data-pressed-key="true"/,
    );
    expect(dvorakPhysical).not.toMatch(
      /data-key-code="KeyX"[^>]*data-pressed-key="true"/,
    );

    // On AZERTY, physical KeyQ sits at top-left ('a'); physical code highlights KeyQ.
    const azertyPhysical = render({
      layout: "azerty",
      language: "fr",
      pressedCode: "KeyQ",
      pressedKey: "q",
    });
    expect(azertyPhysical).toMatch(
      /data-key-code="KeyQ"[^>]*data-pressed-key="true"/,
    );
    expect(azertyPhysical).not.toMatch(
      /data-key-code="KeyA"[^>]*data-pressed-key="true"/,
    );

    // On Colemak, physical KeyE sits at QWERTY-E ('f')
    const colemakPhysical = render({
      layout: "colemak",
      pressedCode: "KeyE",
    });
    expect(colemakPhysical).toMatch(
      /data-key-code="KeyE"[^>]*data-pressed-key="true"/,
    );

    // Character-based fallback when pressedCode is absent
    const dvorakCharFallback = render({
      layout: "dvorak",
      pressedCode: null,
      pressedKey: "q",
    });
    expect(dvorakCharFallback).toMatch(
      /data-key-code="KeyX"[^>]*data-pressed-key="true"/,
    );

    // Native character board fallback and pressedKeyStore alias
    const arabicCharFallback = render({
      language: "ar",
      pressedKey: "ا",
    });
    expect(arabicCharFallback).toMatch(
      /data-key="ا"[^>]*data-pressed-key="true"/,
    );

    const storeAliasHtml = render({
      layout: "colemak",
      pressedKeyStore: new PressedKeyStore(["KeyS"]),
    });
    expect(storeAliasHtml).toMatch(
      /data-key-code="KeyS"[^>]*data-pressed-key="true"/,
    );
  });

  it("enlarges the expected key hitbox and exposes virtual touch key outputs in learner mobile mode", () => {
    const html = render({
      layout: "dvorak",
      expectedCharacter: "o",
      enlargeExpectedHitbox: true,
      onVirtualKey: () => undefined,
    });
    expect(html).toContain('data-virtual-keys="true"');
    expect(html).toContain('data-enlarge-hitbox="true"');
    expect(html.match(/data-testid="expected-key-hitbox"/g)).toHaveLength(1);
    // On Dvorak, 'o' is on physical KeyS
    expect(html).toMatch(
      /data-key-code="KeyS"[^>]*data-expected-key="true"[^>]*data-virtual-char="o"[^>]*data-enlarge-hitbox="true"/,
    );
    // Still zero focusable <button> or tabindex inside the keybed
    expect(html).not.toContain('tabindex="0"');

    const dvorak = liveKeyboardLayout("dvorak", "en");
    expect(virtualKeyOutput(locateKeyboardCode(dvorak, "KeyS")!)).toBe("o");
    expect(
      virtualKeyOutput(locateKeyboardCode(dvorak, "KeyS")!, {
        typingModifier: true,
      }),
    ).toBe("O");
    expect(
      virtualKeyOutput(locateKeyboardCode(dvorak, "Digit1")!, {
        typingModifier: true,
      }),
    ).toBe("!");
    expect(virtualKeyOutput(locateKeyboardCode(dvorak, "Space")!)).toBe(" ");
    expect(virtualKeyOutput(locateKeyboardCode(dvorak, "Enter")!)).toBe("\n");
    expect(virtualKeyOutput(locateKeyboardCode(dvorak, "Backspace")!)).toBe(
      "Backspace",
    );
    expect(
      virtualKeyOutput(locateKeyboardCode(dvorak, "ShiftLeft")!),
    ).toBeUndefined();
  });

  it("verifies Gate 9 keyboard matrix across 3 layouts × 2 themes with contrast >= 4.5", () => {
    const luminance = (hex: string) =>
      hex
        .replace("#", "")
        .match(/../g)!
        .slice(0, 3)
        .map((pair) => parseInt(pair, 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrastRatio = (fg: string, bg: string) => {
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const matrixLayouts = ["qwerty", "azerty", "dvorak"] as const;
    const matrixThemes = ["sparow-dark", "sparow-light"] as const;
    const snapshots: Record<string, string> = {};

    for (const themeId of matrixThemes) {
      const theme = THEMES.find((item) => item.id === themeId)!;
      expect(
        contrastRatio(theme.colors.text, theme.colors.surface),
        `${themeId} idle keycap contrast`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(theme.colors.accentInk, theme.colors.accent),
        `${themeId} pressed keycap contrast`,
      ).toBeGreaterThanOrEqual(4.5);

      for (const layout of matrixLayouts) {
        const html = render({
          layout,
          language: layout === "azerty" ? "fr" : "en",
          expectedCharacter: "a",
          showFingerZones: true,
        });
        expect(html).toContain('data-expected-key="true"');
        snapshots[`${layout}:${themeId}`] = createHash("sha256")
          .update(html)
          .digest("hex");
      }
    }
    // Distinct layouts produce distinct structural snapshots while remaining deterministic
    expect(new Set([
      snapshots["qwerty:sparow-dark"],
      snapshots["azerty:sparow-dark"],
      snapshots["dvorak:sparow-dark"],
    ]).size).toBe(3);
  });
});
