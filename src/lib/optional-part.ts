import { lazy } from "react";

const Nothing = () => null;
/** The part, or nothing at all when its file does not come: an ad filter, a lost connection. */
export const orNothing = <T,>(load: () => Promise<{ default: T }>) =>
  load().catch(() => ({ default: Nothing as unknown as T }));

/** For parts that nobody asked for and every page can do without, such as ads. They fail without a word. */
export const optionalPart: typeof lazy = (load) => lazy(() => orNothing(load));
