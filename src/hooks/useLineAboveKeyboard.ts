import { useCallback, useEffect, useLayoutEffect, type RefObject } from "react";

interface Span { top: number; bottom: number }
const MARGIN = 8;
/** Safari's bar with "Done" floats over the foot of the visible part. A sideways phone reports a height without it. */
const BAR = 60;
const ROOMY = 200;

/**
 * How far the page has to scroll so that the line being typed can be read. All values are client coordinates.
 * The whole passage wins where it fits. In a lower window it is the current line with the one after it, then
 * the current line alone. 0 means that enough is visible already.
 */
export function scrollToLine(view: Span, passage: Span, line: Span): number {
  if (view.bottom - view.top > ROOMY) view = { top: view.top, bottom: view.bottom - BAR };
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
 *
 * Safari also scrolls to the caret of the invisible `input` with every key. So that both want the same place,
 * its text runs on in one row that lies over the current line of the passage.
 * Call it after the effect that places the visible caret, which `line` reads.
 */
export function useLineAboveKeyboard(
  passage: RefObject<HTMLElement>,
  input: RefObject<HTMLTextAreaElement>,
  line: () => Span | null,
  active: boolean,
  cursor: number,
) {
  const align = useCallback(() => {
    const field = input.current?.getBoundingClientRect(), box = passage.current?.getBoundingClientRect();
    const current = line();
    if (!input.current || !field || !box || !current) return;
    const high = Math.round(current.bottom - current.top);
    const down = Math.round(Math.max(0, Math.min(box.top - field.top + current.top, field.height - high)));
    Object.assign(input.current.style, { paddingTop: `${down}px`, paddingBottom: "0px", lineHeight: `${high}px` });
  }, [input, passage, line]);
  const reveal = useCallback(() => {
    align();
    const view = window.visualViewport;
    const box = passage.current?.getBoundingClientRect();
    const current = line();
    if (!view || !box || !current) return;
    // Not offsetTop: with its keyboard open, Safari measures boxes from the top of the visible part and reports
    // an offset all the same. Elsewhere both are equal.
    const top = view.pageTop - window.scrollY;
    const by = scrollToLine(
      { top, bottom: top + view.height },
      box,
      { top: box.top + current.top, bottom: box.top + current.bottom },
    );
    if (by) window.scrollBy({ top: by, behavior: "instant" });
  }, [align, passage, line]);
  const touch = () => matchMedia("(pointer: coarse)").matches;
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
    const field = input.current, box = passage.current;
    if (!active || !field || !box || !touch()) return;
    const style = field.style;
    style.whiteSpace = "pre";
    style.overflow = "hidden";
    // The passage can move to another row after the key that caused it, once its new height is known.
    box.addEventListener("scroll", align);
    return () => {
      box.removeEventListener("scroll", align);
      for (const name of ["white-space", "overflow", "padding-top", "padding-bottom", "line-height"]) style.removeProperty(name);
    };
  }, [active, input, passage, align]);
  useLayoutEffect(() => {
    if (!active || !touch()) return;
    // At once, before Safari looks for the input's caret.
    align();
    if (!cursor) return;
    // After the passage has moved to its new row.
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [active, cursor, align, reveal]);
}
