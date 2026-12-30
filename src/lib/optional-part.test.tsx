import { Suspense } from "react";
import { renderToReadableStream } from "react-dom/server.browser";
import { expect, it } from "vitest";
import { assetName, chunkName } from "../../build/file-names";
import { optionalPart, orNothing } from "./optional-part";

const blocked = () => Promise.reject(new TypeError("Failed to fetch dynamically imported module: /assets/adsense-loader-1.js"));

it("gives the part when it comes and nothing when it does not", async () => {
  const Part = () => null;
  expect((await orNothing(async () => ({ default: Part }))).default).toBe(Part);
  expect(((await orNothing<() => unknown>(blocked)).default)()).toBeNull();
});

it("leaves the page as it is when an ad filter blocks a file", async () => {
  const Ads = optionalPart<() => null>(blocked), lost: unknown[] = [];
  const page = await renderToReadableStream(<main>Typing test<Suspense fallback={<i>room for the ad</i>}><Ads /></Suspense></main>, { onError: (e) => { lost.push(e); } });
  await page.allReady;
  const html = await new Response(page).text();
  expect(lost).toEqual([]);
  expect(html).toContain("Typing test");
  expect(html).not.toContain("room for the ad");
});

it("gives files that a page needs no name that a cookie filter blocks", () => {
  expect(chunkName({ name: "cookies" })).toBe("assets/choices-[hash].js");
  expect(chunkName({ name: "cookie-items" })).toBe("assets/choices-[hash].js");
  expect(assetName({ names: ["cookies.css"] })).toBe("assets/choices-[hash][extname]");
  expect(chunkName({ name: "Stats" })).toBe("assets/[name]-[hash].js");
  expect(assetName({ names: ["ads.css"] })).toBe("assets/[name]-[hash][extname]");
});

it("no page or app code imports the ad script directly", () => {
  const code = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
  const users = Object.keys(code).filter((file) => !/\.test\.|\/ads\//.test(file) && /from\s+["'][^"']*(adsense-loader|components\/ads\/(AdLayer|AdSlot))["']/.test(code[file]));
  expect(users).toEqual([]);
});
