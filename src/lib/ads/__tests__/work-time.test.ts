import { afterEach, beforeEach, expect, it, vi } from "vitest";

const view = { pathname: "/" };
let root: { dataset: Record<string, string> };
let win: EventTarget;
let work: typeof import("../work-time");

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  win = new EventTarget();
  root = { dataset: {} };
  view.pathname = "/";
  vi.stubGlobal("window", win);
  vi.stubGlobal("location", view);
  vi.stubGlobal("document", { documentElement: root });
  work = await import("../work-time");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const send = (type: string) => void win.dispatchEvent(new Event(type));
/** One change every 250 ms. */
const type = (ms: number) => {
  for (let t = 0; t < ms; t += 250) {
    send("input");
    vi.advanceTimersByTime(250);
  }
};
const place = () => {
  const show = vi.fn();
  const leave = vi.fn();
  return { show, leave, stop: work.whileIdle(show, leave) };
};

it("keeps the ad for the first seconds of work and then takes it away", () => {
  const ad = place();
  expect(ad.show).toHaveBeenCalledTimes(1);
  type(3250);
  expect(ad.leave).not.toHaveBeenCalled();
  type(1000);
  expect(ad.leave).toHaveBeenCalledTimes(1);
  expect(root.dataset.working).toBe("");
});

it("takes a single change for no work", () => {
  const ad = place();
  send("input");
  vi.advanceTimersByTime(60_000);
  send("input");
  vi.advanceTimersByTime(60_000);
  expect(ad.leave).not.toHaveBeenCalled();
});

it("never brings an ad back by time alone", () => {
  const ad = place();
  type(5000);
  vi.advanceTimersByTime(3_600_000);
  expect(ad.show).toHaveBeenCalledTimes(1);
  send("wheel");
  vi.advanceTimersByTime(0);
  expect(ad.show).toHaveBeenCalledTimes(2);
});

it("stays away when the visitor scrolls between two entries", () => {
  const ad = place();
  type(5000);
  vi.advanceTimersByTime(5000);
  send("wheel");
  send("pointerdown");
  vi.advanceTimersByTime(60_000);
  expect(ad.show).toHaveBeenCalledTimes(1);
});

it("shows the ad of a result at once and refills the older places after a rest", () => {
  const old = place();
  type(15_000);
  const result = place();
  expect(result.show).not.toHaveBeenCalled();
  send(work.WORK_DONE);
  vi.advanceTimersByTime(0);
  expect(result.show).toHaveBeenCalledTimes(1);
  expect(old.show).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(30_000);
  expect(old.show).toHaveBeenCalledTimes(2);
  expect(root.dataset.working).toBeUndefined();
});

it("ends the work on another page", () => {
  place();
  type(5000);
  view.pathname = "/next";
  expect(place().show).toHaveBeenCalledTimes(1);
  expect(work.atWork()).toBe(false);
});

it("leaves a removed place alone", () => {
  const ad = place();
  ad.stop();
  type(5000);
  expect(ad.leave).not.toHaveBeenCalled();
});
