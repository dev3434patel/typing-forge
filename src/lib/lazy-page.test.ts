import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchPage } from "./lazy-page";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  vi.stubGlobal("location", { pathname: "/about" });
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());
const lost = () => Promise.reject(new TypeError("Failed to fetch dynamically imported module"));

it("asks again and opens the page without a reload", async () => {
  const load = vi.fn().mockImplementationOnce(lost).mockResolvedValue("page"), reload = vi.fn();
  expect(await fetchPage(load, reload, [1, 1])).toBe("page");
  expect([load.mock.calls.length, reload.mock.calls.length]).toEqual([2, 0]);
});
it("loads the address anew once, never in a circle", async () => {
  const reload = vi.fn();
  void fetchPage(lost, reload, [1, 1]);
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  await expect(fetchPage(lost, reload, [1, 1])).rejects.toThrow();
  expect(reload).toHaveBeenCalledTimes(1);
});
it("leaves it to the error page without internet", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  const load = vi.fn(lost), reload = vi.fn();
  await expect(fetchPage(load, reload, [1, 1])).rejects.toThrow();
  expect([load.mock.calls.length, reload.mock.calls.length]).toEqual([1, 0]);
});
it("does not reload another page that was opened meanwhile", async () => {
  const reload = vi.fn(), place = { pathname: "/about" };
  vi.stubGlobal("location", place);
  void fetchPage(lost, reload, [1, 1]);
  place.pathname = "/";
  await new Promise((go) => setTimeout(go, 50));
  expect(reload).not.toHaveBeenCalled();
  place.pathname = "/about";
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1), 2000);
});
