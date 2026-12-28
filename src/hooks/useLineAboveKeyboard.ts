import { useCallback, useEffect, useLayoutEffect, type RefObject } from "react";

interface Span { top: number; bottom: number }
const MARGIN = 8;

/**
 * How far the page has to scroll so that the line being typed can be read. All values are client coordinates.
 * The whole passage wins where it fits. In a lower window it is the current line with the one after it, then
 * the current line alone. 0 means that enough is visible already.
 */
export function scrollToLine(view: Span, passage: Span, line: Span): number {
  const room = view.bottom - view.top - MARGIN * 2;
  const next = { top: line.top, bottom: Math.min(passage.bottom, line.bottom + (line.bottom - line.top)) };
  const wanted = [passage, next].find(span => span.bottom - span.top <= room) ?? line;
  if (wanted.top < view.top + MARGIN || wanted.bottom - wanted.top > room) return Math.round(wanted.top - view.top - MARGIN);
  if (wanted.bottom > view.bottom - MARGIN) return Math.round(wanted.bottom - view.bottom + MARGIN);
  return 0;
}

/**
 * A touch keyboard covers the page without making it smaller, and a sideways phone keeps only a low strip
 * above it. This holds the current line of `passage` in that strip while `active`: when the keyboard opens,
 * when the phone is turned, and as the typist moves on. `line` gives the current line relative to the top of
 * the passage's visible box.
 */
export function useLineAboveKeyboard(
  passage: RefObject<HTMLElement>,
  line: () => Span | null,
  active: boolean,
  cursor: number,
) {
  const reveal = useCallback(() => {
    const view = window.visualViewport;
    const box = passage.current?.getBoundingClientRect();
    const current = line();
    if (!view || !box || !current) return;
    const by = scrollToLine(
      { top: view.offsetTop, bottom: view.offsetTop + view.height },
      box,
      { top: box.top + current.top, bottom: box.top + current.bottom },
    );
    if (by) window.scrollBy({ top: by, behavior: "instant" });
  }, [passage, line]);
  const touch = () => matchMedia("(any-pointer: coarse)").matches;
  useEffect(() => {
    const view = window.visualViewport;
    if (!active || !view || !touch()) return;
    let timer = 0;
    // The keyboard and a turn report several sizes on their way, and Safari scrolls once more by itself
    // at the end. Only the settled size counts.
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(reveal, 250);
    };
    settle();
    view.addEventListener("resize", settle);
    window.addEventListener("resize", settle);
    return () => {
      window.clearTimeout(timer);
      view.removeEventListener("resize", settle);
      window.removeEventListener("resize", settle);
    };
  }, [active, reveal]);
  useLayoutEffect(() => {
    if (!active || !cursor || !touch()) return;
    // After the passage has moved to its new row.
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [active, cursor, reveal]);
}
