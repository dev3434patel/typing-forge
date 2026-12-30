import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Keyboard,
  RotateCcw,
  ScanLine,
  Sparkles,
} from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useAuth } from "@/hooks/useAuth";
import { getContentPack } from "@/lib/content-packs";
import { cn } from "@/lib/utils";
import {
  LAB_LAYOUT_LABELS,
  LAB_ROWS,
  REFERENCE_MAPS,
  buildTransitionDrill,
  compareLabLayouts,
  createLabState,
  observeLabKeyDown,
  observeLabKeyUp,
  readBrowserLayout,
  releaseLabFocus,
  transitionSummary,
  type BrowserLayoutResult,
  type KeyboardMapNavigator,
} from "@/lib/keyboard-lab";

const keyName = (key: string) => (key === " " ? "Space" : key);
const fallbackLabel = (code: string) =>
  ({
    Backquote: "`",
    Minus: "−",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Semicolon: ";",
    ControlLeft: "Ctrl",
    ControlRight: "Ctrl",
    MetaLeft: "Meta",
    MetaRight: "Meta",
    AltLeft: "Alt",
    AltRight: "Alt",
    ShiftLeft: "Shift",
    ShiftRight: "Shift",
    CapsLock: "Caps",
    Backspace: "⌫",
    Enter: "Enter",
    Space: "Space",
  })[code] ?? code.replace(/^(Key|Digit)/, "");

export default function KeyboardLab() {
  const { preferences, updatePreferences } = usePreferences();
  const { user } = useAuth();
  const [state, setState] = useState(createLabState);
  const [browserLayout, setBrowserLayout] =
    useState<BrowserLayoutResult | null>(null);
  const [reading, setReading] = useState(false);
  const [focused, setFocused] = useState(false);
  const [selectedLayout, setSelectedLayout] = useState(preferences.layout);
  const [notice, setNotice] = useState("");
  const [lastSignal, setLastSignal] = useState("No key pressed yet.");
  const [surveyText, setSurveyText] = useState("");
  const [drillText, setDrillText] = useState("");
  const [chosenPair, setChosenPair] = useState<[string, string] | null>(null);
  const composition = useRef(false);
  const owner = user?.id ?? "guest";
  const requests = useRef({ generation: 0 });
  const survey = useRef<HTMLTextAreaElement>(null);
  const pack = getContentPack(preferences.language);

  useEffect(() => {
    const requestState = requests.current;
    requestState.generation++;
    setState(createLabState());
    setBrowserLayout(null);
    setReading(false);
    setSurveyText("");
    setDrillText("");
    setChosenPair(null);
    setNotice("");
    setLastSignal("No key pressed yet.");
    return () => {
      requestState.generation++;
    };
  }, [owner]);
  useEffect(() => {
    setSelectedLayout(preferences.layout);
  }, [preferences.layout]);
  const pairs = useMemo(() => transitionSummary(state), [state]);
  const measuredPairs = pairs.filter((pair) => pair.qualified);
  const mapping = useMemo(
    () =>
      browserLayout?.status === "available"
        ? { ...browserLayout.mapping, ...state.mapping }
        : state.mapping,
    [browserLayout, state.mapping],
  );
  const comparisons = useMemo(() => compareLabLayouts(mapping), [mapping]);
  const selectedComparison = comparisons.find(
    (result) => result.layout === selectedLayout,
  );
  const matchingLayouts = comparisons.filter(
    (result) => result.checked >= 6 && result.mismatches.length === 0,
  );
  const defaultPair: [string, string] = [
    pack.introductionOrder[0] ?? "e",
    pack.introductionOrder[1] ?? "r",
  ];
  const drillPair =
    chosenPair ??
    (measuredPairs[0]
      ? ([measuredPairs[0].from, measuredPairs[0].to] as [string, string])
      : defaultPair);
  const drill = buildTransitionDrill(...drillPair);
  const measuredCount = pairs.reduce(
    (total, pair) => total + pair.samplesMs.length,
    0,
  );

  async function requestLayout() {
    const generation = ++requests.current.generation;
    setReading(true);
    const result = await readBrowserLayout(
      navigator as unknown as KeyboardMapNavigator,
      window.isSecureContext,
    );
    if (generation !== requests.current.generation) return;
    setBrowserLayout(result);
    if (result.status === "available") {
      // A new browser snapshot replaces older layout hints, not key signals.
      setState((current) => ({ ...current, mapping: {} }));
    }
    setReading(false);
  }
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      event.currentTarget.blur();
      return;
    }
    const native = event.nativeEvent;
    setState((current) =>
      observeLabKeyDown(current, {
        code: event.code,
        key: event.key,
        at: performance.now(),
        repeat: event.repeat,
        isComposing: native.isComposing || composition.current,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      }),
    );
    setLastSignal(
      `${event.code || "Unknown key"} → ${keyName(event.key)}${event.repeat ? " · held down" : ""}${native.isComposing || composition.current ? " · part of a combined letter, not timed" : ""}. Caps Lock is ${event.getModifierState("CapsLock") ? "on" : "off"}.`,
    );
  }
  function reset() {
    requests.current.generation++;
    setReading(false);
    setState(createLabState());
    setBrowserLayout(null);
    setSurveyText("");
    setDrillText("");
    setChosenPair(null);
    setNotice("Everything is cleared.");
    setLastSignal("No key pressed yet.");
  }
  const inputProps = {
    onKeyDown: keyDown,
    onKeyUp: (event: KeyboardEvent<HTMLTextAreaElement>) =>
      setState((current) => observeLabKeyUp(current, event.code)),
    onFocus: () => {
      setFocused(true);
      setState(releaseLabFocus);
    },
    onBlur: () => {
      setFocused(false);
      composition.current = false;
      setState(releaseLabFocus);
    },
    onCompositionStart: () => {
      composition.current = true;
      setState(releaseLabFocus);
    },
    onCompositionEnd: () => {
      composition.current = false;
      setState(releaseLabFocus);
    },
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: false,
  };
  const targetKeys = [
    ...new Set(
      measuredPairs
        .slice(0, 3)
        .flatMap((pair) => [pair.from, pair.to])
        .filter((key) => pack.alphabet.includes(key)),
    ),
  ].join("");
  const learnLink = `/learn?${new URLSearchParams({ ...(targetKeys ? { keys: targetKeys } : {}), language: pack.id, layout: preferences.layout }).toString()}`;

  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-6xl space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow flex items-center gap-2">
              <Sparkles className="size-4" aria-hidden="true" /> A small lab for
              a smoother flow
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Know your input. Find your rhythm.
            </h1>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              See which keys reach the browser and which letters they write. Then find the pairs of letters that slow you down. Nothing here changes your typing results.
            </p>
          </div>
          <Button variant="outline" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden="true" /> Clear everything
          </Button>
        </div>

        <div
          className="grid gap-4 sm:grid-cols-3"
          aria-label="What was seen"
        >
          {[
            [
              "Keys seen", String(Object.keys(state.keys).length),
              "Different keys you pressed in a box of this page.",
            ],
            [
              "Pairs timed",
              String(measuredCount),
              "Two keys pressed within two seconds.",
            ],
            [
              "What is kept", "Nothing", "Your keys are forgotten when you leave this page.",
            ],
          ].map(([title, value, detail]) => (
            <section key={title} className="panel p-5">
              <h2 className="text-xs text-muted-foreground">{title}</h2>
              <p
                className="mt-3 text-2xl font-semibold tracking-tight"
                data-testid={
                  title === "Keys seen" ? "lab-key-count" : undefined
                }
              >
                {value}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {detail}
              </p>
            </section>
          ))}
        </div>

        <section className="panel p-5 sm:p-7" aria-labelledby="layout-title">
          <div className="flex flex-wrap justify-between items-start gap-5">
            <div className="max-w-xl">
              <h2
                id="layout-title"
                className="flex items-center gap-2 text-xl font-medium"
              >
                <ScanLine className="size-5 text-primary" aria-hidden="true" />{" "}
                Check your layout
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                The browser can tell which letter each key writes. Not every browser does this. It does not say which keyboard you own or which fingers you use.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={reading}
              onClick={() => void requestLayout()}
            >
              {reading ? "Asking…" : "Ask the browser"}
            </Button>
          </div>
          {browserLayout && (
            <p className="mt-4 text-sm" role="status">
              {browserLayout.status === "available"
                ? `The browser named ${Object.keys(browserLayout.mapping).length} keys. Ask again if you change the layout of your computer.`
                : browserLayout.message}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="space-y-2 text-sm">
              <label
                htmlFor="lab-reference-layout"
                className="block text-muted-foreground"
              >
                Compare with
              </label>
              <select
                id="lab-reference-layout"
                value={selectedLayout}
                onChange={(event) => {
                  setSelectedLayout(event.target.value);
                  setNotice("");
                }}
                className="h-10 rounded-lg border bg-background px-3"
              >
                {Object.entries(LAB_LAYOUT_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                updatePreferences({ layout: selectedLayout });
                setNotice(
                  `Practice layout set to ${LAB_LAYOUT_LABELS[selectedLayout]}. The layout of your computer stays as it is.`,
                );
              }}
            >
              <Check className="size-4" aria-hidden="true" /> Use this practice
              layout
            </Button>
          </div>
          <p
            className="mt-4 text-sm text-muted-foreground"
            data-testid="layout-agreement"
          >
            {selectedLayout === "native"
              ? "No comparison for your own layout. Your letters still work."
              : !selectedComparison?.checked
                ? "Nothing to compare yet. Type some letters without Shift, or ask the browser."
                : `${selectedComparison.matched} of ${selectedComparison.checked} letters are where this layout has them.${selectedComparison.mismatches.length ? "  You may be using another layout, or a variant of this one." : "  It looks like this layout."}`}
          </p>
          {matchingLayouts.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Layouts that fit so far:{" "}
              {matchingLayouts
                .map((item) => LAB_LAYOUT_LABELS[item.layout])
                .join(", ")}
              . Nothing changes until you press “Use this practice layout”.
            </p>
          )}
          {notice && (
            <p className="mt-3 text-sm text-primary" role="status">
              {notice}
            </p>
          )}
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="signals-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="signals-title"
              className="flex items-center gap-2 text-xl font-medium"
            >
              <Keyboard className="size-5 text-primary" aria-hidden="true" />{" "}
              Your keys
            </h2>
            <span className="text-xs text-muted-foreground" role="status">
              {focused
                ? "Watching this box"
                : "Click a box to begin"}
            </span>
          </div>
          <label htmlFor="keyboard-survey" className="block text-sm mt-5 mb-2">
            Try your keys
          </label>
          <textarea
            ref={survey}
            id="keyboard-survey"
            {...inputProps}
            value={surveyText}
            onChange={(event) => setSurveyText(event.target.value.slice(-4000))}
            rows={2}
            placeholder="Click here and press the keys you want to check."
            aria-describedby="lab-input-help lab-last-signal"
            className="w-full rounded-xl border bg-background p-4 font-mono text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p
            id="lab-input-help"
            className="mt-2 text-xs text-muted-foreground leading-relaxed"
          >
            Only the two boxes of this page watch your keys. Tab goes on, Shift + Tab goes back, Escape leaves the box. Do not type passwords here.
          </p>
          <p
            id="lab-last-signal"
            className="mt-3 min-h-10 break-words text-xs font-mono text-muted-foreground"
            aria-live="off"
          >
            {lastSignal}
          </p>
          <div
            className="mt-4 space-y-1.5 overflow-x-auto pb-3"
            role="region"
            tabIndex={0}
            aria-label="Keys pressed so far"
            aria-describedby="keyboard-observation-help"
          >
            <div className="min-w-[640px] space-y-1.5">
              {LAB_ROWS.map((row, rowIndex) => (
                <ul key={rowIndex} className="flex justify-center gap-1.5">
                  {row.map((code) => {
                    const observed = state.keys[code];
                    const label =
                      mapping[code] ?? REFERENCE_MAPS[selectedLayout]?.[code];
                    const display = keyName(label || fallbackLabel(code));
                    const status = observed?.pressed
                      ? "pressed"
                      : observed
                        ? "released"
                        : "not pressed yet";
                    return (
                      <li
                        key={code}
                        data-key-code={code}
                        title={`${code}: ${status}${observed ? `; pressed ${observed.presses} times, released ${observed.releases} times, ${observed.repeats} repeats; letters: ${observed.logicalKeys.map(keyName).join(", ")}` : ""}`}
                        className={cn(
                          "relative grid h-10 min-w-9 flex-1 place-items-center rounded-md border px-1 font-mono text-xs",
                          code === "Space" && "flex-[5]",
                          code === "Backspace" && "flex-[1.5]",
                          !observed && "text-muted-foreground",
                          observed &&
                            !observed.pressed &&
                            "border-primary/50 bg-primary/10 text-primary",
                          observed?.pressed &&
                            "bg-primary border-primary text-primary-foreground",
                        )}
                      >
                        <span aria-hidden="true">{display}</span>
                        <span className="sr-only">
                          {code}: {display}, {status}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ))}
            </div>
          </div>
          <p id="keyboard-observation-help" className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Grey: not pressed yet. Light: pressed before. Full colour: down now. Your keyboard may be arranged differently. A key that does not light up is not always broken: the computer or the browser may keep it for itself.
          </p>
          <dl className="mt-5 grid gap-3 text-xs sm:grid-cols-4">
            {[
              ["Repeats of a held key, not timed", state.repeats],
              [
                "Combined letters, not timed",
                state.compositionEvents,
              ],
              ["Shortcuts, not timed", state.shortcutEvents],
              ["Unknown keys", state.unidentifiedEvents],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-1 font-mono">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="panel p-5 sm:p-7" aria-labelledby="rhythm-title">
          <p className="eyebrow">Pairs of letters</p>
          <h2 id="rhythm-title" className="mt-3 text-xl font-medium">
            Practice the space between two keys.
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            How long do you take from one letter to the next? Once may be chance, so a pair counts after three times. The time shown is the middle one.
          </p>
          <div className="mt-6 rounded-xl border bg-background p-5">
            <p className="text-xs text-muted-foreground">
              {chosenPair
                ? "The pair you chose"
                : measuredPairs.length
                  ? "A pair that slows you down"
                  : `A pair to begin with (${pack.label})`}
            </p>
            <p
              className="mt-3 font-mono text-xl leading-loose tracking-wider break-words"
              data-testid="transition-drill"
              dir={pack.direction}
            >
              {drill}
            </p>
          </div>
          <label htmlFor="transition-input" className="block mt-5 mb-2 text-sm">
            Type the pairs here
          </label>
          <textarea
            id="transition-input"
            {...inputProps}
            value={drillText}
            onChange={(event) => setDrillText(event.target.value.slice(-4000))}
            rows={2}
            aria-describedby="transition-help"
            className="w-full rounded-xl border bg-background p-4 font-mono text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            dir={pack.direction}
          />
          <p
            id="transition-help"
            className="mt-2 text-xs leading-relaxed text-muted-foreground"
          >
            Type the line above at a pace that suits you. Held keys, combined letters, shortcuts, spaces and pauses of more than two seconds are left out. The table counts both boxes of this page.
          </p>
          <div
            className="mt-6 overflow-x-auto"
            role="region"
            tabIndex={0}
            aria-label="Times of your letter pairs"
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Pairs of letters and how long they took
              </caption>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-3 pr-4 font-normal" scope="col">
                    Pair
                  </th>
                  <th className="pb-3 pr-4 font-normal" scope="col">
                    Times
                  </th>
                  <th className="pb-3 pr-4 font-normal" scope="col">
                    Time between
                  </th>
                  <th className="pb-3 font-normal" scope="col">
                    Practice
                  </th>
                </tr>
              </thead>
              <tbody>
                {pairs.slice(0, 8).map((pair) => (
                  <tr
                    key={JSON.stringify([pair.from, pair.to])}
                    className="border-t"
                  >
                    <th className="py-3 pr-4 font-mono font-normal" scope="row">
                      {pair.from} → {pair.to}
                    </th>
                    <td className="py-3 pr-4">
                      {pair.samplesMs.length}
                      {!pair.qualified && (
                        <span className="block text-xs text-muted-foreground">
                          Need 3 for a suggestion
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      {Math.round(pair.medianMs)} ms
                    </td>
                    <td className="py-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Practise ${pair.from} to ${pair.to}`}
                        onClick={() => {
                          setChosenPair([pair.from, pair.to]);
                          setDrillText("");
                        }}
                      >
                        Use pair
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pairs.length === 0 && (
              <p className="py-5 text-sm text-muted-foreground">
                No pairs yet. Type a few letters in one of the boxes.
              </p>
            )}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
            <p className="max-w-xl text-xs text-muted-foreground">
              {targetKeys
                ? `Practise these letters in Learn: ${targetKeys.split("").join(", ")}.`
                : "Go on with a lesson that fits you."}
            </p>
            <Button asChild variant="outline">
              <Link to={learnLink}>
                Continue in Learn{" "}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
