/**
 * Ads belong on the normal screen and leave while the visitor works.
 *
 * Typing or changing values for START ms is work. The ad elements are then taken off the page and their places stay
 * empty, so nothing moves. AdSense does not allow a loaded ad to be hidden with CSS, so do not do that instead.
 * AdSense does not allow ads that refresh by themselves either. So they come back only after something the visitor did:
 * a finished result, a download or print (WORK_DONE), another page, or a click or scroll after QUIET ms without typing.
 */
const START = 3500;
/** A break as long as this starts the count again. */
const PAUSE = 10_000;
const QUIET = 20_000;
/** A place that lost its ad asks for the next one no sooner than this. */
const REST = 30_000;

/** Tools send this on window when the work is finished: dispatchEvent(new Event("sparow:work-done")). */
export const WORK_DONE = "sparow:work-done";

interface Place {
  show: () => void;
  leave: () => void;
  on: boolean;
  left: number;
  wait?: ReturnType<typeof setTimeout>;
}

const places = new Set<Place>();
let listening = false;
let working = false;
let page = "";
let first = 0;
let last = -Infinity;
let check: ReturnType<typeof setTimeout> | undefined;

export const atWork = () => working;

function begin() {
  working = true;
  page = location.pathname;
  document.documentElement.dataset.working = "";
  for (const place of places) {
    clearTimeout(place.wait);
    if (!place.on) continue;
    place.on = false;
    place.left = Date.now();
    place.leave();
  }
}

function end() {
  clearTimeout(check);
  last = -Infinity;
  if (!working) return;
  working = false;
  delete document.documentElement.dataset.working;
  for (const place of places) {
    const back = () => {
      place.on = true;
      place.show();
    };
    place.wait = setTimeout(back, Math.max(0, place.left + REST - Date.now()));
  }
}

const within = (event: Event, selector: string) => Boolean((event.target as Partial<Element> | null)?.closest?.(selector));
const FIELD = "input, textarea, select, [contenteditable]";

function onWork(event: Event) {
  if (within(event, '[type="search"], [role="search"], [role="searchbox"]')) return;
  if (event.type === "keydown") {
    const { key, ctrlKey, metaKey, altKey } = event as KeyboardEvent;
    // Shortcuts are not typing, and outside a field the space bar scrolls the page.
    if (key?.length !== 1 || ctrlKey || metaKey || altKey || (key === " " && !within(event, FIELD))) return;
  }
  if (working && location.pathname !== page) end();
  const now = Date.now();
  if (!working && now - last > PAUSE) {
    first = now;
    clearTimeout(check);
    check = setTimeout(() => {
      if (Date.now() - last < 1500) begin();
    }, START);
  }
  last = now;
  if (!working && now - first >= START) begin();
}

function onMove(event: Event) {
  if (!working) return;
  if (location.pathname !== page || (Date.now() - last > QUIET && !within(event, FIELD))) end();
}

function listen() {
  listening = true;
  const quietly = { capture: true, passive: true };
  for (const type of ["input", "keydown"]) window.addEventListener(type, onWork, quietly);
  for (const type of ["pointerdown", "wheel", "touchmove"]) window.addEventListener(type, onMove, quietly);
  for (const type of [WORK_DONE, "afterprint"]) window.addEventListener(type, end);
}

/** Calls show now, or when the work ends, and leave each time work begins. Returns the clean-up. */
export function whileIdle(show: () => void, leave: () => void): () => void {
  if (!listening) listen();
  if (working && location.pathname !== page) end();
  const place: Place = { show, leave, on: !working, left: 0 };
  places.add(place);
  if (place.on) show();
  return () => {
    clearTimeout(place.wait);
    places.delete(place);
  };
}
