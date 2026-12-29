/** The main way to point is a finger: a phone or tablet. Instructions then say "tap" and leave out keys that a touch keyboard lacks. */
export const touchFirst = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
