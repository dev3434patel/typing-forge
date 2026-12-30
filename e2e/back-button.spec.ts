import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
});

const openSteps = (page: Page) => page.evaluate(() => (history.state as { sparowOpen?: number } | null)?.sparowOpen ?? 0);

async function openPalette(page: Page) {
  // Coming back to a page can end on the step of a window that is closed by now. It is walked over a moment later, and
  // must not be taken for the step of the window opened here.
  await expect.poll(() => openSteps(page)).toBe(0);
  await page.getByRole("button", { name: "Search pages and settings", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "SparowTyping commands", exact: true })).toBeVisible();
  // The step for Back is added a moment after the window opens.
  await expect.poll(() => openSteps(page)).toBe(1);
}

test("Back closes an open window and stays on the page", async ({ page }) => {
  await page.goto("/about");
  await openPalette(page);
  await page.evaluate(() => history.back());
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL("/about");
});

test("Back after choosing a page in the window shows the earlier page again", async ({ page }) => {
  await page.goto("/about");
  const title = await page.getByRole("heading", { level: 1 }).innerText();
  await openPalette(page);
  await page.getByRole("dialog").getByRole("combobox").fill("Preferences");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/settings");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(title);
  await page.goBack();
  await expect(page).toHaveURL("/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  // The page is whole again: a window opens and closes as before.
  await openPalette(page);
  await page.evaluate(() => history.back());
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL("/about");
});

test("Forward leads to the page chosen in the window again", async ({ page }) => {
  await page.goto("/about");
  await openPalette(page);
  await page.getByRole("dialog").getByRole("combobox").fill("Preferences");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/settings");
  const chosen = page.getByRole("heading", { level: 1, name: "Your practice, your space.", exact: true });
  await expect(chosen).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL("/about");
  await expect(chosen).toBeHidden();
  await expect.poll(() => openSteps(page)).toBe(0);
  await page.evaluate(() => history.forward());
  await expect(page).toHaveURL("/settings");
  await expect(chosen).toBeVisible();
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("Back closes the open settings, and closing them leaves no step behind", async ({ page }) => {
    await page.goto("/about");
    await page.goto("/");
    const settings = page.locator(".test-toolbar-toggle");
    const modes = page.getByRole("group", { name: "Test mode", exact: true });
    const steps = () => openSteps(page);
    await settings.click();
    await expect(modes).toBeVisible();
    await expect.poll(steps).toBe(1);
    await page.evaluate(() => history.back());
    await expect(modes).toBeHidden();
    await expect(page).toHaveURL("/");
    // Starting to type closes them too. Then one Back leaves the page, as if they had never been open.
    await settings.click();
    await expect.poll(steps).toBe(1);
    await page.getByRole("button", { name: "Tap here to start typing", exact: true }).tap();
    await expect(modes).toBeHidden();
    await expect.poll(steps).toBe(0);
    await expect(page.getByRole("textbox", { name: "Typing input", exact: true })).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL("/about");
  });
});
