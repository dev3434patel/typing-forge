import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Block, Inline } from "../../../build/blog/markdown.mjs";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";

function Words({ parts }: { parts: Inline[] }) {
  return parts.map((part, index): ReactNode => {
    if (part.t === "bold") return <strong key={index} className="font-semibold text-foreground">{part.v}</strong>;
    if (part.t === "code") return <kbd key={index} className="whitespace-nowrap rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">{part.v}</kbd>;
    if (part.t !== "link") return <Fragment key={index}>{part.v}</Fragment>;
    const look = "text-primary underline underline-offset-4";
    return part.href?.startsWith("/")
      ? <Link key={index} className={look} to={part.href}>{part.v}</Link>
      : <a key={index} className={look} href={part.href} target="_blank" rel="noreferrer">{part.v}</a>;
  });
}

function Bars({ block }: { block: Extract<Block, { type: "bars" }> }) {
  const most = Math.max(...block.rows.map((row) => row.value)) || 1;
  return (
    <figure className="panel p-5 sm:p-6">
      <figcaption className="text-sm font-medium">{block.caption}</figcaption>
      <ul className="mt-4 space-y-3 text-sm">
        {block.rows.map((row) => (
          <li key={row.label}>
            <div className="flex justify-between gap-4">
              <span>{row.label}</span>
              <span className="font-mono tabular-nums">{row.shown}</span>
            </div>
            <div className="mt-1.5 h-2.5 rounded-full bg-muted" aria-hidden="true">
              <div className="h-full rounded-full bg-primary" style={{ width: `${(row.value / most) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function BlockView({ block, name }: { block: Block; name: string }) {
  switch (block.type) {
    case "heading":
      return block.level === 2
        ? <h2 id={block.id} className="scroll-mt-24 pt-4 text-2xl font-semibold">{block.text}</h2>
        : <h3 id={block.id} className="scroll-mt-24 pt-2 text-lg font-semibold">{block.text}</h3>;
    case "paragraph":
      return <p><Words parts={block.parts} /></p>;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className={`space-y-2 pl-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>
          {block.items.map((item, index) => <li key={index}><Words parts={item} /></li>)}
        </List>
      );
    }
    case "table":
      return (
        // Focusable, so a wide table can be scrolled with the keyboard too.
        <div className="panel overflow-x-auto p-1" role="region" aria-label={name} tabIndex={0}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {block.head.map((cell, index) => <th key={index} className="px-3 py-2.5 font-medium"><Words parts={cell} /></th>)}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, index) => (
                <tr key={index} className="border-b border-border align-top last:border-0">
                  {row.map((cell, column) => <td key={column} className="px-3 py-2.5"><Words parts={cell} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "bars":
      return <Bars block={block} />;
  }
}

/** Names each table after its section and its place in the article, so no two scroll areas sound alike. */
function tableNames(blocks: Block[]) {
  let section = "";
  let count = 0;
  return blocks.map((block) => {
    if (block.type === "heading") section = block.text;
    if (block.type !== "table") return "";
    count += 1;
    return `${count}. ${section || block.head.map((cell) => cell.map((part) => part.v).join("")).join(", ")}`;
  });
}

/** An article, with one ad between two sections when it is long enough to have a middle. */
export function ArticleBody({ blocks }: { blocks: Block[] }) {
  const names = tableNames(blocks);
  const sections = blocks.flatMap((block, index) => (block.type === "heading" && block.level === 2 ? [index] : []));
  const adBefore = sections.length >= 4 ? sections[2] : -1;
  return (
    <div className="space-y-5 text-base leading-7 text-foreground/90">
      {blocks.map((block, index) => (
        <Fragment key={index}>
          {index === adBefore && <LazyAdSlot placement="inContent" className="my-8" />}
          <BlockView block={block} name={names[index]} />
        </Fragment>
      ))}
    </div>
  );
}
