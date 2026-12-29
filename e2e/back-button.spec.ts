import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
});

async function openPalette(page: Page) {
  await page.getByRole("button", { name: "Open command palette", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "SparowTyping commands", exact: true })).toBeVisible();
  // The step for Back is added a moment after the window opens.
  await expect.poll(() => page.evaluate(() => (history.state as { sparowOpen?: number } | null)?.sparowOpen)).toBe(1);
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
