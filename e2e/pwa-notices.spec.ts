import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("sparowtype.opening-animation.enabled", "false");
    // Controlled lifecycle events exercise banner ownership without requesting
    // native installation or replacing public files in this browser context.
    const installer = Object.assign(new EventTarget(), { state: "installing" });
    const registration = Object.assign(new EventTarget(), {
      installing: installer,
      waiting: null as null | { postMessage: (message: { type: string }, ports: MessagePort[]) => void },
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: Object.assign(new EventTarget(), {
        controller: {},
        register: async () => registration,
      }),
    });
    window.addEventListener("sparowtype:test-install-offer", () => {
      const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => undefined,
        userChoice: Promise.resolve({ outcome: "dismissed" }),
      });
      window.dispatchEvent(offer);
    });
    window.addEventListener("sparowtype:test-update-ready", () => {
      registration.waiting = {
        postMessage: (message, [port]) => port.postMessage({ type: message.type, ready: true }),
      };
      installer.state = "installed";
      installer.dispatchEvent(new Event("statechange"));
    });
  });
});

test("install offers and app updates show no banner, offline information still does", async ({ page }) => {
  await page.goto("/offline", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Public download: preparing", { exact: false })).toBeVisible();
  const availability = page.getByRole("complementary", { name: "App availability", exact: true });
  await page.evaluate(() => window.dispatchEvent(new Event("sparowtype:test-install-offer")));
  // Installing stays available on the offline page itself, never as a site-wide banner.
  await expect(page.getByRole("button", { name: "Install app", exact: true })).toBeVisible();
  await expect(availability).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("sparowtype:test-update-ready")));
  await expect(page.getByRole("status").filter({ hasText: "Public app files are available" })).toBeVisible();
  await expect(availability).toBeHidden();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    window.dispatchEvent(new Event("offline"));
  });
  await expect(availability.getByRole("link", { name: "Offline information", exact: true })).toBeVisible();
});
