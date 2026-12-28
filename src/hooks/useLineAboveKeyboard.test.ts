import { describe, expect, it } from "vitest";
import { scrollToLine } from "./useLineAboveKeyboard";

const span = (top: number, height: number) => ({ top, bottom: top + height });

describe("scrollToLine", () => {
  it("leaves the page alone when the passage is readable", () => {
    expect(scrollToLine(span(0, 500), span(200, 160), span(250, 50))).toBe(0);
  });
  it("brings the whole passage above the keyboard where it fits", () => {
    expect(scrollToLine(span(0, 300), span(200, 160), span(200, 50))).toBe(128);
  });
  it("keeps the current and the next line in a strip too low for the passage", () => {
    // A sideways phone: 130 px above the keyboard, a passage of three 50 px lines.
    const by = scrollToLine(span(0, 130), span(200, 150), span(250, 50));
    expect(250 - by).toBeGreaterThanOrEqual(8);
    expect(350 - by).toBeLessThanOrEqual(122);
  });
  it("scrolls back up to a line that slipped above the window", () => {
    expect(scrollToLine(span(0, 130), span(-100, 150), span(-50, 50))).toBe(-58);
  });
  it("falls back to the current line alone", () => {
    expect(scrollToLine(span(0, 80), span(200, 150), span(250, 50))).toBe(228);
  });
  it("keeps clear of the bar that floats above an upright phone's keyboard", () => {
    expect(scrollToLine(span(0, 400), span(200, 160), span(200, 50))).toBe(28);
  });
  it("counts from where the visible part begins after a pan", () => {
    expect(scrollToLine(span(100, 300), span(120, 160), span(120, 50))).toBe(0);
  });
  it("shows the start of a line taller than the window, without moving again and again", () => {
    const by = scrollToLine(span(0, 40), span(200, 150), span(200, 50));
    expect(by).toBe(192);
    expect(scrollToLine(span(0, 40), span(200 - by, 150), span(200 - by, 50))).toBe(0);
  });
});
