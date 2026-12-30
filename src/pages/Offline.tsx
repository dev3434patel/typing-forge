import { useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { isBackendConfigured } from "@/services/php-api";
import {
  checkPwaDownload,
  clearPwaDownload,
  getPwaState,
  installPwa,
  subscribePwa,
} from "@/lib/pwa";
export default function Offline() {
  const state = useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
  const [busy, setBusy] = useState(false);
  const clear = async () => {
    setBusy(true);
    try {
      await clearPwaDownload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-4xl space-y-8">
        <div>
          <p className="eyebrow">Offline</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-semibold">
            Typing without internet
          </h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
            Once the site is loaded on this device, you can open the tests, the lessons and the typing guide without internet. Your results are counted and saved as always.
          </p>
        </div>
        <section className="panel p-5 sm:p-7" aria-labelledby="offline-status">
          <h2 id="offline-status" className="text-lg font-medium">
            This device
          </h2>
          <p className="mt-3 text-sm leading-relaxed" role="status">
            {state.message}
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            Connection: {state.offline ? "offline" : "online"} · Loaded:{" "}
            {state.phase === "ready"
              ? "yes"
              : state.phase === "preparing"
                ? "on its way"
                : state.phase === "error"
                  ? "did not work"
                  : "not yet"}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              className="forge-button-secondary"
              disabled={busy || state.offline}
              onClick={() => void checkPwaDownload()}
            >
              Check again
            </button>
            {state.installAvailable && (
              <button
                className="forge-button-secondary"
                onClick={() => void installPwa()}
              >
                Install app
              </button>
            )}
            <button
              className="forge-button-secondary"
              disabled={busy}
              onClick={() => void clear()}
            >
              {busy ? "Removing…" : "Remove the copy"}
            </button>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Removing the copy does not delete your results, settings or account. To load it again, open this page with internet and press “Check again”.
          </p>
        </section>
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="panel p-5 sm:p-7">
            <h2 className="text-lg font-medium">Works without internet</h2>
            <ul className="mt-4 list-disc pl-5 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li>Tests by time and by number of words.</li>
              <li>Lessons, keyboard pictures and your results.</li>
              <li>Your own text, as long as the page is open.</li>
              <li>Saving results as a file or a picture.</li>
            </ul>
          </div>
          <div className="panel p-5 sm:p-7">
            <h2 className="text-lg font-medium">Needs internet</h2>
            <ul className="mt-4 list-disc pl-5 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li>Signing in and everything in your account.</li>
              {isBackendConfigured && (
                <>
                  <li>Ranked tests and the rankings.</li>
                  <li>Races with other people.</li>
                </>
              )}
              <li>
                Getting a new version of the site.
              </li>
            </ul>
          </div>
        </section>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-lg font-medium">This is not a backup</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            When a device runs out of room, the browser may delete the site and your results. A private window forgets everything when you close it. Save results you want to keep as a file. What you type without internet goes to your account when you are connected again.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Only the public files of the site are loaded, never your sign-in or personal data. You do not have to install anything; a normal browser tab is enough.
          </p>
          <Link
            className="text-primary underline underline-offset-4 mt-3 min-h-11 inline-flex items-center"
            to="/privacy"
          >
            What is stored where
          </Link>
        </section>
        <div className="flex flex-wrap gap-4">
          <Link className="forge-button" to="/">
            Open typing practice
          </Link>
          <Link className="forge-button-secondary" to="/learn">
            Open the lessons
          </Link>
          <Link className="forge-button-secondary" to="/settings">
            Save your results as a file
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
