import { expect, test, type Page } from "@playwright/test";

/**
 * Desktop engines have no touch keyboard. This one replaces only the size that the browser reports for the
 * part of the page above it; the page, its scrolling and the typing input run normally.
 */
async function phone(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("sparowtype.opening-animation.enabled", "false");
    const state = { covered: 0 };
    const view = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, pageLeft: 0, scale: 1 });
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

test.use({ viewport: { width: 402, height: 700 }, hasTouch: true });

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

    // The line stays readable while typing on, also into later lines and after the page was moved.
    await page.keyboard.type("the quick brown fox jumps over");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.keyboard.type(" a");
    await expect.poll(() => lineShown(page, caret)).toBe(true);

    await page.setViewportSize({ width: 402, height: 700 });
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
