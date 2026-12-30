import { expect, test, type Locator } from "@playwright/test";
import { customPractice, exportedResult, focusTyping, settlePageVisuals } from "./helpers";
import { THEMES } from "../src/lib/themes";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("sparowtype.opening-animation.enabled", "false"),
  );
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  test(`pressed keycaps keep their content geometry at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const input = await customPractice(page, "fff calm");
    const key = page.getByTestId("live-keyboard-board").locator('[data-key-code="KeyF"]');
    const geometry = () => key.evaluate(element => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      const label = element.querySelector(".live-key-label")!.getBoundingClientRect();
      return {
        width: box.width,
        height: box.height,
        labelX: label.left - box.left,
        labelY: label.top - box.top,
        borderBottom: style.borderBottomWidth,
        borderTop: style.borderTopWidth,
        padding: style.padding,
      };
    });
    for (const [index, style] of ["classic", "flat", "outline"].entries()) {
      await page.evaluate(value => { document.documentElement.dataset.keycaps = value; }, style);
      await settlePageVisuals(page);
      const before = await geometry();
      expect(before.borderBottom).toBe("1px");
      await input.focus();
      await page.keyboard.down("f");
      await expect(input).toHaveValue("f".repeat(index + 1));
      await expect(key).toHaveAttribute("data-pressed-key", "true");
      await expect(key).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 2)");
      const pressed = await geometry();
      for (const field of ["width", "height", "labelX", "labelY"] as const) {
        // DOMRect subtraction includes WebKit's floating-point transform rounding.
        expect(pressed[field]).toBeCloseTo(before[field], 2);
      }
      expect([pressed.borderBottom, pressed.borderTop, pressed.padding]).toEqual([
        before.borderBottom, before.borderTop, before.padding,
      ]);
      await page.keyboard.up("f");
      await expect(key).not.toHaveAttribute("data-pressed-key");
      await expect(key).toHaveCSS("transform", "none");
      const released = await geometry();
      for (const field of ["width", "height", "labelX", "labelY"] as const) {
        expect(released[field]).toBeCloseTo(before[field], 2);
      }
      expect([released.borderBottom, released.borderTop, released.padding]).toEqual([
        before.borderBottom, before.borderTop, before.padding,
      ]);
    }
  });
}

test("live keyboard separates held chords, next character and the actual wrong uppercase input", async ({
  page,
}) => {
  const input = await customPractice(page, "cat dog");
  const board = page.getByTestId("live-keyboard-board");
  await expect(board).toBeVisible();
  await expect(board.locator('[data-key-code="KeyC"]')).toHaveAttribute(
    "data-expected-key",
    "true",
  );
  await page.keyboard.down("Shift");
  await expect(board.locator('[data-key-code="ShiftLeft"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  await page.keyboard.down("X");
  await expect(input).toHaveValue("X");
  await expect(board.locator('[data-key-code="KeyX"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  await expect(board.locator('[data-key-code="KeyX"]')).toHaveAttribute(
    "data-incorrect-key",
    "true",
  );
  await expect(board.locator('[data-key-code="KeyA"]')).toHaveAttribute(
    "data-expected-key",
    "true",
  );
  await expect(page.getByTestId("keyboard-last-input")).toHaveText(
    "Typed X · expected c",
  );
  await page.keyboard.up("X");
  await expect(board.locator('[data-key-code="KeyX"]')).not.toHaveAttribute(
    "data-pressed-key",
  );
  await expect(board.locator('[data-key-code="ShiftLeft"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  await page.keyboard.up("Shift");
  await expect(board.locator("[data-pressed-key]")).toHaveCount(0);
  // A mistake stays visible as input feedback, independently of key release.
  await expect(board.locator('[data-key-code="KeyX"]')).toHaveAttribute(
    "data-incorrect-key",
    "true",
  );
  await input.press("Backspace");
  await expect(input).toHaveValue("");
  await expect(board.locator("[data-incorrect-key]")).toHaveCount(0);
});

test("held keys clear on focus loss and restart without taking over normal keyboard navigation", async ({
  page,
}) => {
  await page.goto("/");
  const input = await focusTyping(page);
  const board = page.getByTestId("live-keyboard-board");
  await page.keyboard.down("f");
  await expect(board.locator('[data-key-code="KeyF"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  const guide = page.getByRole("button", { name: "Finger guide", exact: true });
  await guide.focus();
  await expect(board.locator("[data-pressed-key]")).toHaveCount(0);
  await page.keyboard.up("f");
  await input.focus();
  await page.keyboard.down("a");
  await expect(board.locator('[data-key-code="KeyA"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  await page
    .getByRole("button", { name: "Restart with new text", exact: true })
    .click();
  await page.keyboard.up("a");
  await expect(
    page.getByRole("textbox", { name: "Typing input", exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByTestId("live-keyboard-board").locator("[data-pressed-key]"),
  ).toHaveCount(0);
  await expect(
    page
      .getByTestId("live-keyboard-board")
      .locator("button, input, [tabindex]"),
  ).toHaveCount(0);
});

test("IME commits and native characters never invent a physical held key", async ({
  page,
}) => {
  const input = await customPractice(page, "calm words");
  await input.evaluate((element) =>
    element.dispatchEvent(
      new CompositionEvent("compositionstart", { bubbles: true }),
    ),
  );
  await expect(page.getByTestId("live-keyboard")).toContainText("being put together");
  await input.evaluate((element) => {
    const textarea = element as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(textarea, "é");
    textarea.dispatchEvent(
      new CompositionEvent("compositionend", { bubbles: true, data: "é" }),
    );
  });
  await expect(input).toHaveValue("é");
  await expect(page.getByTestId("keyboard-last-input")).toContainText(
    "Typed é",
  );
  await expect(page.getByTestId("keyboard-last-input")).toContainText(
    "composed text",
  );
  await expect(
    page
      .getByTestId("live-keyboard-board")
      .locator("[data-pressed-key], [data-last-input]"),
  ).toHaveCount(0);
  await page.goto("/learn?language=ar&layout=native");
  const native = page.getByTestId("live-keyboard-board");
  await expect(native).toHaveAttribute("data-mapped", "false");
  await expect(native.locator("[data-key-code]")).toHaveCount(0);
  await expect(page.getByTestId("live-keyboard")).toContainText(
    "not their places on your keyboard",
  );
});

test("keyboard visibility and finger preferences persist across Test, Learn and Settings", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Finger guide", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Finger guide", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page
    .getByRole("button", { name: "Hide keyboard", exact: true })
    .click();
  await expect(page.getByTestId("live-keyboard-board")).toHaveCount(0);
  await page.goto("/learn");
  await expect(
    page.getByRole("button", { name: "Show keyboard", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Show keyboard", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Finger guide", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(page.getByTestId("live-keyboard-board")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Finger guide", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.goto("/settings");
  await expect(
    page.getByRole("checkbox", { name: "Live keyboard", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Finger guide", exact: true }),
  ).not.toBeChecked();
});

test("adaptive lessons show actual presses and mastery overlays through repeated input", async ({
  page,
}) => {
  await page.goto("/learn?language=en&layout=dvorak");
  const input = page.getByRole("textbox", {
    name: "Type the practice text",
    exact: true,
  });
  await input.focus();
  const board = page.getByTestId("live-keyboard-board");
  await expect(board).toHaveAccessibleName(/^Dvorak keyboard\./);
  await expect(board.locator("[data-locked]")).not.toHaveCount(0);
  await page.keyboard.down("a");
  await page.keyboard.down("a");
  await expect(board.locator('[data-key-code="KeyA"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  await expect(page.locator(".learn-stream-text [data-typed]")).toHaveCount(2);
  await page.keyboard.up("a");
  await expect(board.locator("[data-pressed-key]")).toHaveCount(0);
  await expect(page.getByTestId("keyboard-last-input")).toContainText(
    "Typed a",
  );
  await input.press("Backspace");
  await expect(page.locator(".learn-stream-text [data-typed]")).toHaveCount(1);
});

test("race practice shares the same input keyboard without treating bot pace as a held user key", async ({
  page,
}) => {
  await page.goto("/race");
  await page
    .getByRole("button", { name: "Start bot practice", exact: true })
    .click();
  const input = await focusTyping(page);
  const board = page.getByTestId("live-keyboard-board");
  await expect(board).toBeVisible();
  await expect(page.getByTestId("opponent-caret")).toHaveCount(1);
  await expect(board.locator("[data-pressed-key]")).toHaveCount(0);
  await page.keyboard.down("r");
  await expect(board.locator('[data-key-code="KeyR"]')).toHaveAttribute(
    "data-pressed-key",
    "true",
  );
  await page.keyboard.up("r");
  await expect(input).toHaveValue("r");
  await expect(board.locator("[data-pressed-key]")).toHaveCount(0);
});

test("five-row keyboard fits 320px and its key text stays readable across every theme", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 740 });
  const receipts: unknown[] = [];
  for (const theme of THEMES) {
    await page.goto("/settings");
    await page.getByRole("button", { name: theme.name, exact: false }).click();
    const typingInput = await customPractice(page, "1 calm words");
    const board = page.getByTestId("live-keyboard-board");
    await expect(board).toBeVisible();
    const receipt = await board.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const keys = Array.from(
        element.querySelectorAll<HTMLElement>("[data-key-code]"),
      );
      const sample = getComputedStyle(
        keys.find((key) => key.dataset.keyCode === "KeyA")!,
      );
      const luminance = (color: string) =>
        (color.match(/[\d.]+/g) || [])
          .slice(0, 3)
          .map(Number)
          .map((value) => {
            const n = value / 255;
            return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
          })
          .reduce(
            (total, value, index) =>
              total + value * [0.2126, 0.7152, 0.0722][index],
            0,
          );
      const light = luminance(sample.color),
        background = luminance(sample.backgroundColor);
      return {
        rows: element.querySelectorAll(".live-keyboard-row").length,
        keys: keys.length,
        fits: keys.every((key) => {
          const r = key.getBoundingClientRect();
          return r.left >= bounds.left - 1 && r.right <= bounds.right + 1;
        }),
        documentFits: document.documentElement.scrollWidth <= innerWidth + 1,
        contrast:
          (Math.max(light, background) + 0.05) /
          (Math.min(light, background) + 0.05),
      };
    });
    expect(receipt).toMatchObject({
      rows: 5,
      keys: 61,
      fits: true,
      documentFits: true,
    });
    expect(receipt.contrast, theme.name).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.down("1");
    await expect(typingInput).toHaveValue("1");
    await settlePageVisuals(page);
    const heldContrast = await board
      .locator('[data-key-code="Digit1"]')
      .evaluate((element) => {
        const key = getComputedStyle(element);
        const alternate = getComputedStyle(
          element.querySelector(".live-key-alternate")!,
        );
        const luminance = (color: string) =>
          (color.match(/[\d.]+/g) || [])
            .slice(0, 3)
            .map(Number)
            .map((value) => {
              const n = value / 255;
              return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
            })
            .reduce(
              (total, value, index) =>
                total + value * [0.2126, 0.7152, 0.0722][index],
              0,
            );
        const background = luminance(key.backgroundColor);
        return [key.color, alternate.color].map((color) => {
          const text = luminance(color);
          return (
            (Math.max(text, background) + 0.05) /
            (Math.min(text, background) + 0.05)
          );
        });
      });
    await page.keyboard.up("1");
    expect(
      Math.min(...heldContrast),
      `${theme.name}: held main and alternate glyphs`,
    ).toBeGreaterThanOrEqual(4.5);
    receipts.push({ theme: theme.id, ...receipt, heldContrast });
  }
  await info.attach("live-keyboard-mobile-themes", {
    contentType: "application/json",
    body: JSON.stringify(receipts),
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const input = await focusTyping(page);
  await input.focus();
  await page.keyboard.down("a");
  const motion = await page
    .getByTestId("live-keyboard-board")
    .locator('[data-key-code="KeyA"]')
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        durations: style.transitionDuration
          .split(",")
          .map((duration) => Number.parseFloat(duration)),
        transform: style.transform,
      };
    });
  expect(Math.max(...motion.durations)).toBeLessThanOrEqual(0.00001);
  expect(motion.transform).toBe("none");
  await page.keyboard.up("a");
});

type KeyboardShape = {
  width: number;
  height: number;
  rows: Array<{ x: number; y: number; width: number; height: number }>;
  keys: Array<{ code: string; x: number; y: number; width: number; height: number }>;
  fits: boolean;
  documentFits: boolean;
  containment: string;
};

async function containmentShape(board: Locator): Promise<KeyboardShape> {
  return board.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const relative = (node: Element) => {
      const box = node.getBoundingClientRect();
      return { x: box.left - bounds.left, y: box.top - bounds.top, width: box.width, height: box.height };
    };
    const nodes = Array.from(element.querySelectorAll<HTMLElement>('[data-key-code], .live-character'));
    return {
      width: bounds.width, height: bounds.height,
      rows: Array.from(element.querySelectorAll('.live-keyboard-row')).map(relative),
      keys: nodes.map(node => ({ code: node.dataset.keyCode ?? node.dataset.key ?? '', ...relative(node) })),
      fits: nodes.every(node => {
        const box = node.getBoundingClientRect();
        return box.left >= bounds.left - 0.02 && box.right <= bounds.right + 0.02 &&
          box.top >= bounds.top - 0.02 && box.bottom <= bounds.bottom + 0.02;
      }),
      documentFits: document.documentElement.scrollWidth <= innerWidth + 1,
      containment: getComputedStyle(element).contain,
    };
  });
}

function expectSameKeyboardLayout(before: KeyboardShape, after: KeyboardShape) {
  expect(after.keys.map(key => key.code)).toEqual(before.keys.map(key => key.code));
  expect(after.rows).toHaveLength(before.rows.length);
  for (const key of ['width', 'height'] as const)
    expect(Math.abs(after[key] - before[key]), `board ${key}`).toBeLessThanOrEqual(0.02);
  for (const group of ['rows', 'keys'] as const) {
    for (let index = 0; index < before[group].length; index++) {
      for (const dimension of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(after[group][index][dimension] - before[group][index][dimension]),
          `${group}[${index}] ${dimension}`).toBeLessThanOrEqual(0.02);
    }
  }
  expect(after.fits).toBe(true);
  expect(after.documentFits).toBe(true);
}

for (const style of ['Classic', 'Flat', 'Outline'] as const) {
  test(`layout-contained ${style.toLowerCase()} keyboard keeps native press geometry and the outside shortcut panel usable`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Exercise the public persistent appearance controls, not injected CSS.
    await page.goto('/studio');
    await page.getByRole('group', { name: 'Keyboard appearance', exact: true })
      .getByRole('button', { name: style, exact: true }).click();
    await page.getByRole('checkbox', { name: 'Key press feedback', exact: true }).check();
    const input = await customPractice(page, 'cat dog');
    await expect(page.locator('html')).toHaveAttribute('data-keycaps', style.toLowerCase());
    await expect(page.locator('html')).toHaveAttribute('data-key-ripple', 'true');
    const board = page.getByTestId('live-keyboard-board');
    const key = board.locator('[data-key-code="KeyC"]');
    await settlePageVisuals(page);
    const baseline = await containmentShape(board);
    expect(baseline.containment.split(/\s+/)).toContain('layout');
    expect(baseline.rows).toHaveLength(5);
    expect(baseline.keys).toHaveLength(61);
    expect(baseline.fits).toBe(true);
    expect(baseline.documentFits).toBe(true);
    await expect(key).toHaveAttribute('data-expected-key', 'true');
    const ink = await key.evaluate(element => {
      const box = element.getBoundingClientRect();
      const board = element.closest('.live-keyboard-board')!;
      const bounds = board.getBoundingClientRect();
      const css = getComputedStyle(element), parent = getComputedStyle(board);
      const outline = Number.parseFloat(css.outlineWidth) + Number.parseFloat(css.outlineOffset);
      return { outlineWidth: Number.parseFloat(css.outlineWidth),
        room: box.left - outline >= bounds.left - 0.02 && box.right + outline <= bounds.right + 0.02 &&
          box.top - outline >= bounds.top - 0.02 && box.bottom + outline <= bounds.bottom + 0.02,
        overflowX: parent.overflowX, overflowY: parent.overflowY };
    });
    expect(ink.outlineWidth).toBeGreaterThan(0);
    expect(ink.room).toBe(true);
    expect(ink.overflowX).toBe('visible');
    expect(ink.overflowY).toBe('visible');
    await key.evaluate(element => {
      const receipt = { activations: [] as Array<{ content: string; animation: string; duration: string; borderStyle: string; motion: Array<{ property: string; duration: number | string | null }> }> };
      const observer = new MutationObserver(() => {
        if ((element as HTMLElement).dataset.pressedKey !== 'true') return;
        const pseudo = getComputedStyle(element, '::after');
        receipt.activations.push({ content: pseudo.content, animation: pseudo.animationName,
          duration: pseudo.animationDuration, borderStyle: pseudo.borderTopStyle,
          motion: element.getAnimations().map(animation => ({ property: 'transitionProperty' in animation ? String(animation.transitionProperty) : 'other', duration: animation.effect?.getComputedTiming().duration ?? null })) });
      });
      observer.observe(element, { attributes: true, attributeFilter: ['data-pressed-key'] });
      Object.assign(window, { keyboardContainmentRipple: { receipt, observer } });
    });
    try {
      await page.keyboard.down('c');
      await expect(input).toHaveValue('c');
      await expect(key).toHaveAttribute('data-pressed-key', 'true');
      await expect.poll(() => key.evaluate(element => {
        const transform = getComputedStyle(element).transform;
        return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
      })).toBeCloseTo(2, 2);
      const pressedIndex = baseline.keys.findIndex(item => item.code === 'KeyC');
      // WebKit's computed transform can reach its end one frame before the
      // measured box does, so wait for the box itself.
      const pressedTravel = async () =>
        (await containmentShape(board)).keys[pressedIndex].y - baseline.keys[pressedIndex].y;
      await expect.poll(async () => Math.abs(await pressedTravel() - 2)).toBeLessThanOrEqual(0.02);
      const held = await containmentShape(board);
      expect(Math.abs(held.keys[pressedIndex].y - baseline.keys[pressedIndex].y - 2)).toBeLessThanOrEqual(0.02);
      for (const dimension of ['width', 'height'] as const)
        expect(Math.abs(held.keys[pressedIndex][dimension] - baseline.keys[pressedIndex][dimension])).toBeLessThanOrEqual(0.02);
      for (let index = 0; index < baseline.rows.length; index++) {
        for (const dimension of ['x', 'y', 'width', 'height'] as const)
          expect(Math.abs(held.rows[index][dimension] - baseline.rows[index][dimension])).toBeLessThanOrEqual(0.02);
      }
      await page.keyboard.up('c');
      await expect.poll(() => key.evaluate(element => {
        const transform = getComputedStyle(element).transform;
        return transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
      })).toBeCloseTo(0, 2);
      await expect.poll(async () => Math.abs(await pressedTravel())).toBeLessThanOrEqual(0.02);
      expectSameKeyboardLayout(baseline, await containmentShape(board));
      const ripple = await page.evaluate(() => (window as Window & {
        keyboardContainmentRipple: { receipt: { activations: Array<{ content: string; animation: string; duration: string; borderStyle: string; motion: Array<{ property: string; duration: number | string | null }> }> } };
      }).keyboardContainmentRipple.receipt);
      expect(ripple.activations.length).toBeGreaterThan(0);
      expect(ripple.activations.some(value => value.content !== 'none' && value.animation === 'practice-key-ripple' &&
        value.borderStyle === 'solid' && value.duration.split(',').some(duration => Math.abs(Number.parseFloat(duration) - 0.24) <= 0.00001))).toBe(true);
      expect(ripple.activations.some(value => value.motion.some(motion => motion.property === 'transform' && motion.duration === 55))).toBe(true);
      await input.press('Backspace');
      await expect(input).toHaveValue('');

      // Real rotation and scrolling exercise the external toolbar panel.
      // Its supported placement may be above the board; always test its center,
      // and test board stacking separately whenever actual bounds intersect.
      await page.setViewportSize({ width: 844, height: 390 });
      const toolbar = page.getByTestId('live-keyboard').locator('.live-keyboard-toolbar');
      await toolbar.evaluate(element => element.scrollIntoView({ block: 'start' }));
      await toolbar.locator('.typing-shortcut-help > summary').click();
      const panel = toolbar.locator('.typing-shortcut-panel');
      await expect(panel).toBeVisible();
      const readOverlay = () => panel.evaluate(element => {
        const box = element.getBoundingClientRect();
        const board = document.querySelector('[data-testid="live-keyboard-board"]')!.getBoundingClientRect();
        const left = Math.max(box.left, board.left), right = Math.min(box.right, board.right);
        const top = Math.max(box.top, board.top), bottom = Math.min(box.bottom, board.bottom);
        const overlapsBoard = right - left > 1 && bottom - top > 1;
        const centerHit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
        const intersectionHit = overlapsBoard ? document.elementFromPoint((left + right) / 2, (top + bottom) / 2) : null;
        return { overlapsBoard,
          hitPanel: !!centerHit && element.contains(centerHit),
          intersectionHitPanel: overlapsBoard ? !!intersectionHit && element.contains(intersectionHit) : null,
          withinViewport: box.left >= -0.02 && box.right <= innerWidth + 0.02 &&
            box.top >= -0.02 && box.bottom <= innerHeight + 0.02 };
      });
      // Visibility can precede React's native details onToggle notification.
      // Wait for placement, preserving strict center visibility/viewport checks.
      // A valid above-toolbar placement need not intersect the keyboard.
      await expect.poll(async () => {
        const actual = await readOverlay();
        return { hitPanel: actual.hitPanel, withinViewport: actual.withinViewport,
          actualOverlapUnblocked: !actual.overlapsBoard || actual.intersectionHitPanel === true };
      }).toEqual({ hitPanel: true, withinViewport: true, actualOverlapUnblocked: true });
      const overlay = await readOverlay();
      expect(overlay.hitPanel).toBe(true);
      expect(overlay.withinViewport).toBe(true);
      if (overlay.overlapsBoard) expect(overlay.intersectionHitPanel).toBe(true);
      const overlayGeometry = await panel.evaluate(element => {
        const rect = (node: Element) => {
          const box = node.getBoundingClientRect();
          return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
        };
        return { panel: rect(element), board: rect(document.querySelector('[data-testid="live-keyboard-board"]')!),
          viewport: { width: innerWidth, height: innerHeight } };
      });
      await panel.focus();
      await page.keyboard.press('Escape');
      await expect(panel).not.toBeVisible();
      await expect(toolbar.locator('.typing-shortcut-help > summary')).toBeFocused();
      await info.attach(`keyboard-containment-${style.toLowerCase()}`, { contentType: 'application/json',
        body: JSON.stringify({ baseline, ink, ripple, overlay, overlayGeometry,
          overlapHitTestExercised: overlay.overlapsBoard, nativeInput: 'c then Backspace',
          limitation: 'Geometry, active pseudo-element and hit-test checks; no animated pixel-identity or physical-phone claim.' }) });
    } finally {
      if (!page.isClosed()) {
        await page.keyboard.up('c');
        await page.evaluate(() => (window as Window & {
          keyboardContainmentRipple?: { observer: MutationObserver };
        }).keyboardContainmentRipple?.observer.disconnect());
      }
    }
  });
}

test('layout-contained native character board retains its intrinsic rows and actual input after rotation', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/learn?language=ar&layout=native');
  const board = page.getByTestId('live-keyboard-board');
  await expect(board).toHaveAttribute('data-mapped', 'false');
  await expect(board.locator('[data-key-code]')).toHaveCount(0);
  await expect(board.locator('.live-keyboard-native')).toHaveAttribute('dir', 'rtl');
  await settlePageVisuals(page);
  const before = await containmentShape(board);
  expect(before.containment.split(/\s+/)).toContain('layout');
  expect(before.keys.length).toBeGreaterThan(1);
  expect(before.fits).toBe(true);
  expect(before.documentFits).toBe(true);
  const input = page.getByRole('textbox', { name: 'Type the practice text', exact: true });
  await input.focus();
  // Native Latin key input is an actual wrong attempt in this Arabic lesson;
  // it is not used to claim a physical Arabic key or an IME composition.
  await input.press('x');
  // Adaptive input is a temporary native draft. Its committed character is
  // rendered in the passage while the textarea intentionally clears.
  await expect(input).toHaveValue('');
  await expect(page.getByTestId('keyboard-last-input')).toContainText('Typed x');
  const committed = page.locator('.learn-stream-text [data-slot-index="0"]');
  await expect(committed).toHaveAttribute('data-typed', 'x');
  await expect(committed).toHaveAttribute('data-status', 'incorrect');
  await expect(committed.locator('[data-typed-glyph]')).toHaveText('x');
  await expect(committed.locator('[data-typed-glyph]')).toBeVisible();
  await expect(board.locator('[data-pressed-key]')).toHaveCount(0);
  expectSameKeyboardLayout(before, await containmentShape(board));
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(input).toHaveValue('');
  await expect(committed).toHaveAttribute('data-typed', 'x');
  await expect(committed.locator('[data-typed-glyph]')).toBeVisible();
  const rotated = await containmentShape(board);
  expect(rotated.fits).toBe(true);
  expect(rotated.documentFits).toBe(true);
  expect(rotated.keys.map(key => key.code)).toEqual(before.keys.map(key => key.code));
  await page.getByRole('button', { name: 'Finish practice', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Session results', exact: true })).toBeVisible();
  const result = await exportedResult(page);
  expect(result.finalText).toBe('x');
  expect(result.metrics.insertionAttempts).toBe(1);
  expect(result.metrics.correctAttempts).toBe(0);
  expect(result.metrics.incorrectAttempts).toBe(1);
  expect(result.metrics.inputAccuracy).toBe(0);
  expect(result.events).toHaveLength(1);
  expect(result.events[0]).toMatchObject({ text: 'x', provenance: 'keyboard' });
  await info.attach('keyboard-containment-native', { contentType: 'application/json',
    body: JSON.stringify({ before, rotated, actualWrongInput: 'x', draftClearedAfterCommit: true,
      retainedAttempts: result.metrics.insertionAttempts, incorrectAttempts: result.metrics.incorrectAttempts,
      finalTextExact: result.finalText === 'x', inferredPhysicalArabicKey: false,
      limitation: 'Desktop native key events with responsive viewports; physical mobile/IME use remains separately unverified.' }) });
});
