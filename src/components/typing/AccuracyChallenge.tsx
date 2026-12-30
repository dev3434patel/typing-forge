import { Link, useInRouterContext } from "react-router-dom";
import {
  ACCURACY_CHALLENGE_GOAL,
  type AccuracyChallengeState,
  type AccuracyChallengeSummary,
} from "@/lib/accuracy-challenge";

function formatGlyph(value: string): string {
  if (value === " ") return "space";
  if (value === "\n") return "enter";
  if (value === "\t") return "tab";
  return value.replace(/ /g, "␣");
}

function formatErrorRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "0.0%";
  const pct = rate * 100;
  if (pct < 100 && pct >= 99.95) return "99.9%";
  return `${pct.toFixed(1)}%`;
}

export interface AccuracyChallengeProps {
  state: AccuracyChallengeState;
  finished?: boolean;
  summary?: AccuracyChallengeSummary | null;
}

export function AccuracyChallenge({
  state,
  finished = false,
  summary = null,
}: AccuracyChallengeProps) {
  const inRouter = useInRouterContext();
  const count = state.completed
    ? ACCURACY_CHALLENGE_GOAL
    : finished
      ? state.best
      : state.current;

  return (
    <section
      aria-label="Accuracy challenge"
      className="rounded-xl border border-border bg-card px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-medium">
            Accuracy challenge
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {summary ? "untimed local practice" : "local practice"}
            </span>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {state.completed
              ? "25 right letters in a row. Goal reached."
              : finished
                ? `Best chain: ${state.best} of ${ACCURACY_CHALLENGE_GOAL} correct characters.`
                : "25 correct characters in a row, including spaces."}
          </p>
        </div>
        <span className="font-mono text-sm tabular-nums">
          {count}
          <span className="text-muted-foreground">
            {" "}
            / {ACCURACY_CHALLENGE_GOAL}
          </span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={
          state.completed
            ? "Completed accuracy challenge"
            : finished
              ? "Most right letters in a row"
              : "Right letters in a row"
        }
        aria-valuenow={count}
        aria-valuemin={0}
        aria-valuemax={ACCURACY_CHALLENGE_GOAL}
        className="mt-3 h-1 rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${(count / ACCURACY_CHALLENGE_GOAL) * 100}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {state.completed || finished
          ? "Your accuracy and your race result still count every key you pressed."
          : "After a mistake you begin again at 0. Deleting does not undo it."}
      </p>

      {summary && (
        <div
          className="mt-4 border-t border-border pt-4"
          data-testid="accuracy-challenge-analysis"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              No time limit · {summary.correctAttempts} of {summary.totalAttempts}{" "}
              characters matched ({summary.totalErrors}{" "}
              {summary.totalErrors === 1 ? "error" : "errors"})
            </span>
            {summary.totalErrors > 0 && summary.learnHref && (
              inRouter ? (
                <Link
                  to={summary.learnHref}
                  data-testid="accuracy-challenge-learn-link"
                  className="font-medium text-primary underline underline-offset-4"
                >
                  Practice weak keys ({summary.focusKeys.map(formatGlyph).join(", ")}) in Learn
                </Link>
              ) : (
                <a
                  href={summary.learnHref}
                  data-testid="accuracy-challenge-learn-link"
                  className="font-medium text-primary underline underline-offset-4"
                >
                  Practice weak keys ({summary.focusKeys.map(formatGlyph).join(", ")}) in Learn
                </a>
              )
            )}
          </div>

          {summary.errors.length > 0 && (
            <div className="mt-3" data-testid="accuracy-challenge-errors">
              <h3 className="text-xs font-medium text-foreground">
                Your mistakes (typed and right letter)
              </h3>
              <ul className="mt-2 space-y-1 text-xs">
                {summary.errors.map((err, idx) => (
                  <li
                    key={`${err.index}-${idx}`}
                    data-testid="accuracy-challenge-error-item"
                    className="flex flex-wrap items-baseline gap-1.5 font-mono"
                  >
                    <span className="text-muted-foreground">
                      #{err.index + 1}
                    </span>
                    <span className="text-destructive">
                      Typed <kbd>{formatGlyph(err.typed)}</kbd>
                    </span>
                    <span className="text-muted-foreground">·</span>
                    <span>
                      expected <kbd>{formatGlyph(err.expected)}</kbd>
                    </span>
                    {err.prevExpected !== null && (
                      <span className="text-muted-foreground">
                        (after <kbd>{formatGlyph(err.prevExpected)}</kbd>)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {summary.perKey.length > 0 && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-medium text-foreground">
                  Mistakes for each key
                </h3>
                <table
                  aria-label="Mistakes for each key"
                  data-testid="accuracy-challenge-key-table"
                  className="mt-2 w-full text-left text-xs tabular-nums"
                >
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-1 pr-2 font-normal">Key</th>
                      <th className="py-1 pr-2 font-normal">Errors</th>
                      <th className="py-1 pr-2 font-normal">Attempts</th>
                      <th className="py-1 font-normal">Error rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.perKey.map((row) => (
                      <tr
                        key={row.key}
                        data-key-stat={row.key}
                        className="border-b border-border/50 font-mono"
                      >
                        <td className="py-1 pr-2">{formatGlyph(row.key)}</td>
                        <td className="py-1 pr-2">{row.errors}</td>
                        <td className="py-1 pr-2">{row.attempts}</td>
                        <td className="py-1">{formatErrorRate(row.errorRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {summary.perBigram.length > 0 && (
                <div>
                  <h3 className="text-xs font-medium text-foreground">
                    Mistakes for each pair of letters
                  </h3>
                  <table
                    aria-label="Mistakes for each pair of letters"
                    data-testid="accuracy-challenge-bigram-table"
                    className="mt-2 w-full text-left text-xs tabular-nums"
                  >
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-1 pr-2 font-normal">Bigram</th>
                        <th className="py-1 pr-2 font-normal">Errors</th>
                        <th className="py-1 pr-2 font-normal">Attempts</th>
                        <th className="py-1 font-normal">Error rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.perBigram.map((row) => (
                        <tr
                          key={row.bigram}
                          data-bigram-stat={row.bigram}
                          className="border-b border-border/50 font-mono"
                        >
                          <td className="py-1 pr-2">{formatGlyph(row.bigram)}</td>
                          <td className="py-1 pr-2">{row.errors}</td>
                          <td className="py-1 pr-2">{row.attempts}</td>
                          <td className="py-1">{formatErrorRate(row.errorRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <span role="status" aria-live="polite" className="sr-only">
        {state.completed ? "Accuracy goal complete." : ""}
      </span>
    </section>
  );
}
