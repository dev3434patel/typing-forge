/**
 * Ads belong on the normal screen and leave while the visitor works.
 *
 * Typing or changing values for START ms is work. The ad elements are then taken off the page and their places stay
 * empty, so nothing moves. AdSense does not allow a loaded ad to be hidden with CSS, so do not do that instead.
 * AdSense does not allow ads that refresh by themselves either. So they come back only after something the visitor did:
 * a finished result, a download or print (WORK_DONE), another page, or a click or scroll after QUIET ms without typing.
 */
const START = 3500;
/** The visitor is still at it when the last change is no older than this at the end of START. */
const RECENT = 2000;
const QUIET = 20_000;
/** A place that lost its ad asks for the next one no sooner than this. */
const REST = 30_000;

/** Tools send this on window when the work is finished: dispatchEvent(new Event("sparow:work-done")). */
export const WORK_DONE = "sparow:work-done";
/** Controls whose changes the browser does not report, such as a keyboard on the screen, send this for each change. */
export const WORK = "sparow:work";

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
let last = -Infinity;
let check: ReturnType<typeof setTimeout> | undefined;
let turn: ReturnType<typeof setInterval> | undefined;

export const atWork = () => working;

function begin() {
  working = true;
  // A page can change without a new ad place, so nothing else would tell.
  turn = setInterval(() => {
    if (location.pathname !== page) end();
  }, 1000);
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
  clearInterval(turn);
  check = undefined;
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
const FIELD =
  'input, textarea, select, [contenteditable], [role="textbox"], [role="slider"], [role="spinbutton"], [role="combobox"]';

function onWork(event: Event) {
  if (within(event, '[type="search"], [role="search"], [role="searchbox"]')) return;
  if (working && location.pathname !== page) end();
  last = Date.now();
  if (working || (check !== undefined && location.pathname === page)) return;
  clearTimeout(check);
  page = location.pathname;
  check = setTimeout(() => {
    check = undefined;
    if (location.pathname === page && Date.now() - last <= RECENT) begin();
  }, START);
}

function onKey(event: KeyboardEvent) {
  const { key = "", ctrlKey, metaKey, altKey } = event;
  // Shortcuts are not typing, and neither are single letters outside a field.
  if (ctrlKey || metaKey || altKey) return;
  const moves = /^( |Arrow|Page|Home|End)/.test(key);
  if (within(event, FIELD)) {
    if (key.length === 1 || moves || key === "Backspace" || key === "Delete") onWork(event);
  } else if (moves) {
    // These keys scroll the page, unless the tool took them for itself.
    setTimeout(() => {
      if (!event.defaultPrevented) onMove(event);
    });
  }
}

function onClick(event: Event) {
  if (within(event, '[role="option"], [role="gridcell"]')) onWork(event);
}

function onMove(event: Event) {
  if (!working) return;
  if (location.pathname !== page || (Date.now() - last > QUIET && !within(event, FIELD))) end();
}

function listen() {
  listening = true;
  const quietly = { capture: true, passive: true };
  for (const type of ["input", WORK]) window.addEventListener(type, onWork, quietly);
  window.addEventListener("keydown", onKey, quietly);
  window.addEventListener("click", onClick, quietly);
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
