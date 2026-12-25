import { useLayoutEffect, useRef } from "react";

/**
 * Opens each new view of a page at the top, as a page load would. `view` names what is on screen;
 * the page moves when it changes, and on mount only if `onMount` is set.
 * Where the passage does not fit on the first screen (a phone, or a race below its tracks), the page
 * moves down just far enough to put the passage near the top instead.
 */
export function useStartAtTop(view: string, onMount = false) {
  const shown = useRef(onMount ? null : view);
  useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    window.scrollTo({ top: 0, behavior: "instant" });
    const passage = document.querySelector("#main-content .typing-stage")?.getBoundingClientRect();
    if (!passage) return;
    const height = window.visualViewport?.height ?? window.innerHeight;
    // A touch keyboard opens over the lower half of the screen.
    const visible = matchMedia("(pointer: coarse)").matches ? Math.min(height, window.innerHeight / 2) : height;
    if (passage.bottom > visible) window.scrollTo({ top: Math.max(0, passage.top - 72), behavior: "instant" });
  }, [view, onMount]);
}
