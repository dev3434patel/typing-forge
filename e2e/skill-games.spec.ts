import { expect, test, type Page } from "@playwright/test";

const skipIntro = (page: Page) =>
  page.addInitScript(() => sessionStorage.setItem("sparowtype.opening-animation.seen", "true"));

/** Reads the next key the demo bot would press, so tests type real, valid input. */
const nextKey = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sparowGame?: { game: { demoKey(): string | null } } }).__sparowGame?.game.demoKey() ?? null);

async function playFor(page: Page, ms: number, type: (key: string) => Promise<void>) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const key = await nextKey(page);
    if (key) await type(key);
    await page.waitForTimeout(60);
  }
}

test.beforeEach(async ({ page }) => skipIntro(page));

test("the hub lists four games with live previews, a streak and the daily run", async ({ page }) => {
  await page.goto("/games");
  await expect(page.getByRole("heading", { name: "Typing games", level: 1 })).toBeVisible();
  for (const name of ["Sky Strike", "Word Stack", "High Wire", "Ghost Sprint"])
    await expect(page.locator(".sg-tile-link", { hasText: `Play ${name}` })).toBeVisible();
  await expect(page.locator(".sg-preview-canvas")).toHaveCount(4);
  await expect(page.getByRole("link", { name: /Daily run/ })).toHaveAttribute("href", /\/games\/sky-strike\?mode=daily$/);
  await page.keyboard.press("3");
  await expect(page).toHaveURL(/\/games\/high-wire$/);
});

test("old arcade links land on the games hub", async ({ page }) => {
  await page.goto("/arcade/word-invaders");
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole("heading", { name: "Typing games", level: 1 })).toBeVisible();
});

test("Sky Strike plays with a physical keyboard and counts a wrong key", async ({ page }) => {
  await page.goto("/games/sky-strike");
  await expect(page.getByRole("heading", { name: "Sky Strike", level: 1 })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".sg-play")).toHaveAttribute("data-phase", "playing");
  await playFor(page, 6000, key => page.keyboard.type(key));
  await expect.poll(async () => Number((await page.getByTestId("game-score").textContent())!.replace(/,/g, ""))).toBeGreaterThan(0);
  await page.keyboard.type("#");
  await expect(page.locator(".sg-hud")).not.toContainText("100%");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Paused" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".sg-play")).toHaveAttribute("data-phase", "playing");
});

test("Ghost Sprint finishes, saves a first best and restarts with Enter", async ({ page }) => {
  test.setTimeout(70_000);
  await page.goto("/games/ghost-sprint");
  await page.getByTestId("game-start").click();
  await playFor(page, 33_000, key => page.keyboard.type(key));
  const results = page.getByTestId("game-results");
  await expect(results).toBeVisible();
  await expect(results).toContainText("First best set");
  const store = await page.evaluate(() => JSON.parse(localStorage.getItem("sparowtype.games.v2:guest") || "{}"));
  expect(store.records["ghost-sprint:30"].best.score).toBeGreaterThan(0);
  expect(store.records["ghost-sprint:30"].best.timeline.length).toBeGreaterThan(100);
  await page.keyboard.press("Enter");
  await expect(page.locator(".sg-play")).toHaveAttribute("data-phase", "playing");
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("soft keyboard text input drives High Wire", async ({ page }) => {
    await page.goto("/games/high-wire");
    await page.getByTestId("game-start").click();
    const input = page.getByTestId("game-input");
    await expect(input).toBeFocused();
    // Android keyboards send "Unidentified" keys; the game reads the inserted text instead.
    for (let index = 0; index < 20; index++) {
      const key = await nextKey(page);
      if (key) await page.keyboard.insertText(key);
    }
    await expect.poll(async () => Number((await page.getByTestId("game-score").textContent())!.replace(/,/g, ""))).toBeGreaterThan(0);
    await expect(input).toHaveValue("");
    const box = await page.locator(".sg-canvas").boundingBox();
    expect(box!.width).toBeGreaterThan(380);
  });
});

test("public game pages ship their own title and description", async ({ page }) => {
  await page.goto("/games/word-stack");
  await expect(page).toHaveTitle("Word Stack: falling words typing game · SparowTyping");
  const schema = await page.locator("script[data-sparowtype-schema]").textContent();
  expect(schema).toContain("VideoGame");
});
