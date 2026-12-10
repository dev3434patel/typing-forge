import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { ADS_BUILD_ENABLED } from "@/lib/ads/build-flag";
import { ADS_CONFIG, type AdPlacement } from "@/lib/ads/config";
import { placementAllowed } from "@/lib/ads/placement-policy";
import { adKind, reservedFrame, LABEL_HEIGHT } from "./ad-units";

const AdSlot = ADS_BUILD_ENABLED ? lazy(() => import("./AdSlot")) : null;

function EnabledAdSlot({ placement, className = "" }: { placement: AdPlacement; className?: string }) {
  const { pathname } = useLocation();
  if (!AdSlot || !ADS_CONFIG.enabled || !ADS_CONFIG.slots[placement] || !placementAllowed(placement, pathname)) return null;
  const frame = reservedFrame(adKind(placement));
  // Same footprint as the loaded slot, so the page does not move when it arrives.
  const reserved = (
    <div className={className} aria-hidden="true" style={{ width: frame.width, height: frame.height + LABEL_HEIGHT, marginInline: "auto" }} />
  );
  return (
    <Suspense fallback={reserved}>
      <AdSlot placement={placement} className={className} />
    </Suspense>
  );
}

/**
 * Drop-in ad slot for pages. In builds without an AdSense publisher ID this is
 * an empty component and the ad code is not even bundled.
 */
export function LazyAdSlot(props: { placement: AdPlacement; className?: string }) {
  return ADS_BUILD_ENABLED ? <EnabledAdSlot {...props} /> : null;
}
