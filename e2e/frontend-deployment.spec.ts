import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { startFrontendStaticServer } from "./frontend-static-server";
import { exportedResult, focusTyping } from "./helpers";
import { GAMES } from "../src/arcade/catalog";

const outputs = (process.env.SPAROWTYPE_STATIC_OUTPUTS || "")
  .split(",")
  .filter(Boolean);
test.skip(
  outputs.length === 0,
  "Run npm run test:frontend after building the dedicated static artifacts.",
);

for (const directory of outputs)
  test.describe(directory, () => {
    let server: Awaited<ReturnType<typeof startFrontendStaticServer>>;
    const errors: string[] = [],
      requests: string[] = [];
    const goto = (page: Page, route = "") =>
      page.goto(new URL(route, server.baseURL).href);
    test.beforeEach(async ({ page }) => {
      server = await startFrontendStaticServer(directory);
      errors.length = requests.length = 0;
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("request", (request) => requests.push(request.url()));
      await page.addInitScript(() =>
        localStorage.setItem("sparowtype.opening-animation.enabled", "false"),
      );
    });
    test.afterEach(async ({ page }, info) => {
      await server.stop();
      await info.attach("static-network-ledger", {
        body: JSON.stringify(
          { deployment: server.deployment, requests: server.requests, errors, finalPath: new URL(page.url()).pathname },
          null,
          2,
        ),
        contentType: "application/json",
      });
      expect(errors).toEqual([]);
      const base = new URL(server.baseURL);
      expect(
        requests.filter((value) => {
          const url = new URL(value);
          return (
            ["http:", "https:"].includes(url.protocol) &&
            // The pages carry the ad script of the site on purpose.
            url.hostname !== "pagead2.googlesyndication.com" &&
            (url.origin !== base.origin ||
              !url.pathname.startsWith(base.pathname) ||
              /^\/(?:api|auth\/v1|rest\/v1|functions\/v1)(?:\/|$)/.test(
                url.pathname.slice(base.pathname.length - 1),
              ))
          );
        }),
      ).toEqual([]);
    });

    test("real nested route files, fonts, manifest, metadata and unknown HTTP404", async ({
      page,
      request,
    }) => {
      for (const route of [
        "",
        "learn",
        "lessons",
        "games",
        "stats",
        "settings",
        "keyboard-lab",
        "privacy",
      ]) {
        const response = await goto(page, route);
        expect(response?.status()).toBe(200);
        await expect(page.locator("#main-content")).toBeVisible();
        expect(
          new URL(page.url()).pathname.startsWith(server.deployment.base),
        ).toBe(true);
        await page.reload();
        await expect(page.locator("#main-content")).toBeVisible();
      }
      const manifest = await request.get(
        new URL("site.webmanifest", server.baseURL).href,
      );
      const data = await manifest.json();
      expect(data).toMatchObject({
        scope: server.deployment.base,
        start_url: server.deployment.base,
        id: server.deployment.base,
      });
      expect(
        data.icons.every((icon: { src: string }) =>
          icon.src.startsWith(server.deployment.base),
        ),
      ).toBe(true);
      await expect
        .poll(() => page.evaluate(() => [...document.fonts].some(font => font.family.replaceAll('"', '').replaceAll("'", '') === "Chakra Petch" && font.status === "loaded")))
        .toBe(true);
      const origin = new URL(server.deployment.siteUrl || server.baseURL).origin;
      const slash = server.deployment.target === "github-pages" ? "/" : "";
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}${server.deployment.base}privacy${slash}`);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", `${origin}${server.deployment.base}og-sparowtyping.png`);
      const unknown = await request.get(
        new URL("does-not-exist", server.baseURL).href,
      );
      expect(unknown.status()).toBe(404);
      expect(await unknown.text()).toContain("noindex,nofollow");
      expect(
        server.requests.filter(
          (record) =>
            record.status >= 400 &&
            record.path !== new URL(unknown.url()).pathname,
        ),
      ).toEqual([]);
    });

    test("sign-in is unavailable honestly while bot practice starts", async ({
      page,
    }) => {
      await goto(page, "auth");
      await expect(
        page.getByText(
          "Account services are unavailable. Guest practice and local history are ready.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sign In", exact: true }),
      ).toBeDisabled();
      await goto(page, "race");
      await page
        .getByRole("button", { name: "Start bot practice", exact: true })
        .click();
      await expect(
        page.getByRole("textbox", { name: "Typing input", exact: true }),
      ).toBeVisible();
    });

    test("guest correction evidence saves, exports and appears in local history", async ({
      page,
    }) => {
      await goto(page);
      await page
        .getByRole("group", { name: "Test mode", exact: true })
        .getByRole("button", { name: "Custom", exact: true })
        .click();
      await page
        .getByRole("textbox", { name: "Custom practice passage", exact: true })
        .fill("cat");
      await page
        .getByRole("button", { name: "Start private practice", exact: true })
        .click();
      const input = await focusTyping(page);
      await input.pressSequentially("cx", { delay: 65 });
      await input.press("Backspace");
      await input.pressSequentially("at", { delay: 65 });
      await expect(
        page.getByRole("region", { name: "Session results", exact: true }),
      ).toBeVisible();
      const result = await exportedResult(page);
      expect(result.finalText).toBe("cat");
      expect(result.metrics.inputAccuracy).toBe(75);
      await expect(
        page.getByText(/saved on this device/i).first(),
      ).toBeVisible();
      await goto(page, "stats");
      await expect(
        page.getByRole("row").filter({ hasText: "custom" }).getByRole("cell", { name: "75.0%", exact: true }),
      ).toBeVisible();
      await goto(page, "settings");
      const pending = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Save all my data as a file", exact: true })
        .click();
      const download = await pending;
      const data = JSON.parse(await readFile((await download.path())!, "utf8"));
      expect(data.sessions).toHaveLength(1);
      expect(data.sessions[0].summary.accuracy).toBe(75);
      const language = page.getByRole("combobox", {
        name: "Practice language",
        exact: true,
      });
      await language.selectOption("es");
      await page.reload();
      await expect(language).toHaveValue("es");
    });

    test("a finished Hindi exam gives a certificate without a server", async ({ page }) => {
      await goto(page, "hindi-typing-certificate");
      await page.evaluate(() => new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("sparowtype-hindi", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("results", { keyPath: "id" }).createIndex("at", "at");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const change = request.result.transaction("results", "readwrite");
          change.objectStore("results").put({
            id: "exam-1", at: Date.now(), presetId: "custom", layoutId: "inscript", passageId: "p1", durationSeconds: 600,
            netWpm: 32, grossWpm: 35, accuracy: 95, errorPercent: 5, kdph: 9000, fullMistakes: 3, halfMistakes: 2, typedWords: 320, passed: true,
          });
          change.oncomplete = () => { request.result.close(); resolve(); };
          change.onerror = () => reject(change.error);
        };
      }));
      await goto(page, "hindi-typing-certificate?result=exam-1");
      await page.getByRole("textbox", { name: "Full name", exact: true }).fill("Asha Patel");
      await page.getByRole("button", { name: "Make my certificate", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Your certificate is ready", exact: true })).toBeVisible();
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: /PDF/ }).click();
      expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
    });

    test("a structured lesson saves local checkpoint evidence", async ({
      page,
    }) => {
      await goto(page, "lessons?lesson=home-anchors");
      await page
        .getByRole("button", { name: "Start lesson", exact: true })
        .click();
      const text = await page.getByTestId("typing-target").innerText();
      await (await focusTyping(page)).pressSequentially(text, { delay: 65 });
      await expect(
        page.getByRole("region", { name: "Course lesson result", exact: true }),
      ).toBeVisible();
      await expect(page.locator(".course-save-status")).toContainText(
        "Saved on this device only.",
      );
      await expect(
        page.getByRole("heading", { name: "Checkpoint earned.", exact: true }),
      ).toBeVisible();
    });

    test("all game deep links reload under the deployment base and save a local best", async ({ page }) => {
      test.setTimeout(90_000);
      for (const game of GAMES) {
        const response = await goto(page, `games/${game.id}`);
        expect(response?.status()).toBe(200);
        await expect(page.getByRole("heading", { name: game.name, exact: true, level: 1 })).toBeVisible();
        expect(new URL(page.url()).pathname.replace(/\/$/, "")).toBe(`${server.deployment.base}games/${game.id}`);
        expect((await page.reload())?.status()).toBe(200);
        await expect(page.getByRole("heading", { name: game.name, exact: true, level: 1 })).toBeVisible();
      }
      await goto(page, "games");
      for (const game of GAMES) await expect(page.locator(`[data-game-link="${game.id}"]`)).toHaveAttribute("href", `${server.deployment.base}games/${game.id}`);
      expect(server.requests.filter(record => record.status >= 400)).toEqual([]);
    });

    test("new guest tools persist locally while pages for playing other people lead to what works here", async ({ page }, info) => {
      const direct = async (route: string) => {
        expect((await goto(page, route))?.status()).toBe(200);
        expect(new URL(page.url()).pathname.replace(/\/$/, "")).toBe(`${server.deployment.base}${route}`);
        expect((await page.reload())?.status()).toBe(200);
        await expect(page.locator("main#main-content")).toBeVisible();
      };
      await direct("studio");
      await expect(page.getByRole("heading", { name: "Practice studio", exact: true })).toBeVisible();
      const appearance = page.getByRole("group", { name: "Keyboard appearance", exact: true });
      await appearance.getByRole("button", { name: "Outline", exact: true }).click();
      await page.reload();
      await expect(appearance.getByRole("button", { name: "Outline", exact: true })).toHaveAttribute("aria-pressed", "true");
      await direct("progression");
      await expect(page.getByRole("heading", { name: /^Level \d+ / })).toBeVisible();
      await expect(page.getByText("On this device · unverified", { exact: true })).toBeVisible();
      const progressionDownload = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export reward receipts", exact: true }).click();
      const progressionFile = await (await progressionDownload).path(); expect(progressionFile).not.toBeNull();
      const progression = JSON.parse(await readFile(progressionFile!, "utf8"));
      expect(progression.ownerId).toBe("guest"); expect(progression.verification).toBe("local");
      await direct("classroom");
      await expect(page.getByRole("heading", { name: "Classroom lite", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Server classroom", exact: true })).toHaveCount(0);
      await page.getByRole("textbox", { name: "Classroom title", exact: true }).fill("Static guest practice");
      await page.getByRole("button", { name: "Create device-only classroom", exact: true }).click();
      const code = await page.getByRole("region", { name: "New private class code", exact: true }).locator("code").innerText();
      await page.getByRole("button", { name: "Hide code", exact: true }).click();
      await page.getByText("Add a manually reported alias", { exact: true }).click();
      await page.getByRole("textbox", { name: "Student alias, without an email", exact: true }).fill("Learner-static");
      await page.getByRole("button", { name: "Add unverified manual report", exact: true }).click();
      await page.reload();
      const classroom = page.getByRole("region", { name: "Classroom Static guest practice", exact: true });
      await expect(classroom.getByRole("rowheader", { name: "Learner-static", exact: true })).toBeVisible();
      const classroomDownload = page.waitForEvent("download");
      await classroom.getByRole("button", { name: "Export aggregates", exact: true }).click();
      const classroomFile = await (await classroomDownload).path(); expect(classroomFile).not.toBeNull();
      const classroomText = await readFile(classroomFile!, "utf8"), aggregate = JSON.parse(classroomText);
      expect(classroomText).not.toContain(code); expect(aggregate.source).toBe("device-only-manual-unverified");
      expect(aggregate.members).toHaveLength(1); expect(aggregate.members[0]).toMatchObject({ alias: "Learner-static", verification: "manual-unverified", insertionAttempts: 100, correctAttempts: 98 });
      // Nobody can meet other people without the server, so old links open the nearest thing that works.
      for (const [route, target] of [["friends", "race"], ["arena", "race"], ["ranked", "race"], ["race/ABCDEF", "race"], ["leaderboard", "stats"]]) {
        await goto(page, route);
        await expect(page).toHaveURL(new RegExp(`${server.deployment.base}${target}$`));
      }
      await goto(page, "race");
      await expect(page.getByRole("heading", { name: "Typing race", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Start bot practice", exact: true })).toBeVisible();
      await expect(page.locator("body")).not.toContainText(/require a server|frontend-only|unavailable in this installation/i);
      await expect(page.getByRole("link", { name: "Rankings", exact: true })).toHaveCount(0);
      // A room code has no file of its own: the host answers 404 with the app, which then opens the race page.
      expect(server.requests.filter(record => record.status >= 400 && !record.path.endsWith("/race/ABCDEF"))).toEqual([]);
      await info.attach("static-new-tool-boundaries", { contentType: "application/json", body: JSON.stringify({ deployment: server.deployment, mockedApis: false, studioOutlinePersisted: true, progressionOwner: progression.ownerId, progressionVerification: progression.verification, classroomSource: aggregate.source, manualRows: aggregate.members.length, friendsAndArena: "Backend unavailable; these addresses open the bot race." }, null, 2) });
    });

    test("a page whose connection is closed while it loads comes back by itself", async ({ page, browser }) => {
      test.setTimeout(60_000);
      await goto(page, "learn");
      await expect(page.locator("#main-content")).toBeVisible();
      // Every new script is refused for a moment, as when a server closes the connection after a quick change of pages.
      let refuse = true, refused = 0;
      const context = await browser.newContext({ serviceWorkers: "block" });
      try {
        const other = await context.newPage();
        await other.addInitScript(() => localStorage.setItem("sparowtype.opening-animation.enabled", "false"));
        await other.route("**/assets/*.js", (route) => { if (!refuse) return route.continue(); refused++; return route.abort("connectionclosed"); });
        setTimeout(() => { refuse = false; }, 1500);
        await other.goto(new URL("learn", server.baseURL).href);
        await expect(other.locator("#main-content")).toBeVisible({ timeout: 20_000 });
        expect(refused).toBeGreaterThan(0);
      } finally { await context.close(); }
    });

    test("a completed public download reopens the game and local pages during a real origin outage", async ({
      page,
      context,
    }) => {
      test.setTimeout(60_000);
      await goto(page, "offline");
      await expect(page.getByText(/Public download: available/)).toBeVisible({
        timeout: 30_000,
      });
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller)
          await new Promise<void>((resolve) =>
            navigator.serviceWorker.addEventListener(
              "controllerchange",
              () => resolve(),
              { once: true },
            ),
          );
      });
      const registration = await page.evaluate(
        async () => (await navigator.serviceWorker.ready).scope,
      );
      expect(registration).toBe(server.baseURL);
      await server.stop();
      await context.setOffline(true);
      await goto(page, "games");
      await expect(page.getByRole("heading", { name: "Typing games", level: 1 })).toBeVisible();
      await goto(page, "games/high-wire");
      await page.getByTestId("game-start").click();
      for (let index = 0; index < 12; index++) {
        const key = await page.evaluate(() => (window as unknown as { __sparowGame?: { game: { demoKey(): string | null } } }).__sparowGame?.game.demoKey() ?? null);
        if (key) await page.keyboard.type(key);
      }
      await expect.poll(async () => Number((await page.getByTestId("game-score").textContent())!.replace(/,/g, ""))).toBeGreaterThan(0);
      for (const route of ["learn", "lessons", "stats", "settings"]) {
        await goto(page, route);
        await expect(page.locator("#main-content")).toBeVisible();
      }
    });
  });
