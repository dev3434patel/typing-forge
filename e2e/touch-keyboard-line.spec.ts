import { expect, test, type Page } from "@playwright/test";

/**
 * Desktop engines have no touch keyboard. This one replaces only the size that the browser reports for the
 * part of the page above it, and an offset as Safari does while boxes are still measured from the visible top; the page, its scrolling and the typing input run normally.
 */
async function phone(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("sparowtype.opening-animation.enabled", "false");
    const state = { covered: 0 };
    const view = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 109, pageLeft: 0, scale: 1 });
    Object.defineProperties(view, {
      width: { get: () => innerWidth },
      height: { get: () => innerHeight - state.covered },
      pageTop: { get: () => scrollY },
    });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
    Object.assign(window, { coverPage: (covered: number) => { state.covered = covered; view.dispatchEvent(new Event("resize")); } });
  });
}
const cover = (page: Page, covered: number) =>
  page.evaluate(value => (window as unknown as { coverPage(value: number): void }).coverPage(value), covered);

/** Whether the line that is being typed can be read in full above the keyboard. */
const lineShown = (page: Page, caret: string) => page.evaluate(selector => {
  const box = document.querySelector(selector)!.getBoundingClientRect();
  return box.height > 0 && box.top >= 0 && box.bottom <= window.visualViewport!.height;
}, caret);

/** Safari scrolls to the caret of the invisible input, so its row has to lie over the line that is shown. */
const sameRow = (page: Page, name: string, caret: string) => page.evaluate(([name, selector]) => {
  const input = document.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${name}"]`)!;
  const { paddingTop, lineHeight } = getComputedStyle(input);
  const top = input.getBoundingClientRect().top + parseFloat(paddingTop);
  const box = document.querySelector(selector)!.getBoundingClientRect();
  return box.top >= top - 4 && box.bottom <= top + parseFloat(lineHeight) + 4;
}, [name, caret]);

test.use({ viewport: { width: 402, height: 700 }, hasTouch: true, isMobile: true });

for (const [route, name, caret] of [
  ["/", "Typing input", '[data-testid="typing-caret"]'],
  ["/learn", "Type the practice text", ".learn-caret"],
] as const) {
  test(`a turned phone keeps the current line above its keyboard on ${route}`, async ({ page }) => {
    await phone(page);
    await page.goto(route);
    const input = page.getByRole("textbox", { name, exact: true });
    await input.focus();
    await cover(page, 330);
    await expect.poll(() => lineShown(page, caret)).toBe(true);

    await page.setViewportSize({ width: 874, height: 330 });
    await cover(page, 190);
    await expect.poll(() => lineShown(page, caret)).toBe(true);

    await expect.poll(() => sameRow(page, name, caret)).toBe(true);

    // The line stays readable while typing on, also into later lines and after the page was moved.
    // A lesson ends with its last letter, so a few are left over.
    const letters = await page.locator("[data-slot-index]").count();
    for (let typed = 0; typed + 16 < Math.min(letters, 200); typed += 12) {
      await page.keyboard.type("quick foxes ");
      await expect.poll(() => lineShown(page, caret)).toBe(true);
      await expect.poll(() => sameRow(page, name, caret)).toBe(true);
    }
    // A passage that shifts without a key takes the input's row along. A lesson is too short to scroll a whole row.
    if (route === "/") {
      const shifted = await page.evaluate(selector => {
        let box = document.querySelector(selector)!.parentElement!;
        while (box !== document.documentElement && !box.scrollTop) box = box.parentElement!;
        const from = box.scrollTop;
        box.scrollTop -= 40;
        return box === document.documentElement ? 0 : from - box.scrollTop;
      }, caret);
      expect(shifted).toBeGreaterThan(30);
      await expect.poll(() => sameRow(page, name, caret)).toBe(true);
    }

    // At once: the site scrolls smoothly, and a key in the middle of that would still find its line on the screen.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.keyboard.type(" a");
    await expect.poll(() => lineShown(page, caret)).toBe(true);

    // Nothing may still be as wide as the sideways page, not even for the first moment.
    await page.evaluate(() => addEventListener("resize", () => {
      const { dataset, scrollWidth, clientWidth } = document.documentElement;
      dataset.tooWide = String(Math.max(Number(dataset.tooWide ?? 0), scrollWidth - clientWidth));
    }));
    await page.setViewportSize({ width: 402, height: 700 });
    await expect(page.locator("html")).toHaveAttribute("data-too-wide", "0");
    await cover(page, 330);
    await expect.poll(() => lineShown(page, caret)).toBe(true);
  });
}

test("a page without a touch keyboard is never moved while typing", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 420 }, hasTouch: false });
  const page = await context.newPage();
  await phone(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Typing input", exact: true }).focus({ timeout: 10_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.type("the");
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await context.close();
});
