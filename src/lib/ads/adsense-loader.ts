import type { AdsConfig } from "./config";

/**
 * Loads Google's adsbygoogle.js once, on demand. The same script serves the
 * Privacy & messaging consent message (Google's certified CMP) in the EEA, UK
 * and Switzerland, and US state privacy messages where configured, before any
 * ad request is personalised.
 */
declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
    googlefc?: { callbackQueue?: Array<unknown>; showRevocationMessage?: () => void };
    __tcfapi?: (
      command: string,
      version: number,
      callback: (data: { gdprApplies?: boolean; listenerId?: number } | boolean, success: boolean) => void,
      parameter?: unknown,
    ) => void;
  }
}

export const ADSENSE_SCRIPT_ORIGIN = "https://pagead2.googlesyndication.com";
let loading: Promise<boolean> | null = null;

export function adsenseScriptUrl(client: string): string {
  return `${ADSENSE_SCRIPT_ORIGIN}/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
}

/** Resolves false when the script is blocked (ad blocker, offline, CSP). */
export function loadAdSense(config: AdsConfig): Promise<boolean> {
  if (!config.enabled || typeof document === "undefined") return Promise.resolve(false);
  if (loading) return loading;
  loading = new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = adsenseScriptUrl(config.client);
    script.crossOrigin = "anonymous";
    script.dataset.sparowtypeAds = "";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return loading;
}

/** Fill the most recently inserted, still empty <ins class="adsbygoogle">. */
export function requestAdFill(): void {
  (window.adsbygoogle = window.adsbygoogle || []).push({});
}

function consentQueue(): Array<unknown> {
  const googlefc = (window.googlefc = window.googlefc || {});
  return (googlefc.callbackQueue = googlefc.callbackQueue || []);
}

/** Reopen Google's consent message so a visitor can change or withdraw consent. */
export function showPrivacyChoices(): void {
  consentQueue().push(() => window.googlefc?.showRevocationMessage?.());
}

/**
 * Report whether the visitor is in a region where the TCF consent message
 * applies (EEA, UK, Switzerland), once Google's consent API is ready.
 */
export function watchConsentRegion(report: (applies: boolean) => void): () => void {
  let live = true;
  consentQueue().push({
    CONSENT_API_READY: () => {
      window.__tcfapi?.("addEventListener", 2, (data, success) => {
        if (!success || typeof data !== "object") return;
        if (live) report(data.gdprApplies === true);
        if (data.listenerId !== undefined)
          window.__tcfapi?.("removeEventListener", 2, () => undefined, data.listenerId);
      });
    },
  });
  return () => {
    live = false;
  };
}

/**
 * Wait until the opening animation has left the page and the browser is idle,
 * so ads never compete with the intro or the first interaction.
 */
export function whenPageSettled(timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => {
      if (typeof window.requestIdleCallback === "function")
        window.requestIdleCallback(() => resolve(), { timeout: timeoutMs });
      else window.setTimeout(resolve, 1200);
    };
    const opening = () => document.querySelector(".awakening");
    if (!opening()) return idle();
    const observer = new MutationObserver(() => {
      if (opening()) return;
      observer.disconnect();
      idle();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}
