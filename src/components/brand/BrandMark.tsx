import { NAME_FIRST, NAME_SECOND, SPARROW_BODY, SPARROW_VIEW_BOX, SPARROW_WINGS, TYPED_WIDTHS } from "@/domain/brand/logo";
import "./brand-wordmark.css";

/** The SparowTech sparrow. It takes its two colours from the logo around it. */
export const Sparrow = ({ lit }: { lit?: boolean }) => (
  <svg className="brand-sparrow" viewBox={SPARROW_VIEW_BOX} data-lit={lit} aria-hidden="true">
    <path d={SPARROW_WINGS} />
    <path d={SPARROW_BODY} />
  </svg>
);

/** The name in the letters of the SparowTech logo. `typed` shows only that many letters of it. */
export function Name({ second, typed }: { second: keyof typeof NAME_SECOND; typed?: number }) {
  const width = typed === undefined ? NAME_SECOND[second].width : TYPED_WIDTHS[typed];
  return (
    <svg className="brand-name" viewBox={`0 0 ${width} 1250`} style={{ width: `${width / 1000}em` }} role="img" aria-label={`Sparow${second}`}>
      <path d={NAME_SECOND[second].path} />
      <path d={NAME_FIRST} />
    </svg>
  );
}

export function BrandWordmark({
  className,
  second = "Typing",
}: {
  className?: string;
  second?: keyof typeof NAME_SECOND;
}) {
  return (
    <span className={["brand-wordmark", className].filter(Boolean).join(" ")}>
      <Sparrow />
      <Name second={second} />
    </span>
  );
}
