import { lazy } from "react";

const MARK = "sparowtype-page-reloaded";

/**
 * A page of the site. When its files do not arrive although there is internet (a server may close the whole connection after
 * a quick change of pages), they are asked for again, and at last the address is loaded anew, once. A test that was running
 * has ended by then, because its page was left. Without internet the error page says so.
 */
export async function fetchPage<T>(load: () => Promise<T>, reload = () => location.reload(), waits = [600, 1800]): Promise<T> {
  const from = location.pathname;
  /** Somebody who went on to another page is not disturbed there. The page is asked for again when they come back to it. */
  const here = async () => { while (location.pathname !== from) await new Promise((go) => setTimeout(go, 400)); };
  for (const wait of [...waits, 0]) {
    try {
      const page = await load();
      forget();
      return page;
    } catch (error) {
      if (navigator.onLine === false) throw error;
      if (wait) {
        await new Promise((go) => setTimeout(go, wait));
        await here();
      }
      else {
        await here();
        if (!remember()) throw error;
        reload();
        return new Promise<T>(() => {});
      }
    }
  }
  throw new Error("unreachable");
}

function forget() {
  try { sessionStorage.removeItem(MARK); } catch { /* no storage, no reload either */ }
}
/** False when this address was already loaded anew, or when that cannot be noted: never go round in circles. */
function remember(): boolean {
  try {
    if (sessionStorage.getItem(MARK) === location.pathname) return false;
    sessionStorage.setItem(MARK, location.pathname);
    return true;
  } catch { return false; }
}

export const lazyPage: typeof lazy = (load) => lazy(() => fetchPage(load));
