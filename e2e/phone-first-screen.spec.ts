import { expect, test } from "@playwright/test";
import { customPractice, focusTyping } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 384, height: 700 } });

  test("the words come first, with large times and one button for the settings", async ({ page }) => {
    await page.goto("/");
    const prompt = page.getByRole("button", { name: "Tap here to start typing", exact: true });
    await expect(prompt).toBeInViewport({ ratio: 1 });
    expect((await prompt.boundingBox())!.y).toBeLessThan(350);
    const times = page.getByRole("group", { name: "Test duration", exact: true }).getByRole("button");
    await expect(times).toHaveCount(4);
    for (const time of await times.all()) {
      const box = (await time.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    const modes = page.getByRole("group", { name: "Test mode", exact: true });
    await expect(modes).toBeHidden();
    const settings = page.locator(".test-toolbar").getByRole("button", { name: "Settings", exact: true });
    await settings.click();
    await modes.getByRole("button", { name: "Words", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Language", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(modes).toBeHidden();
    await expect(page.getByRole("group", { name: "Word count", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(384);
  });

  test("open settings close before the first letter, so the words stay in place", async ({ page }) => {
    await page.goto("/");
    await page.locator(".test-toolbar").getByRole("button", { name: "Settings", exact: true }).click();
    const modes = page.getByRole("group", { name: "Test mode", exact: true });
    await expect(modes).toBeVisible();
    await page.getByRole("button", { name: "Tap here to start typing", exact: true }).tap();
    await expect(modes).toBeHidden();
    const words = page.getByTestId("typing-target");
    const top = (await words.boundingBox())!.y;
    await page.keyboard.type((await words.textContent())![0]);
    await expect(page.locator('.typing-workspace[data-status="running"]')).toBeVisible();
    // One line of hints above the words may go. The open settings took more than 250 pixels.
    expect(Math.abs((await words.boundingBox())!.y - top)).toBeLessThan(80);
  });

  test("a passage of one's own starts with the words on screen and nothing moves", async ({ page }) => {
    await customPractice(page, "one two three");
    const words = page.getByTestId("typing-target");
    await expect(words).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("group", { name: "Test mode", exact: true })).toBeHidden();
    const scrolled = await page.evaluate(() => scrollY);
    await page.keyboard.type("one");
    await expect(page.locator('.typing-workspace[data-status="running"]')).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  });

  test("a note at the bottom steps aside while somebody types", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      const note = document.createElement("section");
      note.className = "spc-bar";
      note.textContent = "Cookies";
      document.body.append(note);
    });
    const note = page.getByText("Cookies", { exact: true }).last();
    await expect(note).toBeVisible();
    await focusTyping(page);
    await expect(note).toBeHidden();
  });
});

test("a one minute test gives a certificate to download", async ({ page }) => {
  await page.clock.install();
  await page.goto("/1-minute-typing-test");
  const text = await page.getByTestId("typing-target").innerText();
  const input = await focusTyping(page);
  await input.pressSequentially(text.slice(0, 20));
  await page.clock.runFor(61_000);
  await page.getByRole("button", { name: "Get certificate", exact: true }).click();
  const save = page.getByRole("button", { name: "Download PDF", exact: true });
  await expect(save).toBeDisabled();
  await page.getByRole("textbox", { name: "Name on the certificate", exact: true }).fill("Asha Patel");
  const download = page.waitForEvent("download");
  await save.click();
  expect((await download).suggestedFilename()).toBe("sparowtyping-certificate.pdf");
});
