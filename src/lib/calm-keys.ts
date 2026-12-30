const LEAST = 2000, PAUSE = 700, MOST = 6000;
let end = 0, last = 0;
let stop: (() => void) | undefined;

/** A letter or the space bar on its own. Shortcuts, Tab, Enter, Escape and the arrows always work. */
const isTyping = (event: KeyboardEvent) => event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;

/**
 * Everybody types on for a moment when a test ends. Those keys would scroll the page away from the result, or press a
 * button that has the focus. So letters and the space bar do nothing for two seconds, and until the typing pauses.
 */
export function calmKeys(): void {
  const now = performance.now();
  if (stop && now < end + PAUSE) return;
  stop?.();
  end = now + LEAST;
  last = now;
  const hold = (event: KeyboardEvent) => {
    const at = performance.now();
    if (at >= end && (at - last > PAUSE || at > end + MOST - LEAST)) return stop?.();
    // Meant, not typed on: the next test may start at once, and its first letters count.
    // Only a new press: Ctrl + Enter ends free writing, and that Enter is let go after the end.
    if (event.key === "Enter" || event.key === "Tab") return event.type === "keydown" && !event.repeat ? stop?.() : undefined;
    if (!isTyping(event)) return;
    last = at;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  // Somebody who clicks into a field wants to write there.
  const done = () => stop?.();
  stop = () => {
    stop = undefined;
    window.removeEventListener("keydown", hold, true);
    window.removeEventListener("keyup", hold, true);
    window.removeEventListener("pointerdown", done, true);
  };
  window.addEventListener("keydown", hold, true);
  window.addEventListener("keyup", hold, true);
  window.addEventListener("pointerdown", done, true);
}
