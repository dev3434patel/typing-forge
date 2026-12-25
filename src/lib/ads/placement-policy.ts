import { matchPath } from "react-router-dom";
import { isKnownRoute } from "@/lib/seo";
import type { AdPlacement } from "./config";

/**
 * Where ads may appear. The rule of thumb is AdSense's own: never where an
 * accidental click is likely. That excludes live gameplay, multiplayer rooms,
 * sign-in, and any area next to the typing surface or on-screen keyboard.
 */

/** Routes with no ads at all: live games, rooms, forms, and pages without content of our own. */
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
  "/settings",
  "/profile",
  "/hindi-admin",
  "/contact",
  "/feedback",
  "/verify/:id",
];

/**
 * Routes whose main content is a typing surface with an on-screen keyboard.
 * Allowed here: the side rails, the post-test results unit and the footer unit
 * far below the keyboard. Nothing is placed beside the passage or keyboard.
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
  // AdSense also bars ads from error pages, so an unknown address has none.
  return matches(AD_FREE_ROUTES, pathname) || !isKnownRoute(pathname);
}

export function isTypingRoute(pathname: string): boolean {
  return matches(TYPING_ROUTES, pathname);
}

export function placementAllowed(placement: AdPlacement, pathname: string): boolean {
  if (isAdFreeRoute(pathname)) return false;
  // In-content units sit in the middle of the page flow: content pages only.
  return placement !== "inContent" || !isTypingRoute(pathname);
}
