import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { drawCertificate, downloadCertificatePdf, downloadCertificatePng, NAME_LIMIT } from "@/components/hindi/certificate-draw";
import { finished } from "@/lib/finished";
import type { SessionResult } from "@/lib/typing-core";
import { certificateOf } from "./result-certificate";

/** A practice certificate for one finished test. It is drawn here, and the name is neither stored nor sent. */
export default function ResultCertificate({ result }: { result: SessionResult }) {
  const [name, setName] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drawing = certificateOf(result, name);
  const ready = name.trim().length > 1;
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    const data = certificateOf(result, name.trim() || "Your name");
    if (canvas.current && data) void drawCertificate(canvas.current, data);
  }, [result, name]);
  if (!drawing) return null;
  const save = (run: typeof downloadCertificatePdf) => {
    if (!canvas.current) return;
    run(canvas.current, drawing);
    finished("download", { kind: "certificate", name: "Typing certificate", nameHi: "टाइपिंग प्रमाणपत्र", wpm: drawing.netWpm, accuracy: drawing.accuracy });
  };
  return (
    <section className="panel p-5 sm:p-6" aria-label="Typing certificate">
      <h2 className="font-medium">Your typing certificate</h2>
      <label className="mt-4 block text-sm">
        Name on the certificate
        <input ref={input} className="forge-input mt-2 block max-w-md" value={name} maxLength={NAME_LIMIT} autoComplete="name" onChange={(event) => setName(event.target.value)} />
      </label>
      <p role="status" className="mt-2 text-sm text-muted-foreground">{name.length >= NAME_LIMIT ? `All ${NAME_LIMIT} letters are used. Shorten the name if its end is missing.` : `Up to ${NAME_LIMIT} letters.`}</p>
      <canvas ref={canvas} className="mt-5 w-full max-w-3xl rounded-md border border-border" style={{ aspectRatio: "1754 / 1240", height: "auto" }} role="img" aria-label="Certificate preview" />
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="forge-button" disabled={!ready} onClick={() => save(downloadCertificatePdf)}>
          <Download size={15} />
          Download PDF
        </button>
        <button type="button" className="forge-button-secondary" disabled={!ready} onClick={() => save(downloadCertificatePng)}>
          Download picture
        </button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        For practice. It is not an official certificate and is not issued by any exam body. Your name stays on this device.
      </p>
    </section>
  );
}
