import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ADS_CONFIG, type AdsConfig } from "@/lib/ads/config";
import AdSlot from "./AdSlot";
import { LABEL_HEIGHT, RAIL_CONTENT_GAP, RAIL_EDGE, RAIL_HEIGHT, RAIL_MEDIA_QUERY, RAIL_TOP, railWidthFor, type RailWidth } from "./ad-units";
import "./ads.css";

type Side = "left" | "right";
type Room = Record<Side, RailWidth | 0>;

/** The rail size that sits clear of the main content and the footer links, or 0. */
function railRoom(side: Side): RailWidth | 0 {
  const main = document.getElementById("main-content");
  if (!main) return 0;
  const viewport = document.documentElement.clientWidth;
  const gutter = (element: Element) => {
    const rect = element.getBoundingClientRect();
    return side === "left" ? rect.left : viewport - rect.right;
  };
  const width = railWidthFor(gutter(main));
  if (!width) return 0;
  // On a short page the wider footer row could reach up beside the rail.
  const footer = document.querySelector("footer");
  const links = footer?.firstElementChild;
  if (footer && links) {
    const top = footer.getBoundingClientRect().top + window.scrollY;
    const padding = parseFloat(getComputedStyle(links).paddingLeft) || 0;
    const beside = top < RAIL_TOP + LABEL_HEIGHT + RAIL_HEIGHT + RAIL_CONTENT_GAP;
    if (beside && gutter(links) + padding < RAIL_EDGE + width) return 0;
  }
  return width;
}

function useRailRoom(pathname: string): Room {
  const [room, setRoom] = useState<Room>({ left: 0, right: 0 });
  useEffect(() => {
    const query = window.matchMedia(RAIL_MEDIA_QUERY);
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next: Room = query.matches
          ? { left: railRoom("left"), right: railRoom("right") }
          : { left: 0, right: 0 };
        setRoom((value) => (value.left === next.left && value.right === next.right ? value : next));
      });
    };
    measure();
    // Lazy routes mount their <main> after navigation and pages change height; keep measuring.
    const late = window.setTimeout(measure, 600);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(document.body);
    query.addEventListener("change", measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(late);
      observer?.disconnect();
      query.removeEventListener("change", measure);
      window.removeEventListener("resize", measure);
    };
  }, [pathname]);
  return room;
}

/**
 * The global ad layer: left and right skyscraper rails in the page gutters.
 * Rails exist only where the page's real gutter has room for one (160 px, or
 * 120 px on ordinary laptops), leave while the visitor types, and never appear on
 * game, room or sign-in pages. At most one rail is sticky (AdSense's manual-unit rule).
 */
export default function AdLayer({ config = ADS_CONFIG }: { config?: AdsConfig }) {
  const { pathname } = useLocation();
  const room = useRailRoom(pathname);
  return (
    <>
      {room.left > 0 && config.slots.railLeft && (
        <div className={`ad-rail ad-rail--left${config.stickyRail === "left" ? " ad-rail--sticky" : ""}`}>
          <AdSlot key={room.left} placement="railLeft" config={config} railWidth={room.left || undefined} />
        </div>
      )}
      {room.right > 0 && config.slots.railRight && (
        <div className={`ad-rail ad-rail--right${config.stickyRail === "right" ? " ad-rail--sticky" : ""}`}>
          <AdSlot key={room.right} placement="railRight" config={config} railWidth={room.right || undefined} />
        </div>
      )}
    </>
  );
}
