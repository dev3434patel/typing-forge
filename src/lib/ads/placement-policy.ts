import { matchPath } from "react-router-dom";
import type { AdPlacement } from "./config";

/**
 * Where ads may appear. The rule of thumb is AdSense's own: never where an
 * accidental click is likely. That excludes live gameplay, multiplayer rooms,
 * sign-in, and any area next to the typing surface or on-screen keyboard.
 */

/** Routes with no ads at all: live games, rooms and forms. */
const AD_FREE_ROUTES = [
  "/games/:gameId",
  "/arcade/:gameId",
  "/race/:roomCode",
  "/arena/:roomCode",
  "/ranked",
  "/auth",
  "/offline",
  "/classroom",
  "/keyboard-lab",
];

/**
 * Routes whose main content is a typing surface with an on-screen keyboard.
 * Only the far-away side rails and the post-test results unit are allowed here;
 * no unit is ever placed in the page flow beside the passage or keyboard.
 */
const TYPING_ROUTES = [
  "/",
  "/typing-test",
  "/1-minute-typing-test",
  "/3-minute-typing-test",
  "/learn",
  "/lessons",
  "/typing-practice",
  "/practice",
  "/race",
  "/arena",
  "/studio",
];

function matches(routes: readonly string[], pathname: string): boolean {
  return routes.some((path) => matchPath({ path, caseSensitive: false, end: true }, pathname) !== null);
}

export function isAdFreeRoute(pathname: string): boolean {
  return matches(AD_FREE_ROUTES, pathname);
}

export function isTypingRoute(pathname: string): boolean {
  return matches(TYPING_ROUTES, pathname);
}

export function placementAllowed(placement: AdPlacement, pathname: string): boolean {
  if (isAdFreeRoute(pathname)) return false;
  if (placement === "railLeft" || placement === "railRight" || placement === "results") return true;
  // In-content and footer units sit in the page flow: content pages only.
  return !isTypingRoute(pathname);
}
