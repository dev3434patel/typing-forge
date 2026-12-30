import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { calmKeys } from "./calm-keys";

let now = 0;
const keys = new Map<string, Set<(event: unknown) => void>>();
const press = (key: string, more = {}) => {
  let open = true;
  const event = { type: "keydown", key, ctrlKey: false, metaKey: false, altKey: false, preventDefault() { open = false; }, stopImmediatePropagation() {}, ...more };
  for (const act of [...(keys.get("keydown") ?? [])]) act(event);
  return open;
};
beforeEach(() => {
  now += 60_000;
  keys.clear();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("window", {
    addEventListener: (type: string, act: (event: unknown) => void) => { keys.set(type, (keys.get(type) ?? new Set()).add(act)); },
    removeEventListener: (type: string, act: (event: unknown) => void) => { keys.get(type)?.delete(act); },
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("holds letters and the space bar for two seconds after the end, and lets them through afterwards", () => {
  expect(press(" ")).toBe(true);
  calmKeys();
  now += 100;
  expect([press("a"), press(" "), press("क")]).toEqual([false, false, false]);
  expect([press("Escape"), press("ArrowDown"), press("c", { ctrlKey: true })]).toEqual([true, true, true]);
  now += 2000;
  expect(press(" ")).toBe(true);
  expect(keys.get("keydown")!.size).toBe(0);
});
it("waits for a typist who has not looked up yet, but not for ever", () => {
  calmKeys();
  const seen: boolean[] = [];
  for (let i = 0; i < 40; i += 1) { now += 200; seen.push(press("a")); }
  expect(seen.indexOf(true)).toBe(30);
});
it("lets the next test start at once with Tab and Enter", () => {
  calmKeys();
  expect([press("Enter"), press("a")]).toEqual([true, true]);
});
it("stays when the Enter that ended the test is let go or held", () => {
  calmKeys();
  for (const act of [...keys.get("keyup")!]) act({ type: "keyup", key: "Enter" });
  press("Enter", { repeat: true });
  expect(press(" ")).toBe(false);
});
it("ends at once for somebody who clicks into a field", () => {
  calmKeys();
  for (const act of [...keys.get("pointerdown")!]) act({});
  expect(press("a")).toBe(true);
});
