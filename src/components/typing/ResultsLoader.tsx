import { useEffect, useState, type ComponentType } from "react";
import type { SessionResultsProps } from "./SessionResults";

/** Kept after the first load, so that later results open without a waiting text. */
let loaded: ComponentType<SessionResultsProps> | null = null;
const load = () =>
  import("./SessionResults").then(
    (module) => (loaded = module.SessionResults),
  );

/** Fetch the results screen while the visitor types, so that it is there when the test ends. */
// eslint-disable-next-line react-refresh/only-export-components
export const prepareSessionResults = () => void load().catch(() => undefined);

/**
 * The results screen comes in its own file. When that file cannot be loaded (connection lost, or a site
 * update during the test), the numbers of the finished test stay on screen instead of an error page.
 */
export function ResultsLoader(props: SessionResultsProps) {
  const [Results, setResults] =
      useState<ComponentType<SessionResultsProps> | null>(() => loaded),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (loaded) {
      setResults(() => loaded);
      return;
    }
    let active = true;
    setFailed(false);
    load().then(
      (component) => active && setResults(() => component),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);
  if (Results) return <Results {...props} />;
  if (!failed)
    return (
      <p className="panel p-10 text-muted-foreground" role="status">
        Preparing your session results…
      </p>
    );
  const { wpm, inputAccuracy } = props.result.metrics;
  return (
    <section className="panel p-6" aria-label="Short result">
      <h2 className="font-medium">
        {wpm === null ? "—" : Math.round(wpm)} words per minute ·{" "}
        {inputAccuracy === null ? "—" : Math.round(inputAccuracy)}% accuracy
      </h2>
      <p className="text-sm text-muted-foreground mt-2" role="alert">
        Your test is finished. The full report could not be loaded. Check your
        connection and try again.
      </p>
      {props.saveStatus && (
        <p className="text-sm text-muted-foreground mt-2">
          {props.saveStatus.message}
        </p>
      )}
      <div className="flex flex-wrap gap-3 mt-5">
        <button
          className="forge-button"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Try again
        </button>
        <button className="forge-button-secondary" onClick={props.onRestart}>
          Next test
        </button>
      </div>
    </section>
  );
}
