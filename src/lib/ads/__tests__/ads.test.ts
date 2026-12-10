import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { publisherId, resolveAdsConfig } from "../config";
import { isAdFreeRoute, placementAllowed } from "../placement-policy";
import { createTypingActivity, installTypingActivityTracking, TYPING_BLUR_GRACE_MS, TYPING_IDLE_MS } from "../typing-activity";
import { inlineFrame } from "../../../components/ads/ad-units";
import { adsenseScriptUrl } from "../adsense-loader";
import {
  adsenseClient, adsenseSlots, adsTxt, HEADER_CSP, STRICT_CSP, STRICT_META_CSP,
} from "../../../../build/ads-config.mjs";
import { adsPlugin } from "../../../../build/ads-plugin";

const CLIENT = "ca-pub-1234567890123456";
const root = path.resolve(__dirname, "../../../..");

describe("AdSense configuration", () => {
  it("is fully disabled without a valid publisher ID", () => {
    for (const client of [undefined, "", "pub-1234567890123456", "ca-pub-123", "ca-pub-1234567890123456x"]) {
      const config = resolveAdsConfig({ VITE_ADSENSE_CLIENT: client, VITE_ADSENSE_SLOT_RAIL_LEFT: "1234567890" });
      expect(config.enabled).toBe(false);
      expect(config.client).toBe("");
      expect(config.slots).toEqual({});
    }
  });

  it("keeps only placements with a numeric slot ID", () => {
    const config = resolveAdsConfig({
      VITE_ADSENSE_CLIENT: ` ${CLIENT} `,
      VITE_ADSENSE_SLOT_RAIL_LEFT: "1234567890",
      VITE_ADSENSE_SLOT_RAIL_RIGHT: "not-a-slot",
      VITE_ADSENSE_SLOT_RESULTS: "9876543210",
    });
    expect(config.enabled).toBe(true);
    expect(config.client).toBe(CLIENT);
    expect(config.slots).toEqual({ railLeft: "1234567890", results: "9876543210" });
  });

  it("uses test ads in development and allows an explicit override", () => {
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, DEV: true }).testMode).toBe(true);
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, DEV: false }).testMode).toBe(false);
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, DEV: true, VITE_ADSENSE_TEST_MODE: "false" }).testMode).toBe(false);
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_TEST_MODE: "true" }).testMode).toBe(true);
  });

  it("supports a kill switch and at most one sticky rail", () => {
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_DISABLED: "true" }).enabled).toBe(false);
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_STICKY_RAIL: "right" }).stickyRail).toBe("right");
    expect(resolveAdsConfig({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_STICKY_RAIL: "both" }).stickyRail).toBe("none");
  });

  it("derives the publisher ID and loader URL", () => {
    expect(publisherId(CLIENT)).toBe("pub-1234567890123456");
    expect(adsenseScriptUrl(CLIENT)).toBe(
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456",
    );
  });
});

describe("ad placement policy", () => {
  it("never places ads in games, rooms, ranked play or sign-in", () => {
    for (const route of ["/games/word-invaders", "/race/ABC123", "/arena/ABCD1234", "/ranked", "/auth", "/keyboard-lab"]) {
      expect(isAdFreeRoute(route)).toBe(true);
      for (const placement of ["railLeft", "railRight", "inContent", "results", "footer"] as const)
        expect(placementAllowed(placement, route)).toBe(false);
    }
  });

  it("keeps in-flow units away from typing pages but allows far rails and results", () => {
    for (const route of ["/", "/lessons", "/learn", "/1-minute-typing-test", "/race"]) {
      expect(placementAllowed("inContent", route)).toBe(false);
      expect(placementAllowed("footer", route)).toBe(false);
      expect(placementAllowed("railLeft", route)).toBe(true);
      expect(placementAllowed("results", route)).toBe(true);
    }
  });

  it("allows every placement on content pages", () => {
    for (const route of ["/about", "/games", "/stats", "/touch-typing", "/average-typing-speed"])
      expect(placementAllowed("inContent", route) && placementAllowed("footer", route)).toBe(true);
  });
});

describe("typing activity", () => {
  function fakeClock() {
    let now = 0;
    const timers = new Map<number, { at: number; run: () => void }>();
    let id = 0;
    return {
      clock: {
        setTimeout: (run: () => void, delay: number) => (timers.set(++id, { at: now + delay, run }), id),
        clearTimeout: (handle: unknown) => void timers.delete(handle as number),
      },
      advance(ms: number) {
        now += ms;
        for (const [handle, timer] of [...timers]) if (timer.at <= now) { timers.delete(handle); timer.run(); }
      },
    };
  }

  it("starts on a keystroke and ends after keyless idle time", () => {
    const time = fakeClock();
    const activity = createTypingActivity(time.clock);
    let changes = 0;
    activity.subscribe(() => changes++);
    activity.keystroke();
    expect(activity.isActive()).toBe(true);
    time.advance(TYPING_IDLE_MS - 1);
    activity.keystroke();
    time.advance(TYPING_IDLE_MS - 1);
    expect(activity.isActive()).toBe(true);
    time.advance(1);
    expect(activity.isActive()).toBe(false);
    expect(changes).toBe(2);
  });

  it("ends shortly after focus leaves the typing surface", () => {
    const time = fakeClock();
    const activity = createTypingActivity(time.clock);
    activity.keystroke();
    activity.leftSurface();
    time.advance(TYPING_BLUR_GRACE_MS);
    expect(activity.isActive()).toBe(false);
  });

  it("follows an explicit session through pauses until it finishes", () => {
    const time = fakeClock();
    const activity = createTypingActivity(time.clock);
    activity.report("running");
    activity.leftSurface();
    time.advance(TYPING_IDLE_MS * 3);
    expect(activity.isActive()).toBe(true);
    activity.report("paused");
    expect(activity.isActive()).toBe(true);
    activity.report("finished");
    expect(activity.isActive()).toBe(false);
  });
});

describe("typing activity tracking installation", () => {
  it("keeps document listeners until the last installer releases", () => {
    const added: string[] = [];
    const removed: string[] = [];
    const target = {
      addEventListener: (type: string) => added.push(type),
      removeEventListener: (type: string) => removed.push(type),
    } as unknown as Document;
    const first = installTypingActivityTracking(target);
    const second = installTypingActivityTracking(target);
    expect(added).toEqual(["keydown", "beforeinput", "focusout"]);
    first();
    first();
    expect(removed).toEqual([]);
    second();
    expect(removed).toEqual(["keydown", "beforeinput", "focusout"]);
  });
});

describe("inline ad size", () => {
  it("uses 728x90 only when the column fits it", () => {
    expect(inlineFrame(0)).toEqual({ width: 300, height: 250 });
    expect(inlineFrame(704)).toEqual({ width: 300, height: 250 });
    expect(inlineFrame(728)).toEqual({ width: 728, height: 90 });
  });
});

describe("AdSense build output", () => {
  it("writes a valid ads.txt record only for a valid client", () => {
    expect(adsTxt(CLIENT)).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
    expect(adsenseClient({ VITE_ADSENSE_CLIENT: CLIENT })).toBe(CLIENT);
    expect(adsenseClient({ VITE_ADSENSE_CLIENT: "pub-1" })).toBe("");
    // Without an explicit value the site's own publisher ID is used.
    expect(adsenseClient({})).toBe("ca-pub-2617782954691538");
    expect(adsTxt(adsenseClient({}))).toBe("google.com, pub-2617782954691538, DIRECT, f08c47fec0942fa0\n");
    expect(adsenseClient({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_DISABLED: "true" })).toBe("");
    expect(adsenseSlots({}).VITE_ADSENSE_SLOT_RAIL_LEFT).toBe("4939478127");
    expect(adsenseSlots({ VITE_ADSENSE_SLOT_FOOTER: " 1234567 " }).VITE_ADSENSE_SLOT_FOOTER).toBe("1234567");
    expect(Object.values(adsenseSlots({ VITE_ADSENSE_DISABLED: "true" }))).toEqual(["", "", "", "", ""]);
    // An explicitly empty variable turns that one placement off.
    expect(adsenseSlots({ VITE_ADSENSE_SLOT_RESULTS: "" }).VITE_ADSENSE_SLOT_RESULTS).toBe("");
    // Another publisher never inherits SparowType's unit IDs.
    expect(Object.values(adsenseSlots({ VITE_ADSENSE_CLIENT: CLIENT }))).toEqual(["", "", "", "", ""]);
    expect(adsenseSlots({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_SLOT_FOOTER: "7654321" }).VITE_ADSENSE_SLOT_FOOTER).toBe("7654321");
  });

  it("serves one header policy on every host", () => {
    const vercel = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
    const header = vercel.headers[0].headers.find((item: { key: string }) => item.key === "Content-Security-Policy");
    expect(header.value).toBe(HEADER_CSP);
    expect(readFileSync(path.join(root, "public/_headers"), "utf8")).toContain(`Content-Security-Policy: ${HEADER_CSP}\n`);
    expect(HEADER_CSP).toContain("frame-ancestors 'none'");
    expect(HEADER_CSP).toContain("https://pagead2.googlesyndication.com");
  });

  it("restores the strict policy in builds without ads", () => {
    const html = (client?: string) => {
      const plugin = adsPlugin(client ? { VITE_ADSENSE_CLIENT: client } : { VITE_ADSENSE_DISABLED: "true" }) as unknown as { transformIndexHtml: () => Array<{ attrs: Record<string, string> }> };
      return plugin.transformIndexHtml();
    };
    expect(html()[0].attrs).toEqual({ "http-equiv": "Content-Security-Policy", content: STRICT_META_CSP });
    expect(STRICT_META_CSP).toBe(STRICT_CSP.replace("; frame-ancestors 'none'", ""));
    expect(html(CLIENT)[0].attrs).toEqual({ name: "google-adsense-account", content: CLIENT });
  });
});
