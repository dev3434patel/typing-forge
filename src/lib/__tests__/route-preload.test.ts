import { describe, expect, it } from "vitest";
import { preloadLinks } from "../../../scripts/build-offline.mjs";
import seo from "../seo-routes.json";

const files = ["Index", "TimedTest", "AverageTypingSpeed", "Learn", "Lessons", "TouchTyping", "IndicTypingTest", "hindi/HindiTestPage", "hindi/HindiTutorPage", "hindi/HindiChartPage", "hindi/HindiCertificatePage"].map((name) => `src/pages/${name}.tsx`);
const manifest = {
  "index.html": { file: "assets/index.js", css: ["assets/index.css"] },
  _App: { file: "assets/App.js", name: "App", css: ["assets/App.css"], imports: ["index.html", "_shared"] },
  _shared: { file: "assets/shared.js", imports: ["index.html"] },
  ...Object.fromEntries([...files, "src/arcade/ui/GamesHub.tsx"].map((key) => [key, { file: `assets/${key.split("/").at(-1)!.replace(".tsx", ".js")}`, imports: ["_shared"] }])),
};
const scripts = (html: string) => [...html.matchAll(/rel="modulepreload" crossorigin href="([^"]*)"/g)].map((match) => match[1]);

describe("page code asked for together with the document", () => {
  it("names the app, the page and what they share, once each and without the entry", () => {
    const html = preloadLinks(manifest, "/1-minute-typing-test", "/base/");
    expect(scripts(html)).toEqual(["/base/assets/App.js", "/base/assets/shared.js", "/base/assets/TimedTest.js"]);
    expect(html).toContain('rel="preload" as="style" crossorigin href="/base/assets/App.css"');
    expect(html).not.toContain("index.");
  });
  it("gives an English page and its Hindi twin the same code", () => {
    expect(scripts(preloadLinks(manifest, "/hi/hindi-typing"))).toContain("/assets/HindiTutorPage.js");
    expect(preloadLinks(manifest, "/hi/mangal-typing-test")).toBe(preloadLinks(manifest, "/mangal-typing-test"));
    expect(scripts(preloadLinks(manifest, "/mangal-typing-test"))).toContain("/assets/HindiTestPage.js");
  });
  it("asks for the typing page too, behind the opening film", () => {
    const html = preloadLinks(manifest, "/");
    expect(html).toContain('rel="modulepreload" crossorigin fetchpriority="low" href="/assets/Index.js"');
    expect(html).toContain('as="style" crossorigin fetchpriority="low" href="/assets/App.css"');
    expect(preloadLinks(manifest, "/typing-test")).toBe(html);
    expect(preloadLinks(manifest, "/learn")).not.toContain("fetchpriority");
  });
  it("stops the build when a page has moved", () => {
    expect(() => preloadLinks({ "index.html": manifest["index.html"], _App: manifest._App, _shared: manifest._shared }, "/learn")).toThrow("/learn");
  });
  it("gives each timed test its own heading", () => {
    expect(seo.routes["/1-minute-typing-test"].h1).toBe("1 minute typing test");
    expect(seo.routes["/3-minute-typing-test"].h1).toBe("3 minute typing test");
  });
});
