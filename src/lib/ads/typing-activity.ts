/**
 * "Is the person typing right now?" for the ad layer.
 *
 * Ads are removed from the page (never CSS-hidden, which AdSense forbids) while
 * a typing session is live and come back once it ends. Typing surfaces opt in
 * with a `data-typing-surface` attribute; TypingArea also reports its session
 * status explicitly so a timed test that is paused for thought stays ad-free.
 */
export const TYPING_SURFACE_SELECTOR = "[data-typing-surface]";
/** Without an explicit session, this much keyless time ends the typing state. */
export const TYPING_IDLE_MS = 20_000;
/** Leaving every typing surface ends the typing state after this grace period. */
export const TYPING_BLUR_GRACE_MS = 1_500;

export type ReportedStatus = "ready" | "running" | "paused" | "finished";
type Listener = () => void;

interface Clock {
  setTimeout(callback: () => void, delay: number): unknown;
  clearTimeout(id: unknown): void;
}

export function createTypingActivity(clock: Clock = {
  setTimeout: (callback, delay) => globalThis.setTimeout(callback, delay),
  clearTimeout: (id) => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
}) {
  let active = false;
  let explicit = false;
  let timer: unknown = null;
  const listeners = new Set<Listener>();
  const publish = (next: boolean) => {
    if (next === active) return;
    active = next;
    listeners.forEach((listener) => listener());
  };
  const cancel = () => {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  };
  const endAfter = (delay: number) => {
    cancel();
    timer = clock.setTimeout(() => {
      timer = null;
      if (!explicit) publish(false);
    }, delay);
  };
  return {
    isActive: () => active,
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** A key or input event reached a typing surface. */
    keystroke() {
      publish(true);
      if (!explicit) endAfter(TYPING_IDLE_MS);
    },
    /** Focus moved somewhere that is not a typing surface. */
    leftSurface() {
      if (active && !explicit) endAfter(TYPING_BLUR_GRACE_MS);
    },
    /** A session controller reported its state. */
    report(status: ReportedStatus) {
      cancel();
      explicit = status === "running" || status === "paused";
      publish(explicit);
    },
  };
}

export const typingActivity = createTypingActivity();

let installations = 0;
let uninstall: (() => void) | null = null;
/**
 * Observe typing surfaces for the whole document. Reference-counted: every
 * caller gets its own release, and the listeners stay until the last release.
 */
export function installTypingActivityTracking(target: Document = document): () => void {
  installations += 1;
  if (!uninstall) uninstall = listen(target);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    installations -= 1;
    if (installations === 0 && uninstall) {
      uninstall();
      uninstall = null;
    }
  };
}

function listen(target: Document): () => void {
  const onKey = (event: Event) => {
    // Shortcuts (Tab, Enter, Escape, arrows) on a finished test are not typing.
    if (event instanceof KeyboardEvent && event.key.length !== 1 && event.key !== "Backspace") return;
    const element = event.target;
    if (element instanceof Element && element.closest(TYPING_SURFACE_SELECTOR))
      typingActivity.keystroke();
  };
  const onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!(next instanceof Element && next.closest(TYPING_SURFACE_SELECTOR)))
      typingActivity.leftSurface();
  };
  target.addEventListener("keydown", onKey, true);
  target.addEventListener("beforeinput", onKey, true);
  target.addEventListener("focusout", onFocusOut, true);
  return () => {
    target.removeEventListener("keydown", onKey, true);
    target.removeEventListener("beforeinput", onKey, true);
    target.removeEventListener("focusout", onFocusOut, true);
  };
}
