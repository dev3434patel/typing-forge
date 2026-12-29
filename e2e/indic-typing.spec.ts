import { expect, test, type Page } from "@playwright/test";
import { axeSource } from "./axe";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
});

const typingArea = (page: Page) => page.getByRole("textbox", { name: /Typing area/ });

/** Opens a Hindi test page, starts the test and skips the one-word layout check. */
async function startHindiTest(page: Page, path: string) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start test/ }).click();
  const skip = page.getByRole("button", { name: "Skip the check" });
  const box = typingArea(page);
  await skip.click();
  // The panel is still scrolling into place when it opens, and a click can miss the moving button.
  await expect(async () => {
    if (await skip.isVisible()) await skip.click({ timeout: 1000 });
    await expect(box).toBeFocused({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  return box;
}

async function press(page: Page, keys: string[]) {
  for (const key of keys) await page.keyboard.press(key);
}

test("the layout check confirms Remington GAIL and the console types in typewriter order", async ({ page }) => {
  await page.goto("/remington-gail-typing-test", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start test/ }).click();
  await expect(page.getByRole("heading", { name: "Quick layout check" })).toBeVisible();
  // f d r k c = कि ता ब: the short i is typed before its consonant.
  await press(page, ["KeyF", "KeyD", "KeyR", "KeyK", "KeyC"]);
  await expect(page.getByText("Your keys match this layout.")).toBeVisible();
  await page.getByRole("button", { name: "Continue to the test" }).click();
  const box = typingArea(page);
  // The area takes the focus once it is on screen; keys before that go nowhere.
  await expect(box).toBeFocused();
  await press(page, ["KeyF", "KeyD", "KeyR", "KeyK", "KeyC", "Space"]);
  await expect(box).toContainText("किताब");
  // d e Shift+Z = कर्म: the reph is typed after its consonant.
  await press(page, ["KeyD", "KeyE", "Shift+KeyZ"]);
  await expect(box).toContainText("कर्म");
});

test("the layout check spots InScript keys on a Remington test", async ({ page }) => {
  await page.goto("/remington-gail-typing-test", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Start test/ }).click();
  // InScript: k f l e y = क ि त ा ब
  await press(page, ["KeyK", "KeyF", "KeyL", "KeyE", "KeyY"]);
  await expect(page.getByText("Those keys type this word on a different layout:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch to it" })).toBeVisible();
});

test("Kruti Dev types legacy keys and Alt + numpad codes", async ({ page }) => {
  const box = await startHindiTest(page, "/krutidev-typing-test");
  await press(page, ["KeyF", "KeyD", "KeyR", "KeyK", "KeyC", "Space"]);
  await expect(box).toContainText("किताब");
  // Alt 0216 = क्र in Kruti Dev.
  await page.keyboard.down("Alt");
  await press(page, ["Numpad0", "Numpad2", "Numpad1", "Numpad6"]);
  await page.keyboard.up("Alt");
  await press(page, ["KeyE"]);
  await expect(box).toContainText("क्रम");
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

test("RRB NTPC keeps backspace off, like the exam", async ({ page }) => {
  await page.goto("/rrb-ntpc-hindi-typing-test", { waitUntil: "domcontentloaded" });
  const summary = page.getByRole("complementary", { name: "Your test" });
  await expect(summary.getByText("RRB NTPC Hindi typing")).toBeVisible();
  await expect(summary.getByText("Off", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Start test/ }).click();
  await page.getByRole("button", { name: "Skip the check" }).click();
  const box = typingArea(page);
  await press(page, ["KeyD", "Backspace"]);
  await expect(box).toContainText("क");
  await expect(page.getByText("Backspace is switched off for this exam")).toBeVisible();
});

test("pasting into the typing area does nothing", async ({ page }) => {
  const box = await startHindiTest(page, "/hindi-typing-test");
  await page.evaluate(() => {
    const target = document.querySelector('[aria-label^="Typing area"]');
    const data = new DataTransfer();
    data.setData("text/plain", "पेस्ट");
    target?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(box).not.toContainText("पेस्ट");
  await expect(page.getByText("Pasting is not allowed in a typing test.")).toBeVisible();
});

test("a submitted test shows the verdict, the word-by-word check and explanations", async ({ page }) => {
  await startHindiTest(page, "/hindi-typing-test");
  await press(page, ["KeyD", "KeyK", "Space", "KeyD"]);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await page.getByRole("button", { name: "Yes, submit" }).click();
  await expect(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Word-by-word check" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Every mistake, explained" })).toBeVisible();
});

test("the Hindi version of a page is in Hindi and links back to English", async ({ page }) => {
  await page.goto("/hi/cpct-typing-test", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("सीपीसीटी हिंदी टाइपिंग परीक्षा");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
  await page.getByRole("link", { name: /View in English/ }).click();
  await expect(page).toHaveURL(/\/cpct-typing-test$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("the tutor shows the next key and finger", async ({ page }) => {
  await page.goto("/hindi-typing", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/^Next key/)).toBeVisible();
  await expect(page.getByText(/with your .* finger/)).toBeVisible();
  await page.getByRole("tab", { name: "How do I type this?" }).click();
  await expect(page.getByText("Shift + Z").first()).toBeVisible();
});

test("a qualifying result without the certificate service gives an unverified copy", async ({ page }) => {
  await page.goto("/hindi-typing-certificate", { waitUntil: "domcontentloaded" });
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("sparowtype-hindi", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("results", { keyPath: "id" }).createIndex("at", "at");
        request.onsuccess = () => {
          const tx = request.result.transaction("results", "readwrite");
          tx.objectStore("results").put({ id: "e2e", at: Date.now(), presetId: "practice-10", layoutId: "remington-gail", passageId: "adm-001", durationSeconds: 600, netWpm: 31, grossWpm: 33, accuracy: 96, errorPercent: 4, kdph: 9800, fullMistakes: 2, halfMistakes: 1, typedWords: 320, passed: null });
          tx.oncomplete = () => resolve(true);
        };
      }),
  );
  await page.route(/\/api\//, (route) => route.abort());
  await page.goto("/hindi-typing-certificate?result=e2e", { waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "Full name" }).fill("Test Candidate");
  await page.getByRole("button", { name: "Issue a verifiable certificate" }).click();
  await page.getByRole("button", { name: "Get an unverified copy" }).click();
  await expect(page.getByRole("heading", { name: "Unverified copy" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
});

for (const width of [390, 1440]) {
  test(`Hindi test setup, console and result meet automated accessibility rules at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const audit = async () => {
      await page.evaluate(axeSource);
      return page.evaluate(async () => {
        const engine = (window as Window & { axe: typeof import("axe-core") }).axe;
        const report = await engine.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
        return report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target.join(" ")) }));
      });
    };
    await page.goto("/hindi-typing-test", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main#main-content")).toBeVisible();
    await expect(page.getByRole("button", { name: /Start test/ })).toBeEnabled();
    expect(await audit()).toEqual([]);
    await page.getByRole("button", { name: /Start test/ }).click();
    await page.getByRole("button", { name: "Skip the check" }).click();
    await press(page, ["KeyF", "KeyD", "Space", "KeyD"]);
    expect(await audit()).toEqual([]);
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.getByRole("button", { name: "Yes, submit" }).click();
    await expect(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
    expect(await audit()).toEqual([]);
  });
}
