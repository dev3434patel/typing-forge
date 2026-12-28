import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import axe from "axe-core";
import { settlePageVisuals } from "./helpers";
import { axeSource } from "./axe";

const packs = path.resolve(import.meta.dirname, "../examples/practice-packs");
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
  await page.goto("/");
  await page.getByRole("group", { name: "Test mode", exact: true }).getByRole("button", { name: "Custom", exact: true }).click();
});

test("a shared practice pack opens, can be chosen from, and starts a private practice", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Practice pack file").setInputFiles(path.join(packs, "hindi-basics.json"));
  await expect(page.getByText("Opened हिन्दी: पहला अभ्यास. 4 passages.")).toBeVisible();
  await page.getByRole("combobox", { name: /Passage from/ }).selectOption({ label: "संयुक्त अक्षर" });
  await expect(page.getByRole("textbox", { name: "Custom practice passage" })).toHaveValue(/^विद्यार्थी क्षमा/);
  await settlePageVisuals(page);
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const engine = (window as unknown as { axe: typeof axe }).axe;
    const report = await engine.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] });
    return report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }));
  });
  expect(violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Start private practice", exact: true }).click();
  await expect(page.getByTestId("typing-target")).toContainText("विद्यार्थी");
});

test("a passage saved as a pack opens again unchanged", async ({ page }) => {
  const passage = page.getByRole("textbox", { name: "Custom practice passage" });
  const save = page.getByRole("button", { name: "Save as a pack" });
  await expect(save).toBeDisabled();
  await passage.fill("Calm hands type well.\nSecond line.");
  const saved = page.waitForEvent("download");
  await save.click();
  const file = await (await saved).path();
  expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({ format: "sparowtype-practice-pack", version: 1, language: "en" });
  await passage.fill("something else");
  await page.getByLabel("Practice pack file").setInputFiles({ name: "practice-pack.json", mimeType: "application/json", buffer: await readFile(file) });
  await expect(passage).toHaveValue("Calm hands type well.\nSecond line.");
});

test("a broken file explains the problem and keeps the current passage", async ({ page }) => {
  const passage = page.getByRole("textbox", { name: "Custom practice passage" });
  await passage.fill("keep me");
  await page.getByLabel("Practice pack file").setInputFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByRole("alert")).toContainText("This is not a practice pack");
  await expect(passage).toHaveValue("keep me");
});

test("correct Hindi and Gujarati typing scores 100% when letters are built key by key", async ({ page }) => {
  for (const text of ["दिन रात पानी", "ક્ષમા વિદ્યાર્થી"]) {
    await page.goto("/");
    await page.getByRole("group", { name: "Test mode", exact: true }).getByRole("button", { name: "Custom", exact: true }).click();
    await page.getByRole("textbox", { name: "Custom practice passage" }).fill(text);
    await page.getByRole("button", { name: "Start private practice", exact: true }).click();
    await page.getByRole("textbox", { name: "Typing input" }).focus();
    for (const point of text) await page.keyboard.insertText(point);
    await expect(page.getByText(/^(\d+) of \1 typed characters correct$/)).toBeVisible();
  }
});

test("Backspace takes back a half-built letter, and an unfinished one still counts as wrong", async ({ page }) => {
  await page.getByRole("textbox", { name: "Custom practice passage" }).fill("दिन रात पानी");
  await page.getByRole("button", { name: "Start private practice", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Typing input" });
  const wrong = page.locator('[data-testid="typing-target"] [data-status="incorrect"]');
  await input.focus();
  for (const point of "दिनर") await page.keyboard.insertText(point === "र" ? " र" : point);
  await expect(input).toHaveValue("दिन र");
  await expect(wrong).toHaveCount(0);
  await input.press("Backspace");
  await expect(input).toHaveValue("दिन ");
  await expect(wrong).toHaveCount(0);
  await page.keyboard.insertText("र");
  await page.keyboard.insertText("त");
  await expect(input).toHaveValue("दिन रत");
  await expect(wrong).not.toHaveCount(0);
});
