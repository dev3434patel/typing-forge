import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  formatAccuracyDisplay,
  formatWpmDisplay,
  fromSessionResult,
} from "@/domain/metrics/canonical";
import {
  inspectSessionEvidence,
  metricLedger,
  replayAtActiveTime,
} from "@/lib/session-diagnostics";
import { activeOffset, type SessionResult } from "@/lib/typing-core";
const value = (n: number | null, suffix = "") =>
  n === null ? "Unavailable" : `${n.toFixed(1)}${suffix}`;
const reasons: Record<string, string> = {
  "complete-correct": "Correct completed word",
  "partial-prefix": "Correct prefix at cutoff",
  "incorrect-word": "Word contains an error",
  untyped: "Not reached",
  skipped: "Skipped target",
  "extra-word": "Beyond the target",
};

function Inspection({ result }: { result: SessionResult }) {
  const proof = useMemo(() => inspectSessionEvidence(result), [result]);
  const [tab, setTab] = useState<"words" | "replay">("words");
  const [position, setPosition] = useState(0),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [page, setPage] = useState(0);
  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(),
        elapsed = now - previous;
      previous = now;
      setPosition((current) =>
        Math.min(result.elapsedMs, current + elapsed * speed),
      );
    }, 100);
    const stopWhenHidden = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", stopWhenHidden);
    };
  }, [playing, result.elapsedMs, speed]);
  useEffect(() => {
    if (position >= result.elapsedMs) setPlaying(false);
  }, [position, result.elapsedMs]);
  const replay = useMemo(() => {
    if (proof.status === "unavailable" || tab !== "replay") return null;
    try {
      return replayAtActiveTime(result, position);
    } catch {
      return null;
    }
  }, [result, position, proof.status, tab]);
  const words = proof.words.filter((word) => word.reason !== "untyped");
  const visibleWords = words.slice(page * 25, (page + 1) * 25);
  return (
    <div className="mt-6 border-t pt-5 space-y-5">
      <div role="status" className="text-sm">
        <p className="font-medium">
          {proof.status === "matches"
            ? "Counted again: the result is the same"
            : proof.status === "mismatch"
              ? "Counted again: the numbers differ"
              : "Replay unavailable"}
        </p>
        <p className="text-muted-foreground text-xs mt-2">
          Your keys were counted a second time on this device, and the numbers
          were compared. This does not prove who typed.
        </p>
        {proof.differences.length > 0 && (
          <ul className="mt-3 list-disc pl-5 text-destructive">
            {proof.differences.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Evidence view"
      >
        <button
          className="forge-chip"
          aria-pressed={tab === "words"}
          onClick={() => {
            setTab("words");
            setPlaying(false);
          }}
        >
          Word credit
        </button>
        <button
          className="forge-chip"
          aria-pressed={tab === "replay"}
          onClick={() => setTab("replay")}
        >
          Replay edits
        </button>
      </div>
      {tab === "words" &&
        (words.length ? (
          <>
            <p className="text-xs text-muted-foreground">
              The speed counts only words that are right. A word with a mistake
              counts nothing, even when most of its letters are right. Words you
              did not reach are not shown.
            </p>
            <div
              className="max-w-full overflow-x-auto"
              role="region"
              aria-label="Word credit table"
              tabIndex={0}
            >
              <table className="w-full text-left text-xs min-w-[560px]">
                <caption className="sr-only">
                  Letters counted, word by word
                </caption>
                <thead>
                  <tr>
                    {[
                      "Word",
                      "You typed",
                      "Letters counted",
                      "Space counted",
                      "Reason",
                    ].map((label) => (
                      <th key={label} scope="col" className="p-2 border-b">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleWords.map((word) => (
                    <tr key={word.index}>
                      <td className="p-2 border-b font-mono whitespace-pre-wrap break-all">
                        {word.targetWord || "—"}
                      </td>
                      <td className="p-2 border-b font-mono whitespace-pre-wrap break-all">
                        {word.typedWord || "—"}
                      </td>
                      <td className="p-2 border-b">{word.wordCredit}</td>
                      <td className="p-2 border-b">{word.separatorCredit}</td>
                      <td className="p-2 border-b">
                        {reasons[word.reason] || word.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button
                className="forge-button-secondary"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                Previous words
              </button>
              <span>
                Page {page + 1} of {Math.max(1, Math.ceil(words.length / 25))}
              </span>
              <button
                className="forge-button-secondary"
                disabled={(page + 1) * 25 >= words.length}
                onClick={() => setPage(page + 1)}
              >
                Next words
              </button>
              <span>
                Together: {result.metrics.creditedUnits} letters
              </span>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            There is no list of words for free writing, code or an untouched
            passage.
          </p>
        ))}
      {tab === "replay" && (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            The text as it grew, not a film of your keys.
            The slider uses active time; explicit pauses are excluded. Replay
            runs locally and sends no additional data.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className="forge-button-secondary"
              disabled={!result.elapsedMs || proof.status === "unavailable"}
              onClick={() => {
                if (position >= result.elapsedMs) setPosition(0);
                setPlaying(!playing);
              }}
            >
              {playing ? "Pause replay" : "Play replay"}
            </button>
            <label className="text-xs">
              Replay speed{" "}
              <select
                className="bg-background border rounded min-h-11 p-2 ml-2"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
              >
                {[0.5, 1, 2].map((n) => (
                  <option value={n} key={n}>
                    {n}×
                  </option>
                ))}
              </select>
            </label>
            <output className="text-xs font-mono">
              {(position / 1000).toFixed(1)} /{" "}
              {(result.elapsedMs / 1000).toFixed(1)} seconds
            </output>
          </div>
          <label className="text-xs block">
            Replay position
            <input
              aria-label="Replay position"
              type="range"
              min={0}
              max={1000000}
              step={1}
              disabled={result.elapsedMs <= 0 || proof.status === "unavailable"}
              value={
                result.elapsedMs > 0
                  ? Math.round((position / result.elapsedMs) * 1000000)
                  : 0
              }
              className="w-full accent-[var(--forge-accent)] my-3"
              onChange={(event) => {
                setPlaying(false);
                setPosition(
                  (Number(event.target.value) / 1000000) * result.elapsedMs,
                );
              }}
            />
          </label>
          <div
            aria-label="Replayed transcript"
            className="rounded-lg border p-4 bg-background min-h-28 max-h-64 overflow-auto font-mono text-sm whitespace-pre-wrap break-all"
          >
            {replay ? (
              <>
                {replay.finalText.slice(0, 1000) || (
                  <span className="text-muted-foreground">
                    No retained text at this point.
                  </span>
                )}
                {replay.finalText.length > 1000 &&
                  "… (preview limited to 1,000 letters)"}
              </>
            ) : (
              "This position could not be replayed."
            )}
          </div>
          {replay && (
            <p className="text-xs text-muted-foreground">
              At this point: {replay.metrics.insertionAttempts} letters typed · {replay.metrics.deletionActions} deletions ·{" "}
              {value(replay.metrics.inputAccuracy, "%")} input accuracy.
            </p>
          )}
          <details className="text-xs">
            <summary className="cursor-pointer min-h-9">
              Every step
            </summary>
            <p className="text-muted-foreground my-2">
              Showing the first 100 events through this position. JSON export
              contains all retained evidence.
            </p>
            <div
              className="max-w-full overflow-auto max-h-64"
              role="region"
              aria-label="Recorded edit event table"
              tabIndex={0}
            >
              <table className="w-full text-left">
                <thead>
                  <tr>
                    {["Active time", "Edit", "Input", "Source"].map((label) => (
                      <th scope="col" className="p-2" key={label}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.events
                    .filter(
                      (event) =>
                        activeOffset(event.offsetMs, result.pauseIntervals) <=
                        position,
                    )
                    .slice(0, 100)
                    .map((event) => (
                      <tr key={event.sequence}>
                        <td className="p-2">
                          {(
                            activeOffset(
                              event.offsetMs,
                              result.pauseIntervals,
                            ) / 1000
                          ).toFixed(3)}
                          s
                        </td>
                        <td className="p-2">{event.type}</td>
                        <td className="p-2 font-mono whitespace-pre-wrap break-all">
                          {event.text
                            ? JSON.stringify(event.text)
                            : `range ${event.start}–${event.end}`}
                        </td>
                        <td className="p-2">{event.provenance}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

export function ResultEvidence({ result }: { result: SessionResult }) {
  const [expanded, setExpanded] = useState(false);
  const [howMeasuredOpen, setHowMeasuredOpen] = useState(false);
  const m = result.metrics,
    ledger = metricLedger(result),
    canonical = useMemo(() => fromSessionResult(result), [result]);
  const formattedInputAccuracy = formatAccuracyDisplay(m.inputAccuracy, {
    allCorrect: m.incorrectAttempts === 0,
  });
  const formattedFinalAccuracy = formatAccuracyDisplay(m.finalTextAccuracy, {
    allCorrect: m.incorrect === 0 && m.extra === 0 && m.missed === 0,
  });
  const formattedNetWpm = formatWpmDisplay(m.wpm, result.elapsedMs, 1);
  const formattedRawWpm = formatWpmDisplay(m.rawWpm, result.elapsedMs, 1);
  const formulas = [
    [
      "Input accuracy",
      ledger.isTargeted && m.insertionAttempts
        ? `${m.correctAttempts} correct ÷ ${m.insertionAttempts} letters typed × 100 = ${formattedInputAccuracy}`
        : "This kind of practice has no accuracy.",
    ],
    [
      "Final text accuracy",
      ledger.isTargeted && ledger.finalDenominator
        ? `${m.correct} correct ÷ ${ledger.finalDenominator} letters reached × 100 = ${formattedFinalAccuracy}`
        : "No letters were reached.",
    ],
    [
      "WPM",
      m.wpm === null
        ? "This kind of practice has no speed."
        : `${m.creditedUnits} letters of correct words ÷ 5 ÷ ${ledger.displayMinutes} minutes = ${formattedNetWpm === "—" ? "— (< 2.0s)" : `${formattedNetWpm} WPM`}`,
    ],
    [
      "Raw WPM",
      `${m.retainedUnits} letters in the final text ÷ 5 ÷ ${ledger.displayMinutes} minutes = ${formattedRawWpm === "—" ? "— (< 2.0s)" : `${formattedRawWpm} WPM`}`,
    ],
    [
      "Speed with corrected letters",
      `${m.insertionAttempts} letters typed ÷ 5 ÷ ${ledger.displayMinutes} minutes = ${value(m.attemptRate)} WPM`,
    ],
    [
      "KSPC (keystrokes per character)",
      canonical.KSPC !== null
        ? `(${canonical.charKeystrokes} letter keys + ${canonical.F} corrections) ÷ ${m.retainedUnits} letters in the final text = ${canonical.KSPC.toFixed(2)}`
        : "No letters in the final text.",
    ],
  ];
  return (
    <section className="panel min-w-0 p-5 sm:p-6" aria-label="Score explanation">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">Every number, explained</h2>
          <p className="text-xs text-muted-foreground mt-2">
            Input accuracy counts every key you pressed. Final text accuracy looks
            only at the text that was left. The numbers here are rounded; an
            exported file has them exactly.
          </p>
        </div>
        <Link
          to="/keyboard-lab"
          className="text-xs text-primary min-h-9 inline-flex items-center"
        >
          Check your keyboard →
        </Link>
      </div>
      <dl className="grid sm:grid-cols-2 gap-5 mt-5">
        {formulas.map(([label, formula]) => (
          <div key={label}>
            <dt className="text-xs font-medium">{label}</dt>
            <dd className="text-xs text-muted-foreground mt-2 leading-relaxed font-mono break-words">
              {formula}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground leading-relaxed mt-5">
        {ledger.isTargeted ? (
          <>
            {m.incorrectAttempts} wrong keys stay in the input accuracy, even when
            you corrected them. The final text has {m.incorrect}{" "}
            incorrect, {m.extra} extra and {m.missed} missed letters.{" "}
            {m.untyped} letters you did not reach are left out.
          </>
        ) : (
          <>
            Free writing has no given text, so there is nothing to be right or
            wrong about and no accuracy.
          </>
        )}{" "}
        Deleting is not counted as typing.
      </p>
      <p className="text-xs text-muted-foreground leading-relaxed mt-2">
        WPM counts the letters of correct words, not all your speed times
        accuracy. The number of letters can differ from the number of keys
        after corrections or skipped words. Consistency tells how even your
        rhythm was, by SparowTyping’s own formula. Other sites work it out
        differently, so do not compare it with theirs.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          className="forge-button-secondary"
          aria-expanded={howMeasuredOpen}
          onClick={() => setHowMeasuredOpen(!howMeasuredOpen)}
        >
          How was this measured?
        </button>
        <button
          type="button"
          className="forge-button-secondary"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Hide the check of this test" : "Check this test key by key"}
        </button>
      </div>
      {howMeasuredOpen && (
        <div
          className="mt-5 border-t pt-5 space-y-3"
          aria-label="Soukoreff and MacKenzie error breakdown"
        >
          <p className="text-xs text-muted-foreground leading-relaxed">
            Canonical error taxonomy follows Soukoreff &amp; MacKenzie (CHI
            2003), separating corrected errors from uncorrected errors in the
            final text so <code>TER = CER + UER</code>. Accuracy display uses{" "}
            <code>formatAccuracyDisplay</code> (values below 100 never round up
            to 100%).
          </p>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <dt className="text-xs font-medium">Total Error Rate (TER)</dt>
              <dd className="text-xs font-mono text-muted-foreground mt-1">
                {canonical.TER.toFixed(2)}% (INF {canonical.INF} + IF{" "}
                {canonical.IF}) ÷ {canonical.C + canonical.INF + canonical.IF}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium">
                Corrected Error Rate (CER)
              </dt>
              <dd className="text-xs font-mono text-muted-foreground mt-1">
                {canonical.CER.toFixed(2)}% ({canonical.IF} fixed errors)
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium">
                Uncorrected Error Rate (UER)
              </dt>
              <dd className="text-xs font-mono text-muted-foreground mt-1">
                {canonical.UER.toFixed(2)}% ({canonical.INF} remaining in text)
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium">KSPC</dt>
              <dd className="text-xs font-mono text-muted-foreground mt-1">
                {canonical.KSPC !== null ? canonical.KSPC.toFixed(2) : "—"} (C=
                {canonical.C}, F={canonical.F})
              </dd>
            </div>
          </dl>
        </div>
      )}
      {expanded && <Inspection result={result} />}
    </section>
  );
}
