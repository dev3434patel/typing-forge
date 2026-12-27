import { expect, test, type Page } from "@playwright/test";
import { waitForLayoutFonts } from "./layout-fonts";

const INTRO_PREFERENCE_KEY = "sparowtype.opening-animation.enabled";
// Keep the existing owner-scoped key: the rebrand must retain stored choices.
const GUEST_PREFERENCES_KEY = "typingforge:v3:guest:preferences";

test.beforeEach(async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, "false");
  }, INTRO_PREFERENCE_KEY);
});

async function expectMainTheme(page: Page, theme: "dark" | "light") {
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    `sparow-${theme}`,
  );
  await expect(
    page.getByRole("button", {
      name:
        theme === "light" ? "Switch to dark theme" : "Switch to light theme",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page
      .locator("html")
      .evaluate((element) => getComputedStyle(element).colorScheme),
  ).toBe(theme);
}

test("SparowTyping identity and the header theme choice persist across reload", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const home = page.getByRole("link", { name: "SparowTyping home", exact: true });
  await expect(home).toBeVisible();
  // The SparowTech sparrow stands in front of the name, in the company's two blues on a light page.
  const logo = home.locator(".brand-wordmark");
  await expect(logo.locator("svg")).toHaveCount(2);
  const name = logo.locator(".brand-name");
  await expect(name).toHaveAttribute("aria-label", "SparowTyping");
  await expect(name.locator("path").first()).toHaveCSS("fill", "rgb(43, 170, 226)");
  await expect(name.locator("path").last()).toHaveCSS("fill", "rgb(40, 56, 149)");
  await expect(page).toHaveTitle(
    "Free typing test online: check your WPM and accuracy · SparowTyping",
  );
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/sparowtyping.svg",
  );
  const iconResponse = await page.request.get("/sparowtyping.svg");
  expect(iconResponse.ok()).toBe(true);
  const icon = await page.evaluate(
    (source) => {
      const document = new DOMParser().parseFromString(source, "image/svg+xml");
      return {
        texts: document.querySelectorAll("text").length,
        fills: Array.from(document.querySelectorAll("path")).map((node) =>
          node.getAttribute("fill"),
        ),
      };
    },
    await iconResponse.text(),
  );
  // The SparowTech sparrow: four shapes in the two company blues, no letter.
  expect(icon).toEqual({
    texts: 0,
    fills: ["#2BAAE2", "#2BAAE2", "#283895", "#283895"],
  });
  await expect(page.getByTestId("opening-experience")).toHaveCount(0);

  // Light by default; the device setting does not decide.
  await expectMainTheme(page, "light");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expectMainTheme(page, "light");
  await expect(page).toHaveTitle(
    "Free typing test online: check your WPM and accuracy · SparowTyping",
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#F4F6FA",
  );

  await page
    .getByRole("button", { name: "Switch to dark theme", exact: true })
    .click();
  await page.reload({ waitUntil: "domcontentloaded" });
  // Known before the app has loaded, so nobody sees a light flash.
  await expect(page.locator("html")).toHaveAttribute("data-start", "dark");
  await expectMainTheme(page, "dark");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#0F1218",
  );
  const input = page.getByRole("textbox", {
    name: "Typing input",
    exact: true,
  });
  await input.focus();
  await input.pressSequentially("a");
  await expect(page.locator("html")).toHaveClass(/forge-focused/);
  for (const selector of ["header", "footer", ".typing-controls"]) {
    await expect(page.locator(selector).first()).toHaveCSS("opacity", "1");
  }
});

test("legacy light preferences migrate without resetting language, layout or text size", async ({
  page,
}) => {
  await page.addInitScript((key) => {
    // Seed only the first load; a later reload must read the real saved update.
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 3,
          values: {
            theme: "forge-light",
            language: "es",
            fontSize: 32,
            layout: "dvorak",
          },
          pending: {},
          cloudVersion: 0,
          updatedAt: 100,
        }),
      );
  }, GUEST_PREFERENCES_KEY);
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", {
      name: "Your practice, your space.",
      exact: true,
    }),
  ).toBeVisible();
  await expectMainTheme(page, "light");
  await expect(
    page.getByRole("button", { name: /Sparow light$/ }),
  ).toHaveAttribute("aria-pressed", "true");
  const language = page.getByRole("combobox", {
    name: "Practice language",
    exact: true,
  });
  const layout = page.getByRole("combobox", {
    name: "Keyboard layout",
    exact: true,
  });
  const textSize = page.getByRole("slider", { name: "Text size", exact: true });
  await expect(language).toHaveValue("es");
  await expect(layout).toHaveValue("dvorak");
  await expect(textSize).toHaveValue("32");

  await page
    .getByRole("button", { name: "Switch to dark theme", exact: true })
    .click();
  await expectMainTheme(page, "dark");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expectMainTheme(page, "dark");
  await expect(language).toHaveValue("es");
  await expect(layout).toHaveValue("dvorak");
  await expect(textSize).toHaveValue("32");
  await expect
    .poll(() =>
      page.evaluate((key) => {
        return JSON.parse(localStorage.getItem(key) || "null")?.values;
      }, GUEST_PREFERENCES_KEY),
    )
    .toMatchObject({
      theme: "sparow-dark",
      language: "es",
      fontSize: 32,
      layout: "dvorak",
    });
});

test("light and dark headers keep every control separate at mobile, tablet and desktop widths", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  const header = page.getByRole("banner");
  await expect(
    header.getByRole("link", { name: "SparowTyping home", exact: true }),
  ).toBeVisible();
  await waitForLayoutFonts(page);
  for (const width of [320, 390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["dark", "light"] as const) {
      await test.step(`${width}px · ${theme}`, async () => {
        if (
          (await page.locator("html").getAttribute("data-theme")) !==
          `sparow-${theme}`
        ) {
          await header
            .getByRole("button", {
              name:
                theme === "dark"
                  ? "Switch to dark theme"
                  : "Switch to light theme",
              exact: true,
            })
            .click();
        }
        await expectMainTheme(page, theme);
        const dimensions = await header
          .locator(":scope > div")
          .first()
          .evaluate((row) => {
            const viewport = document.documentElement.clientWidth;
            const controls = Array.from(row.querySelectorAll("a, button"))
              .map((element) => ({
                label:
                  element.getAttribute("aria-label") ||
                  element.textContent?.trim() ||
                  element.tagName,
                rect: element.getBoundingClientRect(),
              }))
              .filter(({ rect }) => rect.width > 0 && rect.height > 0);
            const overlaps: string[] = [];
            for (let first = 0; first < controls.length; first++) {
              for (let second = first + 1; second < controls.length; second++) {
                const a = controls[first],
                  b = controls[second];
                const overlapX =
                  Math.min(a.rect.right, b.rect.right) -
                  Math.max(a.rect.left, b.rect.left);
                const overlapY =
                  Math.min(a.rect.bottom, b.rect.bottom) -
                  Math.max(a.rect.top, b.rect.top);
                if (overlapX > 0.5 && overlapY > 0.5)
                  overlaps.push(`${a.label} / ${b.label}`);
              }
            }
            return {
              viewport,
              document: document.documentElement.scrollWidth,
              rowWidth: row.clientWidth,
              rowScroll: row.scrollWidth,
              outside: controls
                .filter(
                  ({ rect }) => rect.left < -1 || rect.right > viewport + 1,
                )
                .map(({ label }) => label),
              overlaps,
            };
          });
        expect(dimensions.document).toBeLessThanOrEqual(
          dimensions.viewport + 1,
        );
        expect(dimensions.rowScroll).toBeLessThanOrEqual(
          dimensions.rowWidth + 1,
        );
        expect(dimensions.outside).toEqual([]);
        expect(dimensions.overlaps).toEqual([]);
        const toggle = header.getByRole("button", {
          name:
            theme === "light"
              ? "Switch to dark theme"
              : "Switch to light theme",
          exact: true,
        });
        const bounds = await toggle.boundingBox();
        expect(bounds).not.toBeNull();
        // WebKit's Windows scaling can report a CSS 44px box as 43.99px.
        expect(Math.round(bounds!.width)).toBeGreaterThanOrEqual(44);
        expect(Math.round(bounds!.height)).toBeGreaterThanOrEqual(44);
      });
    }
  }
});

test("a page changed by Google Translate keeps working", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  await expectMainTheme(page, "light");
  // What Translate does: every text node makes room for a <font> element.
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const text of texts) {
      if (!text.data.trim() || text.parentElement?.closest("script,style,textarea")) continue;
      const font = document.createElement("font");
      font.textContent = text.data;
      text.replaceWith(font);
    }
  });
  await page.getByRole("link", { name: "SparowTyping home", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Typing input", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
