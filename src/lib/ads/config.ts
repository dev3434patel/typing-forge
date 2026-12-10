/**
 * Google AdSense configuration. Everything is driven by build-time Vite
 * variables; with no valid publisher ID the app renders no ad markup, loads no
 * Google script and keeps its original privacy text. See docs/ADSENSE_SETUP.md.
 */
export const AD_PLACEMENTS = ["railLeft", "railRight", "inContent", "results", "footer"] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];
export type StickyRail = "none" | "left" | "right";

export interface AdsConfig {
  enabled: boolean;
  /** ca-pub-XXXXXXXXXXXXXXXX, as AdSense shows it in the ad code. */
  client: string;
  /** Numeric ad-unit IDs (data-ad-slot). A placement without one never renders. */
  slots: Partial<Record<AdPlacement, string>>;
  /** Sends data-adtest="on" so local and preview builds never record real impressions. */
  testMode: boolean;
  /** AdSense allows at most one sticky manual unit, on desktop only. */
  stickyRail: StickyRail;
}

type Environment = Record<string, string | boolean | undefined>;

const CLIENT_PATTERN = /^ca-pub-\d{16}$/;
const SLOT_PATTERN = /^\d{6,20}$/;
const SLOT_VARIABLES: Record<AdPlacement, string> = {
  railLeft: "VITE_ADSENSE_SLOT_RAIL_LEFT",
  railRight: "VITE_ADSENSE_SLOT_RAIL_RIGHT",
  inContent: "VITE_ADSENSE_SLOT_IN_CONTENT",
  results: "VITE_ADSENSE_SLOT_RESULTS",
  footer: "VITE_ADSENSE_SLOT_FOOTER",
};

function text(value: string | boolean | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export function resolveAdsConfig(environment: Environment = {}): AdsConfig {
  const client = text(environment.VITE_ADSENSE_CLIENT);
  const slots: AdsConfig["slots"] = {};
  if (CLIENT_PATTERN.test(client))
    for (const placement of AD_PLACEMENTS) {
      const slot = text(environment[SLOT_VARIABLES[placement]]);
      if (SLOT_PATTERN.test(slot)) slots[placement] = slot;
    }
  const sticky = text(environment.VITE_ADSENSE_STICKY_RAIL);
  const testFlag = text(environment.VITE_ADSENSE_TEST_MODE).toLowerCase();
  return {
    enabled: CLIENT_PATTERN.test(client) && text(environment.VITE_ADSENSE_DISABLED) !== "true",
    client: CLIENT_PATTERN.test(client) ? client : "",
    slots,
    // Development builds default to test ads; production must opt in explicitly.
    testMode: testFlag ? testFlag === "true" : environment.DEV === true,
    stickyRail: sticky === "left" || sticky === "right" ? sticky : "none",
  };
}

/** The ads.txt publisher ID is the client ID without its ca- prefix. */
export function publisherId(client: string): string {
  return client.replace(/^ca-/, "");
}

export const ADS_CONFIG: AdsConfig = /* @__PURE__ */ resolveAdsConfig(
  (import.meta.env ?? {}) as unknown as Environment,
);
