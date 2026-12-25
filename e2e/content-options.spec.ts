import { expect, test } from "@playwright/test";
import { exportedResult, focusTyping } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
});

test("quote lengths create complete passages and repeating retains the exact long passage", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("group", { name: "Test mode", exact: true }).getByRole("button", { name: "Quote", exact: true }).click();
  const lengths = page.getByRole("group", { name: "Quote length", exact: true });
  const target = page.getByTestId("typing-target");
  await expect(lengths.getByRole("button", { name: "Short", exact: true })).toHaveAttribute("aria-pressed", "true");
  const short = (await target.textContent())!;
  await lengths.getByRole("button", { name: "Medium", exact: true }).click();
  const medium = (await target.textContent())!;
  expect(medium.length).toBeGreaterThan(short.length);
  await lengths.getByRole("button", { name: "Long", exact: true }).click();
  const long = (await target.textContent())!;
  expect(long.length).toBeGreaterThan(medium.length);
  const input = await focusTyping(page);
  await input.fill(long);
  await expect(page.getByRole("region", { name: "Session results", exact: true })).toBeVisible();
  const first = await exportedResult(page);
  expect(first.configuration.settings?.quoteLength).toBe("long");
  expect(first.finalText).toBe(long);
  await page.getByRole("button", { name: "Repeat passage", exact: true }).click();
  await expect(target).toHaveText(long);
  await (await focusTyping(page)).fill(long);
  await expect(page.getByRole("region", { name: "Session results", exact: true })).toBeVisible();
  const repeated = await exportedResult(page);
  expect(repeated.configuration.repeatedContent).toBe(true);
  expect(repeated.configuration.settings?.quoteLength).toBe("long");
  expect(repeated.configuration.settings?.contentId).toBe(first.configuration.settings?.contentId);
  expect(repeated.initialTarget).toBe(first.initialTarget);
});

test("the Workman preference persists and feeds both reference keyboard views", async ({ page }) => {
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  const layout = page.getByRole("combobox", { name: "Keyboard layout", exact: true });
  await layout.selectOption("workman");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(layout).toHaveValue("workman");
  await page.goto("/learn", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("img", { name: /^Workman logical keyboard\./ })).toBeVisible();
  await page.goto("/keyboard-lab", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("combobox", { name: "Reference layout", exact: true })).toHaveValue("workman");
  await expect(page.locator('[data-key-code="KeyW"] > [aria-hidden="true"]')).toHaveText("d");
  await expect(page.locator('[data-key-code="KeyC"] > [aria-hidden="true"]')).toHaveText("m");
});

test("the Hard word level changes the words in each language and is recorded with the result", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const level = page.getByRole("group", { name: "Word difficulty", exact: true });
  const target = page.getByTestId("typing-target");
  const averageLength = async () => {
    const words = (await target.textContent())!.trim().split(/\s+/);
    return words.join("").length / words.length;
  };
  await expect(level.getByRole("button", { name: "Normal", exact: true })).toHaveAttribute("aria-pressed", "true");
  const normal = await averageLength();
  await level.getByRole("button", { name: "Hard", exact: true }).click();
  await expect.poll(averageLength).toBeGreaterThan(normal * 1.5);
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("hi");
  await expect(target).toHaveText(/\p{Script=Devanagari}/u);
  await expect(level.getByRole("button", { name: "Hard", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("combobox", { name: "Language", exact: true }).selectOption("en");
  const input = await focusTyping(page);
  await input.pressSequentially((await target.textContent())!.slice(0, 5));
  await input.press("ControlOrMeta+Enter");
  await expect(page.getByText("hard words", { exact: false })).toBeVisible();
  expect((await exportedResult(page)).configuration.contentRevision).toBe("sparow-hard-words-v1");
});

test.describe("slow connection", () => {
  // The service worker keeps its own copy of the word file and would answer before the held route.
  test.use({ serviceWorkers: "block" });
  test("hard words that arrive late do not dismiss a result", async ({ page }) => {
    let release = () => {}, requested = () => {};
    const released = new Promise<void>(resolve => { release = resolve; });
    const held = new Promise<void>(resolve => { requested = resolve; });
    await page.route(/hard-words/, async route => { requested(); await released; await route.continue(); });
    const arrived = page.waitForResponse(/hard-words/);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Hard", exact: true }).click();
    await held;
    const input = await focusTyping(page);
    await input.pressSequentially("test");
    await input.press("ControlOrMeta+Enter");
    const results = page.getByRole("region", { name: "Session results", exact: true });
    await expect(results).toBeVisible();
    release();
    await (await arrived).finished();
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 200)));
    await expect(results).toBeVisible();
  });
});
