import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { lazy } from "@/common/part";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  RotateCcw,
  Download,
  Trophy,
  CheckCircle2,
  Cloud,
  AlertCircle,
  Lock,
  ChevronDown,
} from "lucide-react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SessionResult } from "@/lib/typing-core";
import type { SaveStatus } from "@/hooks/useTestResults";
import { useSessionHistory } from "@/hooks/useTestResults";
import { LAYOUTS, getContentPack, type LayoutId } from "@/lib/content-packs";
import { HARD_CONTENT_VERSION } from "@/lib/content-policy";
import { finishedSession, type Work } from "@/lib/finished";
import { openAccount, SHARED_ACCOUNT } from "@/lib/shared-account";
import { signedInAs } from "@/account/memory";
import { cn } from "@/lib/utils";
import { learningEvidenceFromResult } from "@/lib/learning-evidence";
import { sessionView } from "@/services/history-model";
import { ResultEvidence } from "./ResultEvidence";
import { CERTIFICATE_SECONDS, certificateOf } from "./result-certificate";
import { SessionInsightsPanel } from "@/components/analytics/SessionInsightsPanel";
import { privateShareProjection } from "@/domain/analytics/dashboard";
import { renderShareCard } from "@/domain/analytics/share-card";
import {
  formatAccuracyDisplay,
  formatWpmDisplay,
} from "@/domain/metrics/canonical";
const ResultCertificate = lazy(() => import("./ResultCertificate"));
/** Somebody who reads the details wants them after the next test too. Until the page is closed. */
let detailsWereOpen = false;
/** The saved reasons and ends are names for the program; a visitor reads these. */
const WHY_NOT_BEST: Record<string, string> = {
  "Unstandardized or private practice content": "Your own text or free writing cannot be a personal best.",
  "Fixed passage has no stable public content identity": "This text cannot be compared with other tests.",
  "Explicitly paused practice": "You took a pause, so this is not a personal best.",
  "Monotonic clock anomaly": "The clock of this device jumped during the test, so the time is not certain.",
  "Wall clock ordering anomaly": "The clock of this device was changed during the test, so the time is not certain.",
  "Target extension followed out-of-target attempts": "You typed past the end of the text.",
  "Assisted input": "Words came from pasting, autocorrect or suggestions, so this is not a personal best.",
  "Repeated target": "You knew this text already, so this is not a personal best.",
  "Incomplete timed session": "You stopped before the time was up.",
  "Free writing practice": "Free writing has no speed for correct words.",
  "Partial target": "You did not finish the text.",
  "Grapheme segmentation unavailable": "This browser cannot separate the letters of every script, so the count may differ.",
};
const ENDED: Record<string, string> = {
  timeout: "The time was up",
  completed: "The text was finished",
  manual: "You ended the test",
  abandoned: "Left before the end",
};
const display = (value: number | null, digits = 0) =>
  value === null ? "—" : value.toFixed(digits);
function exportResult(result: SessionResult) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `sparowtyping-session-${result.clientSessionId}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function workOf({ configuration: c, metrics }: SessionResult): Work {
  const seconds = c.durationMs ? Math.round(c.durationMs / 1000) : null;
  const lesson = c.mode === "learn" || c.mode === "learning";
  const coding = c.codeLanguage ? `: ${c.codeLanguage}` : "";
  const [name, nameHi] = lesson ? ["Lesson", "पाठ"]
    : c.mode === "custom" ? ["Your own text", "आपका अपना टेक्स्ट"]
    : {
        time: seconds ? [`${seconds} seconds`, `${seconds} सेकंड`] : ["Timed test", "समय वाला टेस्ट"],
        words: c.wordCount ? [`${c.wordCount} words`, `${c.wordCount} शब्द`] : ["Words", "शब्द"],
        quote: ["Quote", "उद्धरण"],
        code: [`Code${coding}`, `कोड${coding}`],
        zen: c.scoringPolicy === "free" ? ["Free writing", "मुक्त लेखन"] : ["Prompted practice", "दिए गए शब्दों का अभ्यास"],
        race: ["Race", "रेस"],
      }[c.mode];
  return { kind: lesson ? "lesson" : "test", name, nameHi, wpm: metrics.wpm, accuracy: metrics.inputAccuracy };
}
export interface SessionResultsProps {
  result: SessionResult;
  onRestart: () => void;
  onRepeat?: () => void;
  saveStatus?: SaveStatus;
  onRetrySave?: () => void;
  onCloudConsent?: () => void;
  quickRestart?: boolean;
}
export function SessionResults({
  result,
  onRestart,
  onRepeat,
  saveStatus,
  onRetrySave,
  onCloudConsent,
  quickRestart = false,
}: SessionResultsProps) {
  const root = useRef<HTMLElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (quickRestart) root.current?.focus({ preventScroll: true });
  }, [quickRestart, result.clientSessionId]);
  // The ads that left during the test may come back (lib/ads/work-time.ts).
  useEffect(() => {
    finishedSession(result.clientSessionId, workOf(result));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.clientSessionId]);
  const { records } = useSessionHistory();
  const [details, setDetails] = useState(detailsWereOpen),
    [certificate, setCertificate] = useState(false);
  const [showRaw, setShowRaw] = useState(false),
    [showErrors, setShowErrors] = useState(true),
    [notice, setNotice] = useState("");
  const m = result.metrics,
    config = result.configuration;
  // Free writing has no text to compare with: only the speed can be told, and it is that of all letters.
  const free = config.scoringPolicy === "free";
  const speed = free ? m.rawWpm : m.wpm;
  const seconds = free ? result.timeSeries.map((point) => ({ ...point, wpm: point.rawWpm })) : result.timeSeries;
  const comparable = records
    .map(sessionView)
    .filter(
      (view) =>
        view.record.clientSessionId !== result.clientSessionId &&
        view.comparisonKey === result.comparisonKey &&
        view.personalBestEligible &&
        view.wpm !== null,
    );
  const previousBest = comparable.length
    ? Math.max(...comparable.map((view) => view.wpm!))
    : null;
  const personalBest =
    result.eligibility.eligible &&
    m.wpm !== null &&
    previousBest !== null &&
    m.wpm > previousBest;
  const keyStats = useMemo(() => {
    const keys = new Map<string, { correct: number; total: number }>();
    result.characters
      .filter((c) => c.expected && c.status !== "untyped")
      .forEach((c) => {
        const key = c.expected!.toLocaleLowerCase();
        const v = keys.get(key) ?? { correct: 0, total: 0 };
        v.total++;
        if (c.status === "correct") v.correct++;
        keys.set(key, v);
      });
    return keys;
  }, [result]);
  const layout =
    LAYOUTS[(config.keyboardLayout ?? "qwerty") as LayoutId] ?? LAYOUTS.native;
  const keyboardColumns = Math.max(1, ...layout.rows.map((row) => row.length));
  const attemptStats = new Map<string, { correct: number; total: number }>();
  learningEvidenceFromResult(result).attempts.forEach((attempt) => {
    if (!attempt.expected) return;
    const key = attempt.expected.toLocaleLowerCase();
    const stats = attemptStats.get(key) ?? { correct: 0, total: 0 };
    stats.total++;
    if (attempt.correct) stats.correct++;
    attemptStats.set(key, stats);
  });
  const weakest = Array.from(attemptStats)
    .filter(([, stats]) => stats.correct < stats.total)
    .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)
    .slice(0, 5);
  const weakKeys = weakest.map(([key]) => key.trim()).join("");
  const lessonUrl = `/learn?${new URLSearchParams({ keys: weakKeys, source: result.clientSessionId, language: config.language || "en", layout: config.keyboardLayout || "qwerty", retest: `/?retest=${result.clientSessionId}` }).toString()}`;
  const sourceRecord =
    typeof config.settings?.sourceResultId === "string"
      ? records.find(
          (record) => record.clientSessionId === config.settings.sourceResultId,
        )
      : null;
  const sourceResult = sourceRecord?.candidate as SessionResult | undefined;
  const idleSeconds =
    result.timeSeries
      .filter((point) => point.localWpm === 0)
      .reduce((total, point) => total + point.bucketDurationMs, 0) / 1000;
  const insight = free
    ? m.insertionAttempts > 0
      ? `You wrote ${m.retainedUnits} ${m.retainedUnits === 1 ? "letter" : "letters"} and deleted ${m.deletedUnits}.`
      : "Nothing was typed in this test."
    : m.incorrectAttempts > 0
      ? `${m.incorrectAttempts} wrong ${m.incorrectAttempts === 1 ? "key counts" : "keys count"} in your accuracy. You deleted ${m.deletedUnits} ${m.deletedUnits === 1 ? "letter" : "letters"}.`
      : m.insertionAttempts > 0
        ? "Every key was right. Keep this rhythm in your next test."
        : "Nothing was typed in this test.";
  const canCertify = certificateOf(result, "") !== null;
  const share = async () => {
    try {
      const shareProjection = privateShareProjection(result);
      await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser cannot make the picture.");
      const styles = getComputedStyle(document.documentElement);
      const color = (name: string, fallback: string) =>
        styles.getPropertyValue(`--forge-${name}`).trim() || fallback;
      renderShareCard(ctx, shareProjection, color);
      canvas.toBlob((blob) => {
        if (!blob) {
          setNotice("The picture could not be made. Save the data as a file instead.");
          return;
        }
        const url = URL.createObjectURL(blob),
          a = document.createElement("a");
        a.href = url;
        a.download = "sparowtyping-result.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice("The picture is in your downloads. It shows only numbers, not your text.");
      });
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Image export failed.",
      );
    }
  };
  const grid = ([
    [
      "Correct WPM",
      m.correctCharacterWpm,
      "All correct letters ÷ 5 ÷ minutes, also those in words with a mistake. The large number above counts correct words only.",
    ],
    ["Raw WPM", m.rawWpm, "All letters left in the text ÷ 5 ÷ minutes, right or wrong."],
    [
      "Attempt rate",
      m.attemptRate,
      "All letters you typed ÷ 5 ÷ minutes, also those you deleted.",
    ],
    [
      "Consistency",
      m.consistency,
      "How even your speed was. Needs at least five seconds and five letters.",
    ],
    [
      "5s burst",
      m.peakFiveSecondWpm,
      "Your fastest five seconds.",
    ],
    [
      "Final accuracy",
      m.finalTextAccuracy,
      "How correct the text was at the end, after your corrections.",
    ],
    [
      "Duration",
      result.elapsedMs / 1000,
      "The time of the test, without pauses you took with the pause button.",
    ],
  ] as const).filter(([label]) => !free || !["Correct WPM", "Raw WPM", "Final accuracy"].includes(label));
  return (
    <section
      ref={root}
      tabIndex={quickRestart ? -1 : undefined}
      aria-label="Session results"
      aria-describedby={quickRestart ? "results-restart-hint" : undefined}
      className="forge-appear min-w-0 space-y-6 outline-none"
      onKeyDown={(event) => {
        if (
          quickRestart &&
          event.target === event.currentTarget &&
          event.key === "Tab" &&
          !event.shiftKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          nextButton.current?.focus();
        }
      }}
    >
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <p className="eyebrow">Session complete</p>
          <p className="text-sm text-muted-foreground mt-2">
            {workOf(result).name} · {getContentPack(config.language || "en").label}
            {config.contentRevision === HARD_CONTENT_VERSION && " · hard words"}
          </p>
        </div>
        {personalBest && (
          <span className="inline-flex gap-2 items-center rounded-full text-primary text-xs px-4 py-2 border border-primary/40">
            <Trophy size={15} />
            Personal best · +{(m.wpm! - previousBest!).toFixed(1)} wpm
          </span>
        )}
      </div>
      {/* At the top, so Tab → Enter never has to scroll through the whole report. */}
      <div className="flex flex-wrap items-center gap-3">
        <button ref={nextButton} className="forge-button" onClick={onRestart}>
          <RotateCcw size={16} />
          Next test
        </button>
        {onRepeat && !free && (
          <button className="forge-button-secondary" onClick={onRepeat}>
            Repeat passage
          </button>
        )}
        {quickRestart && (
          <p id="results-restart-hint" className="keyboard-hint text-xs text-muted-foreground">
            Tab → Enter starts the next test.
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-6 py-5 sm:py-7">
        <div>
          <p className="eyebrow">Speed</p>
          <div className="font-mono font-medium text-primary tracking-tighter text-6xl sm:text-8xl mt-3">
            {formatWpmDisplay(speed, result.elapsedMs)}
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            {config.scoringPolicy === "code"
              ? "words per minute, counted in correct characters"
              : free
                ? "words per minute, counted in all characters"
                : "words per minute, correct words only"}
          </p>
        </div>
        <div>
          <p className="eyebrow">Accuracy</p>
          <div className="font-mono font-medium tracking-tighter text-5xl sm:text-7xl mt-5">
            {m.inputAccuracy === null
              ? "—"
              : formatAccuracyDisplay(m.inputAccuracy, {
                  allCorrect:
                    m.insertionAttempts > 0 && m.incorrectAttempts === 0,
                }).replace(/%$/, "")}
            {m.inputAccuracy !== null && (
              <span className="text-2xl text-muted-foreground">%</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            {m.inputAccuracy === null
              ? "not measured in free writing"
              : `${m.correctAttempts} of ${m.insertionAttempts} typed characters correct`}
          </p>
        </div>
      </div>
      {sourceResult && (
        <div className="panel p-5 text-sm">
          <h2 className="font-medium">The same text once more</h2>
          <p className="text-muted-foreground mt-2">
            Same passage and settings. WPM:{" "}
            {formatWpmDisplay(
              sourceResult.metrics.wpm,
              sourceResult.elapsedMs,
              1,
            )}{" "}
            → {formatWpmDisplay(m.wpm, result.elapsedMs, 1)}. Input accuracy:{" "}
            {formatAccuracyDisplay(sourceResult.metrics.inputAccuracy, {
              allCorrect:
                sourceResult.metrics.insertionAttempts > 0 &&
                sourceResult.metrics.incorrectAttempts === 0,
            })}{" "}
            →{" "}
            {formatAccuracyDisplay(m.inputAccuracy, {
              allCorrect: m.insertionAttempts > 0 && m.incorrectAttempts === 0,
            })}
            .
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            You knew this text already, so a better number here does not yet mean that you are faster on a new one.
          </p>
        </div>
      )}
      {m.insertionAttempts > 0 && m.inputAccuracy !== null && (
        <section className="panel p-5 sm:p-6" aria-label="Keys to practise">
          <h2 className="font-medium">
            {weakest.length
              ? "Keys to practise"
              : m.incorrectAttempts > 0
                ? "Your mistakes were extra letters, not wrong keys"
                : "No mistakes in this test"}
          </h2>
          {weakest.length > 0 && (
            <>
              <ul className="mt-4 flex flex-wrap gap-2">
                {weakest.map(([key, stats]) => (
                  <li key={key} className="flex min-w-16 flex-col items-center rounded-lg border px-3 py-2">
                    <span className="font-mono text-xl">{key === " " ? "Space" : key === "\n" ? "Enter" : key === "\t" ? "Tab" : key}</span>
                    <span className="mt-1 text-xs text-muted-foreground">
                      {stats.total - stats.correct} of {stats.total} wrong
                    </span>
                  </li>
                ))}
              </ul>
              {weakKeys && (
                <Link className="forge-button-secondary mt-4" to={lessonUrl}>
                  Practise these keys
                  <ArrowRight size={14} />
                </Link>
              )}
            </>
          )}
        </section>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!free && (
          <button className="forge-button-secondary" onClick={() => void share()}>
            <Download size={15} />
            Share image
          </button>
        )}
        {canCertify && (
          <button
            className="forge-button-secondary"
            aria-expanded={certificate}
            onClick={() => setCertificate(!certificate)}
          >
            <Award size={15} />
            Get certificate
          </button>
        )}
        {config.mode === "time" && (config.durationMs ?? 0) < CERTIFICATE_SECONDS * 1000 && (
          <p className="text-xs text-muted-foreground">
            A test of 60 seconds or more also gives you a certificate.
          </p>
        )}
        {!canCertify && config.mode === "time" && (config.durationMs ?? 0) >= CERTIFICATE_SECONDS * 1000 && (
          <p className="text-xs text-muted-foreground">
            No certificate for this one: it needs a full test on new text, without pauses, pasted or autocorrected words.
          </p>
        )}
      </div>
      <p role="status" className="text-xs text-muted-foreground empty:hidden">
        {notice}
      </p>
      {certificate && (
        <Suspense fallback={<p role="status" className="panel p-5 text-sm text-muted-foreground">Preparing the certificate…</p>}>
          <ResultCertificate key={result.clientSessionId} result={result} />
        </Suspense>
      )}
      <section
        className="panel p-4 sm:p-6"
        aria-label="Speed and mistakes over time"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className="text-sm font-medium">Speed during the test</h2>
          <div className="flex gap-3 text-xs">
            <span className="text-primary py-2">● WPM</span>
            {!free && (<>
            <button
              className="min-h-9"
              aria-pressed={showRaw}
              onClick={() => setShowRaw(!showRaw)}
            >
              {showRaw ? "●" : "○"} With mistakes
            </button>
            <button
              className="min-h-9 text-destructive"
              aria-pressed={showErrors}
              onClick={() => setShowErrors(!showErrors)}
            >
              {showErrors ? "●" : "○"} Mistakes
            </button>
            </>)}
          </div>
        </div>
        {result.timeSeries.length ? (
          <>
            <div className="h-56 min-w-0 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={seconds}
                  margin={{ left: -20, right: 0, top: 8, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="var(--forge-border)"
                    vertical={false}
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="seconds"
                    tickFormatter={(value: number) =>
                      Number(value).toFixed(
                        Number.isInteger(Number(value)) ? 0 : 1,
                      )
                    }
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    unit="s"
                    minTickGap={30}
                  />
                  <YAxis
                    yAxisId="speed"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                  />
                  <YAxis
                    yAxisId="errors"
                    orientation="right"
                    hide
                    domain={[0, "auto"]}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--forge-raised)",
                      border: "1px solid var(--forge-border)",
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                    labelFormatter={(label) =>
                      `${Number(label).toFixed(1)} seconds`
                    }
                    formatter={(value: number) =>
                      Number.isFinite(value) ? value.toFixed(1) : "—"
                    }
                  />
                  {showErrors && !free && (
                    <Bar
                      yAxisId="errors"
                      dataKey="errors"
                      name="Mistakes"
                      fill="var(--forge-error)"
                      opacity={0.45}
                      barSize={5}
                    />
                  )}
                  <Line
                    yAxisId="speed"
                    dataKey="wpm"
                    name="WPM"
                    stroke="var(--forge-accent)"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  {showRaw && (
                    <Line
                      yAxisId="speed"
                      dataKey="rawWpm"
                      name="WPM with mistakes"
                      stroke="var(--forge-muted)"
                      strokeWidth={1.5}
                      dot={false}
                      strokeDasharray="4 4"
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-3 text-xs text-muted-foreground">
              <summary className="cursor-pointer py-2">
                Show these numbers as a table
              </summary>
              <div className="max-h-48 overflow-auto">
                <table className="w-full text-left">
                  <caption className="sr-only">
                    Speed and mistakes, second by second
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Seconds</th>
                      <th scope="col">WPM</th>
                      {!free && <th scope="col">Raw</th>}
                      {!free && <th scope="col">Errors</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {seconds.map((point, i) => (
                      <tr key={i}>
                        <td>{point.seconds.toFixed(1)}</td>
                        <td>{display(point.wpm, 1)}</td>
                        {!free && <td>{display(point.rawWpm, 1)}</td>}
                        {!free && <td>{point.errors}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <p className="text-sm text-muted-foreground py-10">
            Type for at least one second to see the chart.
          </p>
        )}
      </section>
      {saveStatus && (
        <div
          role="status"
          className="flex flex-wrap gap-3 items-center panel px-5 py-4 text-xs text-muted-foreground"
        >
          {saveStatus.state === "synced" ? (
            <CheckCircle2 size={17} className="text-success" />
          ) : ["rejected", "retryable-error"].includes(saveStatus.state) ? (
            <AlertCircle size={17} className="text-destructive" />
          ) : (
            <Cloud size={17} />
          )}
          <span className="min-w-0 flex-1 break-words">
            {saveStatus.storageMode === "memory"
              ? "Not saved. Save it as a file before you close the page. "
              : ""}
            {saveStatus.message}
          </span>
          {["retryable-error", "auth-required", "queued"].includes(
            saveStatus.state,
          ) &&
            onRetrySave && (
              <button
                className="forge-button-secondary !min-h-9 !text-xs"
                onClick={onRetrySave}
              >
                Try to save again
              </button>
            )}
          {SHARED_ACCOUNT && saveStatus.state === "local-only" && result.ownerScope === "guest" && !signedInAs() && (
            <button className="forge-button-secondary !text-xs" onClick={openAccount}>
              Sign in
            </button>
          )}
          {config.privacy === "private-custom" &&
            onCloudConsent &&
            saveStatus.state === "local-only" &&
            result.ownerScope !== "guest" && (
              <button
                className="forge-button-secondary !text-xs"
                onClick={onCloudConsent}
              >
                <Lock size={13} />
                Save this text in my account too
              </button>
            )}
        </div>
      )}
      <button
        type="button"
        className="forge-button-secondary"
        aria-expanded={details}
        aria-controls="result-details"
        onClick={() => {
          detailsWereOpen = !details;
          setDetails(!details);
        }}
      >
        {details ? "Hide details" : "More details"}
        <ChevronDown size={15} className={details ? "rotate-180" : ""} aria-hidden="true" />
      </button>
      {details && (
        <div id="result-details" className="space-y-6">
      {/* Labels never wrap; the grid puts all seven on one row on desktop (see .result-metrics). */}
      <div className="result-metrics">
        {grid.map(([label, value, formula]) => (
          <div className="stat-card min-w-0 !p-4 lg:!p-3" key={label}>
            <p className="stat-label truncate !tracking-normal" title={label}>{label}</p>
            <p className="font-mono text-2xl mt-3 break-words">
              {label === "Final accuracy"
                ? value === null
                  ? "—"
                  : formatAccuracyDisplay(value, {
                      allCorrect:
                        m.incorrect === 0 && m.extra === 0 && m.missed === 0,
                    }).replace(/%$/, "")
                : label === "Correct WPM" || label === "Raw WPM"
                  ? formatWpmDisplay(value, result.elapsedMs, 0)
                  : display(value, label === "Duration" ? 1 : 0)}
              {["Consistency", "Final accuracy"].includes(label) &&
              value !== null ? (
                <span className="text-sm text-muted-foreground">%</span>
              ) : label === "Duration" ? (
                <span className="text-sm text-muted-foreground">s</span>
              ) : (
                ""
              )}
            </p>
            <details className="text-xs text-muted-foreground mt-3">
              <summary className="cursor-pointer whitespace-nowrap">How it’s measured</summary>
              <p className="mt-2 leading-relaxed">{formula}</p>
            </details>
          </div>
        ))}
      </div>
      <ResultEvidence result={result} />
      <div className={cn("grid gap-5", !free && "md:grid-cols-2")}>
        {!free && <section className="panel p-6">
          <h2 className="text-sm font-medium mb-4">
            What happened to the letters
          </h2>
          <div className="flex flex-wrap gap-5 font-mono text-lg">
            {[
              [m.correct, "correct"],
              [m.incorrect, "incorrect"],
              [m.extra, "extra"],
              [m.missed, "missed"],
            ].map(([value, label]) => (
              <span
                key={label}
                className={
                  label === "incorrect" || label === "extra"
                    ? "text-destructive"
                    : ""
                }
              >
                {value}
                <span className="block text-xs text-muted-foreground font-sans mt-1">
                  {label}
                </span>
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed mt-5">
            {m.untyped} not reached · {m.deletionActions} deletions ·{" "}
            {m.deletedUnits} letters deleted
          </p>
        </section>}
        <section className="panel p-6">
          <h2 className="text-sm font-medium mb-3">{free ? "What you wrote" : "Practice insight"}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {insight}
          </p>
          {idleSeconds >= 2 && (
            <p className="text-xs text-muted-foreground mt-3">
              You did not type for about {Math.round(idleSeconds)} seconds. These pauses count in your time.
            </p>
          )}
          {!free && <Link
            className="text-primary inline-flex gap-2 items-center text-sm mt-5 min-h-9"
            to={lessonUrl}
          >
            Build accuracy with a focused lesson
            <ArrowRight size={14} />
          </Link>}
        </section>
      </div>
      {layout.rows.length > 0 && !free && (
        <details className="panel p-6">
          <summary className="text-sm cursor-pointer font-medium">
            Final-text keyboard map
            <span className="block text-xs text-muted-foreground mt-1 font-normal">
              The letters left in your text. Keys you did not type have no colour.
            </span>
          </summary>
          <div className="flex flex-col items-center gap-2 mt-5">
            {layout.rows.map((row, i) => (
              <div className="flex w-full justify-center gap-1.5" key={i}>
                {row.map((key) => {
                  const stats = keyStats.get(key);
                  return (
                    <span
                      key={key}
                      title={
                        stats
                          ? `${key}: ${stats.correct}/${stats.total} right`
                          : `${key}: no observations`
                      }
                      className={cn(
                        "border rounded-lg min-w-0 max-w-10 h-9 sm:h-11 inline-flex shrink-0 items-center justify-center text-xs font-mono",
                        !stats
                          ? "text-muted-foreground"
                          : stats.correct < stats.total
                            ? "text-destructive bg-destructive/10 border-destructive/50"
                            : "text-foreground bg-secondary",
                      )}
                      style={{
                        width: `calc((100% - ${(keyboardColumns - 1) * 0.375}rem) / ${keyboardColumns})`,
                      }}
                    >
                      {key}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </details>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer py-3">
          About this test{" "}
          <ChevronDown className="inline ml-1" size={12} />
        </summary>
        <p className="mt-2 leading-relaxed">
          {result.eligibility.eligible
            ? "This test can become a personal best."
            : result.eligibility.reasons.map((reason) => WHY_NOT_BEST[reason] ?? reason).join(" · ")}
          
        </p>
        <p className="mt-2">
          {config.keyboardLayout || "qwerty"} ·{" "}
          {new Date(result.finishedAtWall).toLocaleString()} ·{" "}
          {ENDED[result.finishReason] ?? result.finishReason}
        </p>
      </details>
      {!free && <SessionInsightsPanel result={result} />}
          <button className="forge-button-secondary" onClick={() => exportResult(result)}>
            Export JSON
          </button>
        </div>
      )}
    </section>
  );
}
