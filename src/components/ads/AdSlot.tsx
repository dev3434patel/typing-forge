import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useInlineFrame } from "./use-inline-frame";
import { useLocation } from "react-router-dom";
import { ADS_CONFIG, type AdPlacement, type AdsConfig } from "@/lib/ads/config";
import { loadAdSense, requestAdFill, whenPageSettled } from "@/lib/ads/adsense-loader";
import { placementAllowed } from "@/lib/ads/placement-policy";
import { installTypingActivityTracking, typingActivity } from "@/lib/ads/typing-activity";
import { adKind, MIN_REFILL_MS } from "./ad-units";
import "./ads.css";

const lastFill = new Map<AdPlacement, number>();

export interface AdSlotProps {
  placement: AdPlacement;
  className?: string;
  config?: AdsConfig;
}

/**
 * One manual AdSense unit. Its box is reserved up front (no layout shift), the
 * ad is requested only when the box is near the viewport, and the unit is
 * removed from the page, not hidden, while the visitor is typing.
 */
export default function AdSlot({ placement, className = "", config = ADS_CONFIG }: AdSlotProps) {
  const { pathname } = useLocation();
  const slot = config.slots[placement];
  const allowed = config.enabled && !!slot && placementAllowed(placement, pathname);
  const kind = adKind(placement);
  const typing = useSyncExternalStore(typingActivity.subscribe, typingActivity.isActive, () => false);
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [unit, setUnit] = useState<number | null>(null);
  const unitRef = useRef<number | null>(null);
  unitRef.current = unit;
  const frame = useInlineFrame(box, kind);

  useEffect(() => installTypingActivityTracking(), []);

  useEffect(() => {
    const element = box.current;
    if (!allowed || near || !element) return;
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
  }, [allowed, near, typing]);

  useEffect(() => {
    // A disallowed route unmounts the <ins>; drop the unit so returning requests a new one.
    if (!allowed) {
      setUnit(null);
      return;
    }
    if (!near || blocked) return;
    if (typing) {
      setUnit(null);
      return;
    }
    if (unitRef.current !== null) return;
    let cancelled = false;
    let timer = 0;
    void whenPageSettled().then(() => {
      if (cancelled) return;
      const wait = Math.max(0, (lastFill.get(placement) ?? -Infinity) + MIN_REFILL_MS - Date.now());
      timer = window.setTimeout(() => {
        if (!cancelled && !typingActivity.isActive()) setUnit((value) => (value ?? 0) + 1);
      }, wait);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allowed, near, typing, blocked, placement]);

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

  // Rails leave the page entirely while typing; inline units keep their reserved box.
  if (!allowed || blocked || (kind === "rail" && typing)) return null;
  return (
    <aside
      ref={box}
      className={`ad-slot ad-slot--${kind} ${className}`.trim()}
      aria-label="Advertisement"
      data-ad-placement={placement}
    >
      <span className="ad-slot__label" aria-hidden="true">
        Advertisement
      </span>
      <div className="ad-slot__frame" style={{ width: frame.width, height: frame.height }}>
        {unit !== null && (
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
