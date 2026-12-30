import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AccuracyChallenge } from "@/components/typing/AccuracyChallenge";
import {
  buildAccuracyChallengeSummary,
  createAccuracyChallenge,
} from "../accuracy-challenge";

describe("accuracy challenge presentation", () => {
  it("labels character attempts including spaces and exposes bounded progress", () => {
    const html = renderToStaticMarkup(
      <AccuracyChallenge
        state={{ ...createAccuracyChallenge("one"), current: 4, best: 4 }}
      />,
    );
    expect(html).toContain("25 correct characters in a row, including spaces.");
    expect(html).toContain('aria-valuenow="4"');
    expect(html).toContain('aria-valuemax="25"');
    expect(html).not.toContain("keystrokes");
    expect(html).not.toContain("transition");
    expect(html).not.toContain("animate");
  });

  it("shows the best observed chain in the finished summary", () => {
    const html = renderToStaticMarkup(
      <AccuracyChallenge
        finished
        state={{ ...createAccuracyChallenge("one"), current: 2, best: 18 }}
      />,
    );
    expect(html).toContain("Best chain: 18 of 25 correct characters.");
    expect(html).toContain('aria-valuenow="18"');
  });

  it("keeps an achieved goal visible without changing the result metrics", () => {
    const html = renderToStaticMarkup(
      <AccuracyChallenge
        finished
        state={{
          ...createAccuracyChallenge("one"),
          current: 0,
          best: 25,
          completed: true,
        }}
      />,
    );
    expect(html).toContain("25 correct characters in a row. Goal complete.");
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain("Accuracy goal complete.");
    expect(html).toContain("still count every key you pressed");
  });

  it("renders §8.10 untimed error log, sorted per-key and per-bigram tables, and /learn?focusKeys=... link", () => {
    const summary = buildAccuracyChallengeSummary(
      [
        { index: 0, typed: "t", expected: "t" },
        { index: 1, typed: "x", expected: "h", prevExpected: "t" },
        { index: 2, typed: "e", expected: "e", prevExpected: "h" },
        { index: 3, typed: " ", expected: " ", prevExpected: "e" },
        { index: 4, typed: "t", expected: "t", prevExpected: " " },
        { index: 5, typed: "z", expected: "h", prevExpected: "t" },
        { index: 6, typed: "q", expected: "e", prevExpected: "h" },
      ],
      { language: "en", layout: "dvorak" },
    );

    const standaloneHtml = renderToStaticMarkup(
      <AccuracyChallenge
        finished
        state={{ ...createAccuracyChallenge("s1"), current: 0, best: 3 }}
        summary={summary}
      />,
    );
    expect(standaloneHtml).toContain("untimed local practice");
    expect(standaloneHtml).toContain(
      "No time limit · 4 of 7 characters matched (3 errors)",
    );
    // Recorded errors show typed vs expected
    expect(standaloneHtml).toContain('data-testid="accuracy-challenge-errors"');
    expect(standaloneHtml).toContain("Typed <kbd>x</kbd>");
    expect(standaloneHtml).toContain("expected <kbd>h</kbd>");
    // Per-key and per-bigram tables rendered in sorted order
    expect(standaloneHtml).toContain(
      'data-testid="accuracy-challenge-key-table"',
    );
    expect(standaloneHtml).toContain(
      'data-testid="accuracy-challenge-bigram-table"',
    );
    const keyOrder = [
      ...standaloneHtml.matchAll(/data-key-stat="([^"]+)"/g),
    ].map((m) => m[1]);
    expect(keyOrder.slice(0, 2)).toEqual(["h", "e"]);
    const bigramOrder = [
      ...standaloneHtml.matchAll(/data-bigram-stat="([^"]+)"/g),
    ].map((m) => m[1]);
    expect(bigramOrder.slice(0, 2)).toEqual(["th", "he"]);

    // Targeted Learn deep-link rendered both standalone and inside MemoryRouter
    expect(standaloneHtml).toContain(
      'href="/learn?focusKeys=h,e&amp;keys=he&amp;language=en&amp;layout=dvorak"',
    );
    const routerHtml = renderToStaticMarkup(
      <MemoryRouter>
        <AccuracyChallenge
          finished
          state={{ ...createAccuracyChallenge("s1"), current: 0, best: 3 }}
          summary={summary}
        />
      </MemoryRouter>,
    );
    expect(routerHtml).toContain(
      'href="/learn?focusKeys=h,e&amp;keys=he&amp;language=en&amp;layout=dvorak"',
    );

    // Maintain existing prose invariants
    expect(standaloneHtml).not.toContain("keystrokes");
    expect(standaloneHtml).not.toContain("transition");
    expect(standaloneHtml).not.toContain("animate");
    expect(standaloneHtml).not.toContain("100%");
    expect(standaloneHtml).not.toContain("perfect");
    expect(standaloneHtml).not.toContain("world-class");
  });

  it("omits the Learn remediation link when an untimed summary has zero errors", () => {
    const cleanSummary = buildAccuracyChallengeSummary([
      { index: 0, typed: "c", expected: "c" },
      { index: 1, typed: "a", expected: "a", prevExpected: "c" },
      { index: 2, typed: "l", expected: "l", prevExpected: "a" },
      { index: 3, typed: "m", expected: "m", prevExpected: "l" },
    ]);
    const html = renderToStaticMarkup(
      <AccuracyChallenge
        finished
        state={{ ...createAccuracyChallenge("clean"), current: 4, best: 4 }}
        summary={cleanSummary}
      />,
    );
    expect(html).toContain(
      "No time limit · 4 of 4 characters matched (0 errors)",
    );
    expect(html).not.toContain('data-testid="accuracy-challenge-learn-link"');
    expect(html).not.toContain('data-testid="accuracy-challenge-errors"');
  });
});
