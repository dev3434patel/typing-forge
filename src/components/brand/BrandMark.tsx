import { SPARROW_BODY, SPARROW_VIEW_BOX, SPARROW_WINGS } from "@/domain/brand/logo";
import "./brand-wordmark.css";

/** The SparowTech sparrow. It takes its two colours from the logo around it. */
export const Sparrow = ({ lit }: { lit?: boolean }) => (
  <svg className="brand-sparrow" viewBox={SPARROW_VIEW_BOX} data-lit={lit} aria-hidden="true">
    <path d={SPARROW_WINGS} />
    <path d={SPARROW_BODY} />
  </svg>
);

export function BrandWordmark({
  className,
  second = "Typing",
}: {
  className?: string;
  second?: string;
}) {
  return (
    <span className={["brand-wordmark", className].filter(Boolean).join(" ")}>
      <Sparrow />
      <span>Sparow</span>
      <span className="brand-wordmark-accent">{second}</span>
    </span>
  );
}
