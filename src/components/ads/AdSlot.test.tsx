import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { resolveAdsConfig } from "@/lib/ads/config";
import AdSlot from "./AdSlot";

const enabled = resolveAdsConfig({
  VITE_ADSENSE_CLIENT: "ca-pub-1234567890123456",
  VITE_ADSENSE_SLOT_IN_CONTENT: "1234567890",
  VITE_ADSENSE_SLOT_RAIL_LEFT: "2234567890",
});

function render(route: string, placement: "inContent" | "railLeft" | "results", config = enabled) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[route]}>
      <AdSlot placement={placement} config={config} />
    </MemoryRouter>,
  );
}

describe("AdSlot", () => {
  it("renders nothing when AdSense is not configured", () => {
    expect(render("/about", "inContent", resolveAdsConfig({}))).toBe("");
  });

  it("renders nothing for a placement without a slot ID", () => {
    expect(render("/", "results")).toBe("");
  });

  it("reserves a labelled box and defers the ad request", () => {
    const html = render("/about", "inContent");
    expect(html).toContain('aria-label="Advertisement in the page"');
    expect(html).toContain("ad-slot--inline");
    expect(html).toContain("Advertisement</span>");
    // The <ins> is only added on the client, once the box is near the viewport.
    expect(html).not.toContain("adsbygoogle");
  });

  it("gives every ad on a page its own region name", () => {
    const names = (["railLeft", "inContent"] as const).map((placement) => /aria-label="([^"]+)"/.exec(render(placement === "inContent" ? "/about" : "/", placement))?.[1]);
    expect(new Set(names).size).toBe(2);
  });

  it("respects the route policy", () => {
    expect(render("/", "inContent")).toBe("");
    expect(render("/games/word-invaders", "railLeft")).toBe("");
    expect(render("/", "railLeft")).toContain("ad-slot--rail");
  });
});
