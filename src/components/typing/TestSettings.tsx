import { useEffect, useRef, useState } from "react";
import {
  useTestStore,
  type TestMode,
  type TestDuration,
} from "@/stores/test-store";
import {
  Clock3,
  Type,
  Quote,
  Sparkles,
  Code2,
  FileText,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { CODE_LANGUAGES } from "@/lib/content-library";
import { CONTENT_PACKS } from "@/lib/content-packs";
import { loadHardWords } from "@/lib/content-policy";
import { useBack } from "@/common/useBack";
import { usePreferences } from "@/contexts/PreferencesContext";
const modes = [
  { value: "time", label: "Time", icon: Clock3 },
  { value: "words", label: "Words", icon: Type },
  { value: "quote", label: "Quote", icon: Quote },
  { value: "code", label: "Code", icon: Code2 },
  { value: "custom", label: "Custom", icon: FileText },
  { value: "zen", label: "Zen", icon: Sparkles },
] as const;
export function TestSettings() {
  const { settings, setSettings, status } = useTestStore(),
    { preferences, updatePreferences } = usePreferences(),
    [hardUnavailable, setHardUnavailable] = useState(false),
    // On a phone the words come first, and everything but the length of the test waits behind one button.
    [open, setOpen] = useState(false);
  useBack(open, () => setOpen(false));
  const hardAsked = useRef(0);
  useEffect(() => {
    if (!open) return;
    if (status === "running") return setOpen(false);
    // Closed by the tap that starts the typing, so the words do not move away under the first letter.
    // Not by focus: a new text can take the focus by itself while somebody still picks settings.
    const close = (event: MouseEvent) => {
      if ((event.target as Element).closest(".typing-workspace, [data-starts-typing]")) setOpen(false);
    };
    document.addEventListener("click", close, true);
    return () => document.removeEventListener("click", close, true);
  }, [open, status]);
  const chooseHard = () => {
    setHardUnavailable(false);
    const asked = ++hardAsked.current;
    loadHardWords().then(
      () => {
        // Normal was tapped while the hard words were on their way.
        if (asked !== hardAsked.current) return;
        // The lists can arrive late on a slow connection. A newer choice, a started test and a
        // result on screen all win. Every settings change creates a new settings object.
        const now = useTestStore.getState();
        if (now.status === "idle" && now.settings === settings) setSettings({ wordPool: "hard" });
      },
      () => setHardUnavailable(true),
    );
  };
  return (
    <section
      aria-label="Test configuration"
      className="test-toolbar"
      data-running={status === "running"}
      data-open={open}
    >
      <div className="flex items-center flex-wrap gap-1 justify-between">
        <div
          className="test-toolbar-modes flex flex-wrap gap-1"
          role="group"
          aria-label="Test mode"
        >
          {modes.map(({ value, label, icon: Icon }) => (
            <button
              className="forge-chip"
              aria-pressed={settings.mode === value}
              key={value}
              onClick={() => setSettings({ mode: value as TestMode })}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
          <button className="forge-chip" aria-label="Classic 60s: 200 common English words" title="One minute with the 200 most common English words" aria-pressed={settings.wordPool === 'classic200'} onClick={() => {
            if (settings.wordPool === 'classic200') setSettings({ wordPool: 'curated' });
            else { updatePreferences({ language: 'en' }); setSettings({ mode: 'time', duration: 60, wordPool: 'classic200', punctuation: false, numbers: false }); }
          }}>Classic 60s</button>
        </div>
        {["time", "words"].includes(settings.mode) && (
          <div
            className="test-toolbar-lengths flex gap-1 pl-2 border-l"
            role="group"
            aria-label={
              settings.mode === "time" ? "Test duration" : "Word count"
            }
          >
            {(settings.mode === "time"
              ? // The page for the 3 minute test shows its own length too.
                [...new Set([15, 30, 60, 120, settings.duration])].sort((a, b) => a - b)
              : [10, 25, 50, 100]
            ).map((value) => (
              <button
                className="forge-chip font-mono"
                aria-pressed={
                  (settings.mode === "time"
                    ? settings.duration
                    : settings.wordCount) === value
                }
                key={value}
                onClick={() =>
                  setSettings(
                    settings.mode === "time"
                      ? { duration: value as TestDuration }
                      : { wordCount: value },
                  )
                }
              >
                {value}
                <span className="sr-only">
                  {settings.mode === "time" ? "seconds" : "words"}
                </span>
              </button>
            ))}
          </div>
        )}
        {settings.mode === "quote" && (
          <div role="group" aria-label="Quote length" className="test-toolbar-lengths flex gap-1 pl-2 border-l">
            {(["short", "medium", "long"] as const).map((length) => (
              <button key={length} className="forge-chip" aria-pressed={settings.quoteLength === length} onClick={() => setSettings({ quoteLength: length })}>
                {length === "short" ? "Short" : length === "medium" ? "Medium" : "Long"}
              </button>
            ))}
          </div>
        )}
        {["code", "custom", "zen"].includes(settings.mode) && (
          <span className="test-toolbar-mode">{modes.find((mode) => mode.value === settings.mode)?.label}</span>
        )}
        <button
          type="button"
          className="test-toolbar-toggle forge-chip"
          aria-expanded={open}
          aria-controls="test-options"
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          {open ? "Close" : "Settings"}
        </button>
      </div>
      <div id="test-options" className="test-toolbar-options flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-2">
        {!(settings.mode === "zen" && settings.zenStyle === "free") && (
          <label
            className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground"
            title="A wrong key counts in your accuracy, but the text only moves on with the right one. These tests are compared separately."
          >
            <input
              type="checkbox"
              checked={settings.precisionMode}
              onChange={(event) =>
                setSettings({ precisionMode: event.target.checked })
              }
              className="h-4 w-4 accent-[var(--forge-accent)]"
            />
            Precision mode · stop on errors
          </label>
        )}
        {settings.mode === "zen" && (
          <div role="group" aria-label="Zen style">
            <button
              className="forge-chip !text-xs"
              aria-pressed={settings.zenStyle === "prompted"}
              onClick={() => setSettings({ zenStyle: "prompted" })}
            >
              Prompted practice
            </button>
            <button
              className="forge-chip !text-xs"
              aria-pressed={settings.zenStyle === "free"}
              onClick={() => setSettings({ zenStyle: "free" })}
            >
              Free writing
            </button>
          </div>
        )}
        {["time", "words", "zen"].includes(settings.mode) && (
          <>
            <label className="test-toolbar-select-label text-xs text-muted-foreground">
              Language
              <select
                aria-label="Language"
                className="test-toolbar-select"
                value={preferences.language}
                onChange={(e) =>
                  updatePreferences({ language: e.target.value })
                }
              >
                {CONTENT_PACKS.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <div role="group" aria-label="Word difficulty" className="flex items-center gap-1">
              <button
                className="forge-chip !text-xs"
                aria-pressed={settings.wordPool !== "hard"}
                onClick={() => {
                  hardAsked.current++;
                  if (settings.wordPool === "hard") setSettings({ wordPool: "curated" });
                }}
              >
                Normal
              </button>
              <button
                className="forge-chip !text-xs"
                title="Longer words with double letters, accents and awkward finger movements. Personal bests are kept separate from Normal."
                aria-pressed={settings.wordPool === "hard"}
                onClick={() => {
                  if (settings.wordPool !== "hard") chooseHard();
                }}
              >
                Hard
              </button>
            </div>
            <span className="hidden sm:block h-4 border-l mx-1" aria-hidden="true" />
            <button
              className="forge-chip !text-xs"
              aria-pressed={settings.punctuation}
              onClick={() =>
                setSettings({ punctuation: !settings.punctuation })
              }
            >
              <Plus size={12} />
              punctuation
            </button>
            <button
              className="forge-chip !text-xs"
              aria-pressed={settings.numbers}
              onClick={() => setSettings({ numbers: !settings.numbers })}
            >
              # numbers
            </button>
            {hardUnavailable && (
              <p role="alert" className="basis-full text-center text-xs text-destructive">
                Hard words could not be loaded. Check your connection and try again.
              </p>
            )}
          </>
        )}
        {settings.mode === "code" && (
          <>
            <label className="test-toolbar-select-label text-xs text-muted-foreground">
              Code language
              <select
                aria-label="Code language"
                className="test-toolbar-select"
                value={settings.codeLanguage}
                onChange={(e) => setSettings({ codeLanguage: e.target.value })}
              >
                {CODE_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={settings.tabIndents}
                onChange={(event) =>
                  setSettings({ tabIndents: event.target.checked })
                }
                className="h-4 w-4 accent-[var(--forge-accent)]"
              />
              Enable Tab indentation
            </label>
            <p className="test-toolbar-help text-xs text-muted-foreground">
              Exact whitespace · separate code metrics
            </p>
          </>
        )}
        {settings.mode === "quote" && (
          <p className="text-xs text-muted-foreground py-3">
            Complete a passage. Every correction remains part of your practice.
          </p>
        )}
        {settings.mode === "custom" && (
          <p className="text-xs text-muted-foreground py-3">
            Your own text. Stored on this device unless you choose to upload.
          </p>
        )}
      </div>
    </section>
  );
}
