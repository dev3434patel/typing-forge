import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { krutiToUnicode, unicodeToKruti } from "@/domain/krutidev";
import KrutidevConverter from "./KrutidevConverter";

const location = { pathname: "/krutidev-to-unicode" };
vi.mock("react-router-dom", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => <a href={to} {...props}>{children}</a>,
  useLocation: () => location,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/components/layout/Header", () => ({ Header: () => null }));
vi.mock("@/components/layout/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/ads/LazyAdSlot", () => ({ LazyAdSlot: () => null }));

describe("Kruti Dev converter page", () => {
  it("renders the Kruti Dev → Unicode tool with its SEO heading, panes and FAQ", () => {
    location.pathname = "/krutidev-to-unicode";
    const html = renderToStaticMarkup(<KrutidevConverter direction="kruti-to-unicode" />);
    expect(html).toContain("<h1");
    expect(html).toContain("Kruti Dev to Unicode converter");
    expect(html).toContain("Kruti Dev 010 text");
    expect(html).toContain("Unicode Hindi (Mangal)");
    expect(html).toContain('data-encoding="kruti"');
    expect(html).toContain("Is my text uploaded anywhere?");
    expect(html).toContain('href="/hindi-typing-test"');
  });

  it("renders the reverse direction on its own route", () => {
    location.pathname = "/unicode-to-krutidev";
    const html = renderToStaticMarkup(<KrutidevConverter direction="unicode-to-kruti" />);
    expect(html).toContain("Unicode to Kruti Dev converter");
    expect(html).toContain("Unicode Hindi (Mangal) text");
    expect(html).toContain('aria-current="page"');
  });

  it("uses the Mangal alias heading on the alias route", () => {
    location.pathname = "/mangal-to-krutidev";
    const html = renderToStaticMarkup(<KrutidevConverter direction="unicode-to-kruti" />);
    expect(html).toContain("Mangal to Kruti Dev converter");
  });

  it("the built-in samples are each other's conversion", () => {
    const kruti = "Hkkjr ,d fo'kky ns'k gSA ;gk¡ dh fofo/krk gh bldh lcls cM+h 'kfDr gSA";
    const unicode = "भारत एक विशाल देश है। यहाँ की विविधता ही इसकी सबसे बड़ी शक्ति है।";
    expect(krutiToUnicode(kruti)).toBe(unicode.normalize("NFC"));
    expect(krutiToUnicode(unicodeToKruti(unicode))).toBe(unicode.normalize("NFC"));
  });
});
