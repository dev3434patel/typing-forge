import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ADS_CONFIG, type AdsConfig } from "@/lib/ads/config";
import AdSlot from "./AdSlot";
import { RAIL_CONTENT_GAP, RAIL_MEDIA_QUERY } from "./ad-units";
import "./ads.css";

const RAIL_WIDTH = 160;
const RAIL_EDGE = 16;

/** True when a rail on that side would sit clear of the page's main content. */
function railFits(side: "left" | "right"): boolean {
  const main = document.getElementById("main-content");
  if (!main) return false;
  const rect = main.getBoundingClientRect();
  return side === "left"
    ? RAIL_EDGE + RAIL_WIDTH + RAIL_CONTENT_GAP <= rect.left
    : window.innerWidth - RAIL_EDGE - RAIL_WIDTH - RAIL_CONTENT_GAP >= rect.right;
}

function useRailRoom(pathname: string) {
  const [room, setRoom] = useState({ left: false, right: false });
  useEffect(() => {
    const query = window.matchMedia(RAIL_MEDIA_QUERY);
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const wide = query.matches;
        const next = { left: wide && railFits("left"), right: wide && railFits("right") };
        setRoom((value) => (value.left === next.left && value.right === next.right ? value : next));
      });
    };
    measure();
    // Lazy routes mount their <main> after navigation; measure again once settled.
    const late = window.setTimeout(measure, 600);
    query.addEventListener("change", measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(late);
      query.removeEventListener("change", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname]);
  return room;
}

/**
 * The global ad layer: left and right skyscraper rails in the page gutters.
 * Rails exist only on wide desktop screens where they cannot touch the content
 * column, are removed while the visitor types, and never appear on game, room
 * or sign-in pages. At most one rail is sticky (AdSense's manual-unit rule).
 */
export default function AdLayer({ config = ADS_CONFIG }: { config?: AdsConfig }) {
  const { pathname } = useLocation();
  const room = useRailRoom(pathname);
  return (
    <>
      {room.left && config.slots.railLeft && (
        <div className={`ad-rail ad-rail--left${config.stickyRail === "left" ? " ad-rail--sticky" : ""}`}>
          <AdSlot placement="railLeft" config={config} />
        </div>
      )}
      {room.right && config.slots.railRight && (
        <div className={`ad-rail ad-rail--right${config.stickyRail === "right" ? " ad-rail--sticky" : ""}`}>
          <AdSlot placement="railRight" config={config} />
        </div>
      )}
    </>
  );
}
