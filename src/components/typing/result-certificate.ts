import type { CertificateDrawing } from "@/components/hindi/certificate-draw";
import { getContentPack } from "@/lib/content-packs";
import type { SessionResult } from "@/lib/typing-core";

/** Shorter tests say too little about how somebody types. */
export const CERTIFICATE_SECONDS = 60;

const languageName = (id: string) => {
  const label = getContentPack(id).label;
  try {
    return new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(id) ?? label;
  } catch {
    return label;
  }
};

/** What the certificate says about a result, or null when the result cannot have one. */
export function certificateOf(result: SessionResult, name: string): CertificateDrawing | null {
  const { configuration: config, metrics: m } = result;
  if (config.mode !== "time" || (config.durationMs ?? 0) < CERTIFICATE_SECONDS * 1000 || result.elapsedMs < (config.durationMs ?? 0)) return null;
  if (!result.eligibility.eligible || config.repeatedContent || m.wpm === null || m.rawWpm === null || m.inputAccuracy === null) return null;
  return {
    id: null,
    holderName: name.trim(),
    exam: "",
    layout: "",
    language: languageName(config.language ?? "en"),
    netWpm: m.wpm,
    grossWpm: m.rawWpm,
    accuracy: m.inputAccuracy,
    kdph: (m.insertionAttempts / result.elapsedMs) * 3_600_000,
    durationSeconds: (config.durationMs ?? 0) / 1000,
    takenAt: new Date(result.finishedAtWall).toISOString(),
  };
}
