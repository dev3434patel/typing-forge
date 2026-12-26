export type Inline = { t: "text" | "bold" | "code" | "link"; v: string; href?: string };
export type Block =
  | { type: "heading"; level: 2 | 3; text: string; id: string }
  | { type: "paragraph"; parts: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "table"; head: Inline[][]; rows: Inline[][][] }
  | { type: "bars"; caption: string; rows: { label: string; value: number; shown: string }[] };
export function parseInline(source: string): Inline[];
export function parseMarkdown(source: string): Block[];
export function anchor(text: string): string;
export function blocksToText(blocks: Block[]): string;
export function blockLinks(blocks: Block[]): string[];
export function blocksToHtml(blocks: Block[], link?: (path: string) => string): string;
