import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { SessionResult } from "../src/lib/typing-core";

export async function settlePageVisuals(page: Page) {
  // The language and the theme are set before the file of the page has come, so wait for the page itself.
  await expect(page.locator("main#main-content")).toBeVisible();
  // Static accessibility readings need the final painted colors, while clocks
  // and infinite caret animations must remain active during the test.
  await page.evaluate(async () => {
    await document.fonts.ready;
    // React/Framer can register an entrance on the first painted frame after
    // the main landmark appears. Observe it after registration, not beforehand.
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    await Promise.all(
      document.getAnimations()
        .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map(animation => animation.finished.catch(() => undefined)),
    );
  });
  // Framer may animate opacity with JavaScript rather than the Web Animations
  // API. Read the real painted endpoint before sampling static contrast.
  const accountPanel = page.locator(
    'main#main-content > div:has(form input#email)',
  );
  if (await accountPanel.count()) {
    await expect(accountPanel).toHaveCSS('opacity', '1');
  }
}

export async function focusTyping(page: Page) {
  const input = page.getByRole("textbox", {
    name: "Typing input",
    exact: true,
  });
  await expect(input).toBeVisible();
  await expect(input).toBeEnabled();
  // Test setup targets the stable native input. Pointer activation is tested
  // independently by the explicit touch and Continue typing cases.
  if (!(await input.evaluate(element => element === document.activeElement))) {
    await input.focus();
  }
  await expect(input).toBeFocused();
  return input;
}
/** On a phone the settings wait behind one button; wider screens show them at once. */
export async function openTestSettings(page: Page) {
  // The opening film may still be on. Like a click, this waits for as long as the test may take.
  await page.getByRole("region", { name: "Test configuration" }).waitFor();
  const button = page.locator(".test-toolbar-toggle");
  if ((await button.isVisible()) && (await button.getAttribute("aria-expanded")) !== "true") {
    await button.click();
    // The language names need letters that no text showed before. Their font may only start to load a frame later.
    await page.evaluate(async () => {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      while ([...document.fonts].some(font => font.status === "loading")) await new Promise(resolve => setTimeout(resolve, 20));
    });
  }
}
/** Reaching a button lower on a phone can start a smooth scroll that goes on after the click. */
async function settleScroll(page: Page) {
  await page.evaluate(async () => {
    for (let still = 0, last = scrollY; still < 12; last = scrollY) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      still = scrollY === last ? still + 1 : 0;
    }
  });
}
export async function customPractice(page: Page, passage: string) {
  await page.goto("/");
  await openTestSettings(page);
  await page
    .getByRole("group", { name: "Test mode", exact: true })
    .getByRole("button", { name: "Custom", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Custom practice passage", exact: true })
    .fill(passage);
  await page
    .getByRole("button", { name: "Start private practice", exact: true })
    .click();
  const input = await focusTyping(page);
  await settleScroll(page);
  return input;
}
/** Everything beyond speed, accuracy and keys to practise waits behind one button on the results. */
export async function openResultDetails(page: Page) {
  const button = page.getByRole("button", { name: /^(More|Hide) details$/ });
  await expect(button).toBeVisible();
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
}
export async function exportedResult(page: Page): Promise<SessionResult> {
  await openResultDetails(page);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON", exact: true }).click();
  const download = await downloadEvent;
  const path = await download.path();
  expect(path).not.toBeNull();
  return JSON.parse(await readFile(path!, "utf8")) as SessionResult;
}
export async function completeCorrectedCat(page: Page) {
  const input = await customPractice(page, "cat");
  await input.pressSequentially("cx", { delay: 70 });
  await input.press("Backspace");
  await input.pressSequentially("at", { delay: 70 });
  await expect(
    page.getByRole("region", { name: "Session results", exact: true }),
  ).toBeVisible();
}
