import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
});

test("Remington GAIL types Hindi in typewriter order without an OS Hindi keyboard", async ({ page }) => {
  await page.goto("/remington-gail-typing-test", { waitUntil: "domcontentloaded" });
  const box = page.getByRole("textbox", { name: "Type the passage here" });
  await box.click();
  // f d r k c = कि ता ब: the short i is typed before its consonant.
  for (const key of ["KeyF", "KeyD", "KeyR", "KeyK", "KeyC", "Space"]) await page.keyboard.press(key);
  await expect(box).toContainText("किताब");
  // d e Shift+Z = कर्म: the reph is typed after its consonant.
  for (const key of ["KeyD", "KeyE", "Shift+KeyZ"]) await page.keyboard.press(key);
  await expect(box).toContainText("कर्म");
});

test("InScript Gujarati types in logical order and the test can be submitted", async ({ page }) => {
  await page.goto("/gujarati-typing-test", { waitUntil: "domcontentloaded" });
  const box = page.getByRole("textbox", { name: "Type the passage here" });
  await box.click();
  for (const key of ["KeyI", "KeyG", "KeyP", "KeyJ", "KeyE", "KeyL"]) await page.keyboard.press(key);
  await expect(box).toContainText("ગુજરાત");
  await page.getByRole("button", { name: "Submit now" }).click();
  await expect(page.getByRole("heading", { name: "Practice result" })).toBeVisible();
  await expect(page.getByText("Net speed", { exact: true })).toBeVisible();
});

test("RRB NTPC preset keeps backspace off", async ({ page }) => {
  await page.goto("/hindi-typing-test", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Exam or practice").selectOption("rrb-ntpc-hindi");
  await expect(page.getByLabel(/Allow backspace/)).toBeDisabled();
  const box = page.getByRole("textbox", { name: "Type the passage here" });
  await box.click();
  for (const key of ["KeyD", "Backspace"]) await page.keyboard.press(key);
  await expect(box).toContainText("क");
  await expect(page.getByText("Backspace is switched off for this exam")).toBeVisible();
});

test("pasting into the typing box does nothing", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
  await page.goto("/hindi-typing-test", { waitUntil: "domcontentloaded" });
  const box = page.getByRole("textbox", { name: "Type the passage here" });
  await box.click();
  await page.evaluate(() => {
    const target = document.querySelector('[role="textbox"]');
    const data = new DataTransfer();
    data.setData("text/plain", "पेस्ट");
    target?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(box).not.toContainText("पेस्ट");
});

for (const width of [390, 1440]) {
  test(`Indic test page and its result meet automated accessibility rules at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const axe = (await import("axe-core")).default;
    const audit = async () => {
      await page.evaluate(axe.source);
      return page.evaluate(async () => {
        const engine = (window as Window & { axe: typeof import("axe-core") }).axe;
        const report = await engine.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
        return report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target.join(" ")) }));
      });
    };
    await page.goto("/hindi-typing-test", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main#main-content")).toBeVisible();
    expect(await audit()).toEqual([]);
    const box = page.getByRole("textbox", { name: "Type the passage here" });
    await box.click();
    for (const key of ["KeyF", "KeyD", "Space", "KeyD"]) await page.keyboard.press(key);
    await page.getByRole("button", { name: "Submit now" }).click();
    await expect(page.getByRole("heading", { name: "Practice result" })).toBeVisible();
    expect(await audit()).toEqual([]);
  });
}
