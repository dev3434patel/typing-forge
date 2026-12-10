import type { AdPlacement } from "@/lib/ads/config";

export type AdKind = "rail" | "inline";

export function adKind(placement: AdPlacement): AdKind {
  return placement === "railLeft" || placement === "railRight" ? "rail" : "inline";
}

/** Do not request the same placement again sooner than this after a fill. */
export const MIN_REFILL_MS = 30_000;
/** Side rails need this much viewport width to sit clear of the content column. */
export const RAIL_MEDIA_QUERY = "(min-width: 1600px) and (hover: hover) and (pointer: fine)";
/** Minimum gap between a rail and the page content. */
export const RAIL_CONTENT_GAP = 24;

/** Height of the "Advertisement" label above each unit, including its gap. */
export const LABEL_HEIGHT = 22;

/** The unit size a slot reserves before its ad loads (mirrors ads.css). */
export function reservedFrame(kind: AdKind): { width: number; height: number } {
  if (kind === "rail") return { width: 160, height: 600 };
  const wide = typeof window !== "undefined" && window.matchMedia?.("(min-width: 768px)").matches;
  return wide ? { width: 728, height: 90 } : { width: 300, height: 250 };
}
