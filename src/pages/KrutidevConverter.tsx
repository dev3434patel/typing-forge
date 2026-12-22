import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeftRight, ClipboardPaste, Copy, Download, Eraser } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";
import { SEO_ROUTE_DATA } from "@/lib/seo";
import {
  convert,
  countText,
  detectEncoding,
  inspectUnicodeInput,
  type Direction,
} from "@/domain/krutidev";
import "./krutidev-converter.css";

const ROUTE_FOR: Record<Direction, string> = {
  "kruti-to-unicode": "/krutidev-to-unicode",
  "unicode-to-kruti": "/unicode-to-krutidev",
};

const SAMPLE: Record<Direction, string> = {
  "kruti-to-unicode": "Hkkjr ,d fo'kky ns'k gSA ;gk¡ dh fofo/krk gh bldh lcls cM+h 'kfDr gSA",
  "unicode-to-kruti": "भारत एक विशाल देश है। यहाँ की विविधता ही इसकी सबसे बड़ी शक्ति है।",
};

/** True or false when the browser can tell; null when it cannot measure fonts. */
function krutiDevInstalled(): boolean | null {
  if (typeof document === "undefined") return null;
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return null;
    const sample = "fdrkc dk;Z Hkkjr";
    context.font = "32px monospace";
    const fallback = context.measureText(sample).width;
    context.font = '32px "Kruti Dev 010", monospace';
    return context.measureText(sample).width !== fallback;
  } catch {
    return null;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

interface Props {
  direction: Direction;
}

export default function KrutidevConverter({ direction }: Props) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const seo = SEO_ROUTE_DATA[pathname] ?? SEO_ROUTE_DATA[ROUTE_FOR[direction]];
  const inputId = useId();
  const outputId = useId();
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");
  const [fontInstalled, setFontInstalled] = useState<boolean | null>(null);
  const outputRef = useRef<HTMLTextAreaElement>(null);
  const announceTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(announceTimer.current), []);

  useEffect(() => {
    setFontInstalled(krutiDevInstalled());
  }, []);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const deferredInput = useDeferredValue(input);
  const output = useMemo(() => convert(deferredInput, direction), [deferredInput, direction]);
  // Everything below runs on the deferred input, so typing stays fast on very long text.
  const inputCounts = useMemo(() => countText(deferredInput), [deferredInput]);
  const outputCounts = useMemo(() => countText(output), [output]);
  const fromKruti = direction === "kruti-to-unicode";
  const inputLabel = fromKruti ? "Kruti Dev 010 text" : "Unicode Hindi (Mangal) text";
  const outputLabel = fromKruti ? "Unicode Hindi (Mangal)" : "Kruti Dev 010";
  // A sample is enough to tell Kruti Dev from Unicode.
  const detected = useMemo(() => detectEncoding(deferredInput.slice(0, 2000)), [deferredInput]);
  const looksReversed = (fromKruti && detected === "unicode") || (!fromKruti && detected === "kruti");
  const report = useMemo(() => (fromKruti ? null : inspectUnicodeInput(deferredInput)), [fromKruti, deferredInput]);
  const krutiPaneMissingFont = fontInstalled === false;

  const swap = () => {
    const next: Direction = fromKruti ? "unicode-to-kruti" : "kruti-to-unicode";
    // Convert the latest input, not the deferred render, so a fast swap never loses text.
    setInput(convert(input, direction));
    navigate(ROUTE_FOR[next]);
  };

  // Clear first, so the same message (a second "Copied.") is announced again by screen readers.
  const announce = (message: string) => {
    window.clearTimeout(announceTimer.current);
    setStatus("");
    announceTimer.current = window.setTimeout(() => setStatus(message), 60);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setInput(text);
    } catch {
      announce("Your browser blocked clipboard access. Press Ctrl+V in the box instead.");
    }
  };

  const copy = async () => {
    if (!output) return;
    if (await copyText(output)) {
      announce("Copied.");
      return;
    }
    outputRef.current?.select();
    announce("Selected. Press Ctrl+C to copy.");
  };

  const download = () => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fromKruti ? "unicode-hindi.txt" : "krutidev-text.txt";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main space-y-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold">{seo?.h1 ?? "Kruti Dev converter"}</h1>
          {seo?.intro && <p className="mt-4 max-w-3xl text-muted-foreground leading-relaxed">{seo.intro}</p>}
          <nav className="mt-5 flex flex-wrap gap-2" aria-label="Conversion direction">
            <Link className="forge-chip" to={ROUTE_FOR["kruti-to-unicode"]} aria-current={fromKruti ? "page" : undefined}>
              Kruti Dev → Unicode
            </Link>
            <Link className="forge-chip" to={ROUTE_FOR["unicode-to-kruti"]} aria-current={!fromKruti ? "page" : undefined}>
              Unicode (Mangal) → Kruti Dev
            </Link>
          </nav>
        </div>

        <section className="panel p-4 sm:p-6" aria-label="Converter">
          <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr] lg:items-start">
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={inputId} className="text-sm font-medium">{inputLabel}</label>
                <span className="text-xs text-muted-foreground font-mono">
                  {inputCounts.words} words · {inputCounts.characters} characters
                </span>
              </div>
              <textarea
                id={inputId}
                className="forge-input kd-pane mt-2"
                data-encoding={fromKruti ? "kruti" : "unicode"}
                data-font-missing={fromKruti && krutiPaneMissingFont ? "true" : undefined}
                lang={fromKruti ? undefined : "hi"}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={SAMPLE[direction]}
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="forge-button-secondary" onClick={paste}>
                  <ClipboardPaste className="h-4 w-4" aria-hidden="true" /> Paste
                </button>
                <button type="button" className="forge-button-secondary" onClick={() => setInput("")} disabled={!input}>
                  <Eraser className="h-4 w-4" aria-hidden="true" /> Clear
                </button>
                <button type="button" className="forge-button-secondary" onClick={() => setInput(SAMPLE[direction])}>
                  Try a sample
                </button>
              </div>
            </div>

            <div className="flex justify-center lg:pt-9">
              <button
                type="button"
                className="forge-icon-button border border-border"
                onClick={swap}
                aria-label="Swap direction and move the result into the input"
                title="Swap direction"
              >
                <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={outputId} className="text-sm font-medium">{outputLabel}</label>
                <span className="text-xs text-muted-foreground font-mono">
                  {outputCounts.words} words · {outputCounts.characters} characters
                </span>
              </div>
              <textarea
                id={outputId}
                ref={outputRef}
                className="forge-input kd-pane mt-2"
                data-encoding={fromKruti ? "unicode" : "kruti"}
                data-font-missing={!fromKruti && krutiPaneMissingFont ? "true" : undefined}
                lang={fromKruti ? "hi" : undefined}
                value={output}
                readOnly
                spellCheck={false}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="forge-button" onClick={copy} disabled={!output}>
                  <Copy className="h-4 w-4" aria-hidden="true" /> Copy result
                </button>
                <button type="button" className="forge-button-secondary" onClick={download} disabled={!output}>
                  <Download className="h-4 w-4" aria-hidden="true" /> Download .txt
                </button>
              </div>
            </div>
          </div>

          <p className="mt-3 min-h-5 text-sm text-muted-foreground" role="status" aria-live="polite">{status}</p>

          {/* A short summary for screen readers; the full lists below are not read on every keystroke. */}
          <p className="sr-only" role="status" aria-live="polite">
            {[
              looksReversed ? "The text looks like the other encoding." : "",
              report && report.unsupported.length > 0 ? `${report.unsupported.length} characters have no Kruti Dev glyph.` : "",
              report && report.lossy.length > 0 ? `${report.lossy.length} characters change slightly.` : "",
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
          {looksReversed && (
            <p className="mt-2 rounded-md border border-border bg-secondary px-3 py-2 text-sm">
              {fromKruti ? "This looks like Unicode Hindi, not Kruti Dev." : "This looks like Kruti Dev (or English) text, not Unicode Hindi."}{" "}
              <button type="button" className="underline underline-offset-4" onClick={() => navigate(ROUTE_FOR[fromKruti ? "unicode-to-kruti" : "kruti-to-unicode"])}>
                Switch direction
              </button>
            </p>
          )}

          {report && report.unsupported.length > 0 && (
            <p className="mt-2 rounded-md border border-border px-3 py-2 text-sm">
              Kruti Dev 010 has no glyph for{" "}
              <span className="font-mono">{report.unsupported.slice(0, 20).join(" ")}</span>
              {report.unsupported.length > 20 ? " and more" : ""}. These are left unchanged and will show as Hindi letters in the Kruti Dev font, so
              retype or remove them before printing.
            </p>
          )}
          {report && report.lossy.length > 0 && (
            <p className="mt-2 rounded-md border border-border px-3 py-2 text-sm">
              <span className="font-mono">{report.lossy.join(" ")}</span> become the closest Kruti Dev glyph and come back slightly different.
            </p>
          )}

          {krutiPaneMissingFont && (
            <p className="mt-2 text-sm text-muted-foreground">
              Kruti Dev 010 is not installed on this device, so the Kruti Dev box shows English letters. That is normal: the text is
              correct and turns into Hindi wherever the Kruti Dev 010 font is selected. The Unicode box is not affected.
            </p>
          )}
        </section>

        <LazyAdSlot placement="inContent" />

        <section className="panel p-5 sm:p-7 space-y-3" aria-labelledby="kd-what">
          <h2 id="kd-what" className="text-xl font-medium">Kruti Dev and Unicode in one minute</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Kruti Dev 010 is a pre-Unicode font. Each Hindi shape sits in the slot of an English character, so a file typed in Kruti Dev
            only looks like Hindi on computers that have the font. Unicode Hindi stores real Devanagari letters, which is why it works in
            Google search, on phones, in WhatsApp and in every modern app. Many government offices, courts and typing exams still use
            Kruti Dev, so documents often need to move between the two.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The tricky part is order. Kruti Dev follows the Remington typewriter: the short i matra (ि) is typed before its letter and the reph
            (र्) after its syllable. Unicode stores both in spoken order. SparowType moves them correctly inside conjuncts, for example
            <span className="kd-devanagari"> स्त्रि, कार्य, कीर्ति </span> and <span className="kd-devanagari">आर्थिक</span>.
          </p>
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="kd-how">
          <h2 id="kd-how" className="text-xl font-medium">How to use it</h2>
          <ol className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground list-decimal pl-5">
            <li>Choose the direction: Kruti Dev to Unicode, or Unicode (Mangal) to Kruti Dev.</li>
            <li>Paste your text into the left box. The result appears on the right as you type.</li>
            <li>Copy the result or download it as a text file.</li>
            <li>For Kruti Dev output, select the Kruti Dev 010 font in Word or your editor after pasting.</li>
          </ol>
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="kd-issues">
          <h2 id="kd-issues" className="text-xl font-medium">Common problems</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground list-disc pl-5">
            <li>The Kruti Dev text looks like English letters: the Kruti Dev 010 font is not selected or not installed.</li>
            <li>English words inside Kruti Dev turn into Hindi letters: Kruti Dev has no English glyphs, so keep English text in a different font.</li>
            <li>Text copied from a PDF converts badly: many PDFs store Kruti Dev glyphs out of order. Copy from the original Word file when you can.</li>
            <li>Curly quotes from Microsoft Word are understood as the same half letters the straight keys type (श्, ष्).</li>
          </ul>
        </section>

        {seo?.faq && seo.faq.length > 0 && (
          <section className="panel p-5 sm:p-7" aria-labelledby="kd-faq">
            <h2 id="kd-faq" className="text-xl font-medium">Questions</h2>
            <dl className="mt-3 space-y-4">
              {seo.faq.map((item) => (
                <div key={item.q}>
                  <dt className="text-sm font-medium">{item.q}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section className="panel p-5 sm:p-7" lang="hi" aria-labelledby="kd-hindi">
          <h2 id="kd-hindi" className="text-xl font-medium kd-devanagari">कृतिदेव से यूनिकोड कन्वर्टर</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground kd-devanagari">
            अपना कृतिदेव 010 टेक्स्ट ऊपर वाले बॉक्स में पेस्ट करें और तुरंत यूनिकोड (मंगल) हिंदी पाएं। छोटी इ की मात्रा और रेफ अपने आप सही जगह पर
            आ जाते हैं। उल्टी दिशा के लिए स्वैप बटन दबाएं। आपका टेक्स्ट किसी सर्वर पर नहीं भेजा जाता।
          </p>
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="kd-next">
          <h2 id="kd-next" className="text-xl font-medium">Practise Hindi typing</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Preparing for a Hindi typing exam in Kruti Dev, Remington or Mangal? Take a timed test with exam-style scoring.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link className="forge-button" to="/hindi-typing-test">Hindi typing test</Link>
            <Link className="forge-button-secondary" to="/typing-test">English typing test</Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
