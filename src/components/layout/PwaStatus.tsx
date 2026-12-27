import { useEffect, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { WifiOff } from "lucide-react";
import { getPwaState, startPwa, subscribePwa } from "@/lib/pwa";
export function PwaStatus() {
  const state = useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
  useEffect(() => startPwa(), []);
  // Only the offline notice shows here. New versions install by themselves and
  // are used from the next page load; installing is offered on /offline.
  if (!state.offline) return null;
  return (
    <aside
      className="pwa-status mx-5 mt-4 rounded-xl border bg-card px-4 py-3 text-sm sm:mx-8"
      aria-label="App availability"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2" role="status">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" /> Offline ·
          practice and local saving can continue with downloaded app files.
        </p>
        <Link
          to="/offline"
          className="min-h-11 inline-flex items-center text-primary underline underline-offset-4"
        >
          Offline information
        </Link>
      </div>
    </aside>
  );
}
