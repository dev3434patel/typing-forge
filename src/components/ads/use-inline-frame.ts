import { useLayoutEffect, useState, type RefObject } from "react";
import { type AdKind, inlineFrame, RAIL_HEIGHT, type RailWidth } from "./ad-units";

/** Width available to a slot: its parent's content box (padding excluded). */
function contentWidth(element: HTMLElement | null): number {
  const parent = element?.parentElement;
  if (!parent) return 0;
  const style = getComputedStyle(parent);
  return parent.clientWidth - parseFloat(style.paddingLeft || "0") - parseFloat(style.paddingRight || "0");
}

/**
 * The unit size for a slot, chosen from the width its column really has, not
 * the viewport: 728x90 only where 728 px fit, otherwise 300x250. Measured before
 * paint, so the reserved box never jumps.
 */
export function useInlineFrame(ref: RefObject<HTMLElement | null>, kind: AdKind, railWidth: RailWidth = 160) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (kind === "rail") return;
    const measure = () => setWidth(contentWidth(ref.current));
    measure();
    const parent = ref.current?.parentElement;
    if (!parent || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [ref, kind]);
  return kind === "rail" ? { width: railWidth, height: RAIL_HEIGHT } : inlineFrame(width);
}
