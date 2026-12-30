import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { START_THEME_KEY } from "@/lib/themes";

const script = readFileSync("public/theme.js", "utf8");
const envelope = (theme: string) => JSON.stringify({ schemaVersion: 3, values: { theme } });

/** Runs public/theme.js as the page does and returns the theme it starts with. */
function startWith(stored: Record<string, string>) {
  const dataset: Record<string, string> = {};
  const document = {
    documentElement: { dataset },
    currentScript: { src: "https://sparowtyping.com/theme.js" },
  };
  const location = { origin: "https://sparowtyping.com", pathname: "/settings" };
  const localStorage = {
    length: Object.keys(stored).length,
    key: (index: number) => Object.keys(stored)[index] ?? null,
    getItem: (key: string) => stored[key] ?? null,
  };
  new Function("document", "location", "localStorage", "addEventListener", script)(document, location, localStorage, () => {});
  return dataset.start ?? "light";
}

describe("theme before the first paint", () => {
  it("starts light on a first visit", () => {
    expect(startWith({})).toBe("light");
  });

  it("follows the theme that was showing last", () => {
    expect(startWith({ [START_THEME_KEY]: "dark" })).toBe("dark");
    expect(
      startWith({ [START_THEME_KEY]: "light", "typingforge:v3:guest:preferences": envelope("sparow-dark") }),
    ).toBe("light");
  });

  it("does not take the dark theme of an account that is signed out", () => {
    expect(
      startWith({
        "typingforge:v3:some-account:preferences": envelope("sparow-dark"),
        "typingforge:v3:guest:preferences": envelope("sparow-light"),
      }),
    ).toBe("light");
  });

  it("keeps a dark choice saved by an earlier version", () => {
    expect(startWith({ "typingforge:v3:guest:preferences": envelope("sparow-dark") })).toBe("dark");
  });
});
