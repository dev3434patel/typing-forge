import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../../../build/blog/markdown.mjs";
import { ArticleBody } from "./ArticleBody";

describe("ArticleBody", () => {
  it("gives two tables with the same columns different names", () => {
    const table = "| Letter | Keys |\n|---|---|\n| a | `A` |";
    const html = renderToStaticMarkup(<MemoryRouter><ArticleBody blocks={parseMarkdown(`## First\n\n${table}\n\n${table}\n\n## Second\n\n${table}`)} /></MemoryRouter>);
    expect([...html.matchAll(/role="region" aria-label="([^"]+)"/g)].map(([, name]) => name)).toEqual(["1. First", "2. First", "3. Second"]);
  });
});
