import { expect, test } from "@playwright/test";
import { customPractice, focusTyping } from "./helpers";

// The offline copy would answer the requests that these tests break on purpose.
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("sparowtype.opening-animation.enabled", "false"),
  );
});

test("a result is still in the history after the browser closed the database connection", async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    const connections: IDBDatabase[] = [];
    Object.assign(window, { closeHistory: () => connections.forEach(db => db.close()) });
    IDBFactory.prototype.open = function (name, version) {
      const request = open.call(this, name, version);
      if (name === "typingforge-sessions")
        request.addEventListener("success", () => connections.push(request.result));
      return request;
    };
  });
  const results = page.getByRole("region", { name: "Session results", exact: true });
  const storedTexts = () => page.evaluate(() => new Promise<string[]>(resolve => {
    const request = indexedDB.open("typingforge-sessions");
    request.onsuccess = () => {
      const rows = request.result.transaction("sessions").objectStore("sessions").getAll();
      rows.onsuccess = () => {
        request.result.close();
        resolve((rows.result as { candidate: { finalText: string } }[]).map(row => row.candidate.finalText).sort());
      };
    };
  }));
  await (await customPractice(page, "cat")).pressSequentially("cat");
  await expect(results).toBeVisible();
  await expect.poll(storedTexts).toEqual(["cat"]);
  await page.evaluate(() => (window as unknown as { closeHistory: () => void }).closeHistory());
  await page.getByRole("button", { name: "Next test", exact: true }).click();
  await page.getByRole("textbox", { name: "Custom practice passage", exact: true }).fill("dog");
  await page.getByRole("button", { name: "Start private practice", exact: true }).click();
  await (await focusTyping(page)).pressSequentially("dog");
  await expect(results).toBeVisible();
  await expect.poll(storedTexts).toEqual(["cat", "dog"]);
  await expect(page.getByText("Memory only", { exact: false })).toHaveCount(0);
});

test("a finished test keeps its numbers when the results screen cannot be loaded, and opens it on retry", async ({ page }) => {
  await page.route(/SessionResults/, route => route.abort());
  const input = await customPractice(page, "cat dog");
  await input.pressSequentially("cat dog", { delay: 30 });
  const short = page.getByRole("region", { name: "Short result", exact: true });
  await expect(short).toContainText("words per minute · 100% accuracy");
  await expect(short.getByRole("alert")).toContainText("could not be loaded");
  await page.unroute(/SessionResults/);
  await short.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("region", { name: "Session results", exact: true })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("a restart on the 1-minute page stays there and keeps the keyboard open", async ({ page }) => {
    await page.goto("/1-minute-typing-test");
    const session = page.getByRole("region", { name: "Typing session", exact: true });
    const input = await focusTyping(page);
    await input.pressSequentially("ab");
    const first = await session.getAttribute("data-session-id");
    await page.getByRole("button", { name: "Restart with new text", exact: true }).tap();
    await expect(session).not.toHaveAttribute("data-session-id", first!);
    await expect(page).toHaveURL("/1-minute-typing-test");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(session.locator(".typing-hud")).toContainText("60s");
  });
});

test("the Hindi test says when its passage cannot be loaded, and loads it on retry", async ({ page }) => {
  const passages = /(administrative|legal|general|banking|current-affairs)[.-]/;
  await page.route(passages, route => route.abort());
  await page.goto("/hindi-typing-test");
  const failed = page.getByRole("alert").filter({ hasText: "The passage could not be loaded" });
  const start = page.getByRole("button", { name: "Start test", exact: false });
  await expect(failed).toBeVisible();
  await expect(start).toBeDisabled();
  await page.unroute(passages);
  await failed.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(start).toBeEnabled();
  await expect(failed).toHaveCount(0);
});
