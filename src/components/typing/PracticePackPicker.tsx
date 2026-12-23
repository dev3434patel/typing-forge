import { useRef, useState } from "react";
import { FileDown, FileUp } from "lucide-react";
import { PRACTICE_PACK_FORMAT, PRACTICE_PACK_LIMITS, PRACTICE_PACK_VERSION, parsePracticePack, serializePracticePack, type PracticePack } from "@/lib/practice-pack";

/**
 * Open and save practice packs for custom practice. Files are read and written in the
 * browser only. The format is documented in docs/CONTENT_PACKS.md.
 */
export default function PracticePackPicker({ text, language, onPick }: {
  text: string;
  /** Language tag written into a saved pack. */
  language: string;
  onPick: (text: string, language: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [pack, setPack] = useState<PracticePack | null>(null);
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const tell = (value: string, failure = false) => { setMessage(value); setFailed(failure); };
  const pick = (source: PracticePack, id: string) => {
    const passage = source.passages.find((item) => item.id === id);
    if (!passage) return;
    setSelected(id);
    onPick(passage.text, source.language);
  };
  const open = async (chosen: File | undefined) => {
    if (!chosen) return;
    try {
      if (chosen.size > PRACTICE_PACK_LIMITS.fileBytes) throw new Error("The file is larger than 1 MB.");
      const next = parsePracticePack(await chosen.text());
      setPack(next);
      pick(next, next.passages[0].id);
      tell(`Opened ${next.title}. ${next.passages.length === 1 ? "1 passage" : `${next.passages.length} passages`}.`);
    } catch (cause) {
      tell(cause instanceof Error ? cause.message : "This file could not be opened.", true);
    }
  };
  const save = () => {
    try {
      const first = text.trim().split(/\s+/u).slice(0, 5).join(" ").slice(0, 60);
      const json = serializePracticePack({
        format: PRACTICE_PACK_FORMAT, version: PRACTICE_PACK_VERSION, title: "My practice pack", language,
        passages: [{ id: "passage-1", title: first, text }],
      });
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "practice-pack.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      tell("Saved practice-pack.json. Anyone can open it here to practice the same passage.");
    } catch (cause) {
      tell(cause instanceof Error ? cause.message : "This passage could not be saved.", true);
    }
  };
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-medium">Practice packs</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        A pack is a small file of passages, for a class or a friend. It is read on this device and not uploaded.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <button type="button" className="forge-button-secondary" onClick={() => file.current?.click()}>
          <FileUp size={16} aria-hidden="true" /> Open a pack
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Practice pack file"
          onChange={(event) => {
            void open(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button type="button" className="forge-button-secondary" disabled={!text.trim()} onClick={save}>
          <FileDown size={16} aria-hidden="true" /> Save as a pack
        </button>
        {pack && (
          <label className="min-w-0 max-w-full text-sm">
            Passage from {pack.title}
            <select className="forge-input mt-1 min-h-11" value={selected} onChange={(event) => pick(pack, event.target.value)}>
              {pack.passages.map((passage) => <option key={passage.id} value={passage.id}>{passage.title}</option>)}
            </select>
          </label>
        )}
      </div>
      <p role={failed ? "alert" : "status"} className={`mt-3 text-sm ${failed ? "text-destructive" : "text-muted-foreground"}`}>{message}</p>
    </div>
  );
}
