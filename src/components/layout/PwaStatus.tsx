import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, WifiOff, X } from "lucide-react";
import {
  applyPwaUpdate,
  getPwaState,
  startPwa,
  subscribePwa,
} from "@/lib/pwa";
export function PwaStatus() {
  const state = useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
  const [updateLater, setUpdateLater] = useState(false);
  useEffect(() => startPwa(), []);
  useEffect(() => {
    if (!state.updateAvailable) setUpdateLater(false);
  }, [state.updateAvailable]);
  // Only offline and update notices show here. The "Install app" suggestion
  // was removed from every page; installing is still offered on /offline.
  if (!state.offline && (!state.updateAvailable || updateLater)) return null;
  return (
    <aside
      className="pwa-status mx-5 mt-4 rounded-xl border bg-card px-4 py-3 text-sm sm:mx-8"
      aria-label="App availability"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        {state.offline ? (
          <>
            <p className="flex items-center gap-2" role="status">
              <WifiOff className="size-4 shrink-0" aria-hidden="true" /> Offline
              · practice and local saving can continue with downloaded app
              files.
            </p>
            <Link
              to="/offline"
              className="min-h-11 inline-flex items-center text-primary underline underline-offset-4"
            >
              Offline information
            </Link>
          </>
        ) : (
          <>
            <p className="flex-1 basis-56" role="status">
              An app update is ready. Finish or export current practice before
              reloading.
            </p>
            <button className="forge-button-secondary" onClick={applyPwaUpdate}>
              <RefreshCw className="size-4" aria-hidden="true" /> Reload to
              update
            </button>
            <button
              className="forge-icon-button"
              aria-label="Remind me about the update later"
              onClick={() => setUpdateLater(true)}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
