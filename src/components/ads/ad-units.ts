import type { AdPlacement } from "@/lib/ads/config";

export type AdKind = "rail" | "inline";

export function adKind(placement: AdPlacement): AdKind {
  return placement === "railLeft" || placement === "railRight" ? "rail" : "inline";
}

/** Do not request the same placement again sooner than this after a fill. */
export const MIN_REFILL_MS = 30_000;
/** Side rails are for mouse or trackpad screens; whether they fit is measured per page. */
export const RAIL_MEDIA_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
/** Distance from a rail to the window edge and from the top of the page. */
export const RAIL_EDGE = 16;
export const RAIL_TOP = 112;
/** Minimum gap between a rail and the page content. */
export const RAIL_CONTENT_GAP = 24;

/** Height of the "Advertisement" label above each unit, including its gap. */
export const LABEL_HEIGHT = 22;

/** Standard skyscraper sizes, widest first. */
export const RAIL_WIDTHS = [160, 120] as const;
export type RailWidth = (typeof RAIL_WIDTHS)[number];
export const RAIL_HEIGHT = 600;

/** The widest rail that fits a gutter with its edge margin and content gap, or 0. */
export function railWidthFor(gutter: number): RailWidth | 0 {
  return RAIL_WIDTHS.find((width) => RAIL_EDGE + width + RAIL_CONTENT_GAP <= gutter) ?? 0;
}

/** Inline unit size for the width the slot's column has (0 = not measured yet). */
export function inlineFrame(available: number): { width: number; height: number } {
  return available >= 728 ? { width: 728, height: 90 } : { width: 300, height: 250 };
}
