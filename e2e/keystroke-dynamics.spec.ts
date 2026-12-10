import { expect, test } from "@playwright/test";
import { customPractice, exportedResult } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("sparowtype.opening-animation.enabled", "false"),
  );
});

test("records key press and release timing beside the scored transcript", async ({ page }) => {
  const passage = "the then that this";
  const input = await customPractice(page, passage);
  // Overlap two keys on purpose: press h before releasing t.
  await page.keyboard.down("t");
  await page.keyboard.down("h");
  await page.keyboard.up("t");
  await page.keyboard.up("h");
  await input.pressSequentially(passage.slice(2), { delay: 40 });
  await expect(page.getByRole("region", { name: "Session results", exact: true })).toBeVisible();
  const result = await exportedResult(page);
  expect(result.finalText).toBe(passage);
  expect(result.metrics.inputAccuracy).toBe(100);
  const timings = result.keyTimings ?? [];
  expect(timings.length).toBe([...passage].length);
  expect(timings.map(timing => timing[1]).join("")).toBe(passage);
  for (const [, , down, up] of timings) {
    expect(Number.isFinite(down)).toBe(true);
    if (up !== null) expect(up).toBeGreaterThanOrEqual(down);
  }
  const [first, second] = timings;
  expect(second[2]).toBeLessThan(first[3]!);
  await expect(page.getByRole("heading", { name: "Hand motion" })).toBeVisible();
  await expect(page.getByText("Rollover", { exact: true })).toBeVisible();
});
