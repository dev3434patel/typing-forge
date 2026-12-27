import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useInlineFrame } from "./use-inline-frame";
import { useLocation } from "react-router-dom";
import { ADS_CONFIG, type AdPlacement, type AdsConfig } from "@/lib/ads/config";
import { loadAdSense, requestAdFill, whenPageSettled } from "@/lib/ads/adsense-loader";
import { placementAllowed } from "@/lib/ads/placement-policy";
import { resultsPresence, resultsUnitMounted } from "@/lib/ads/results-presence";
import { atWork, whileIdle } from "@/lib/ads/work-time";
import { adKind, MIN_REFILL_MS, type RailWidth } from "./ad-units";
import "./ads.css";

/** A page can hold several ads. Each region needs its own name, so a screen reader can tell them apart. */
const REGION_NAME: Record<AdPlacement, string> = {
  railLeft: "Advertisement, left side",
  railRight: "Advertisement, right side",
  inContent: "Advertisement in the page",
  results: "Advertisement below the result",
  footer: "Advertisement at the end of the page",
};
const lastFill = new Map<AdPlacement, number>();

export interface AdSlotProps {
  placement: AdPlacement;
  className?: string;
  config?: AdsConfig;
  /** Rails only: the width that fits this page's gutter. */
  railWidth?: RailWidth;
}

/**
 * One manual AdSense unit. Its box is reserved up front (no layout shift), the
 * ad is requested only when the box is near the viewport. A few seconds into a
 * test the unit is taken off the page and its box stays empty until the test is
 * over (work-time.ts); placement-policy keeps units away from the typing area,
 * keyboard and games.
 */
export default function AdSlot({ placement, className = "", config = ADS_CONFIG, railWidth }: AdSlotProps) {
  const { pathname } = useLocation();
  const slot = config.slots[placement];
  const resultsShown = useSyncExternalStore(resultsPresence.subscribe, resultsPresence.shown, () => false);
  const allowed =
    config.enabled && !!slot && placementAllowed(placement, pathname) && !(placement === "footer" && resultsShown);
  const kind = adKind(placement);
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [away, setAway] = useState(atWork);
  const [blocked, setBlocked] = useState(false);
  const [unit, setUnit] = useState<number | null>(null);
  const unitRef = useRef<number | null>(null);
  unitRef.current = unit;
  const frame = useInlineFrame(box, kind, railWidth);

  useEffect(() => {
    if (placement === "results" && allowed && !blocked) return resultsUnitMounted();
  }, [placement, allowed, blocked]);

  useEffect(() => {
    if (!allowed) return;
    return whileIdle(
      () => setAway(false),
      () => {
        // An unfilled unit is collapsed; keep it, so its box does not open again.
        if (box.current?.querySelector('[data-ad-status="unfilled"]')) return;
        setAway(true);
        setNear(false);
      },
    );
  }, [allowed]);

  useEffect(() => {
    const element = box.current;
    if (!allowed || away || near || !element) return;
    if (typeof IntersectionObserver !== "function") return setNear(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setNear(true);
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [allowed, away, near]);

  useEffect(() => {
    // A disallowed route or a running test takes the <ins> away; drop the unit so returning requests a new one.
    if (!allowed || away) {
      setUnit(null);
      return;
    }
    if (!near || blocked) return;
    if (unitRef.current !== null) return;
    let cancelled = false;
    let timer = 0;
    void whenPageSettled().then(() => {
      if (cancelled) return;
      const wait = Math.max(0, (lastFill.get(placement) ?? -Infinity) + MIN_REFILL_MS - Date.now());
      timer = window.setTimeout(() => {
        if (!cancelled) setUnit((value) => (value ?? 0) + 1);
      }, wait);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allowed, away, near, blocked, placement]);

  useEffect(() => {
    if (unit === null) return;
    let live = true;
    void loadAdSense(config).then((loaded) => {
      if (!live) return;
      if (!loaded) return setBlocked(true);
      try {
        requestAdFill();
        lastFill.set(placement, Date.now());
      } catch {
        setBlocked(true);
      }
    });
    return () => {
      live = false;
    };
  }, [unit, placement, config]);

  if (!allowed || blocked) return null;
  return (
    <aside
      ref={box}
      className={`ad-slot ad-slot--${kind} ${className}`.trim()}
      aria-label={REGION_NAME[placement]}
      data-ad-placement={placement}
    >
      <span className="ad-slot__label" aria-hidden="true">
        Advertisement
      </span>
      <div className="ad-slot__frame" style={{ width: frame.width, height: frame.height }}>
        {unit !== null && !away && (
          <ins
            key={unit}
            className={`adsbygoogle ad-unit ad-unit--${kind}`}
            style={{ width: frame.width, height: frame.height }}
            data-ad-client={config.client}
            data-ad-slot={slot}
            data-adtest={config.testMode ? "on" : undefined}
          />
        )}
      </div>
    </aside>
  );
}
