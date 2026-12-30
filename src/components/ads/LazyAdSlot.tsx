import { Suspense, useRef } from "react";
import { optionalPart } from "@/lib/optional-part";
import { useLocation } from "react-router-dom";
import { ADS_BUILD_ENABLED } from "@/lib/ads/build-flag";
import { ADS_CONFIG, type AdPlacement } from "@/lib/ads/config";
import { isTypingRoute, placementAllowed } from "@/lib/ads/placement-policy";
import { adKind, LABEL_HEIGHT, type AdKind } from "./ad-units";
import { useInlineFrame } from "./use-inline-frame";

const AdSlot = ADS_BUILD_ENABLED ? optionalPart(() => import("./AdSlot")) : null;

/** Same footprint as the loaded slot, so the page does not move when it arrives. */
function Reserved({ kind, className }: { kind: AdKind; className: string }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useInlineFrame(box, kind);
  return <div ref={box} className={className} aria-hidden="true" style={{ width: frame.width, maxWidth: "100%", height: frame.height + LABEL_HEIGHT, marginInline: "auto" }} />;
}

function EnabledAdSlot({ placement, className = "" }: { placement: AdPlacement; className?: string }) {
  const { pathname } = useLocation();
  if (!AdSlot || !ADS_CONFIG.enabled || !ADS_CONFIG.slots[placement] || !placementAllowed(placement, pathname)) return null;
  // On typing pages the footer unit keeps well over 150 px between itself and the keyboard.
  const spaced = placement === "footer" && isTypingRoute(pathname) ? `${className} !mt-32` : className;
  return (
    <Suspense fallback={<Reserved kind={adKind(placement)} className={spaced} />}>
      <AdSlot placement={placement} className={spaced} />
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
