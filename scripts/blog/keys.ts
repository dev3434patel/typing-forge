/**
 * Types the key tables of an article in our own engine. A wrong key in a table teaches a wrong habit,
 * and no reader of a draft would notice it. Checked are tables whose first column holds Hindi text and
 * whose other columns are named after a layout.
 */
import type { Block, Inline } from "../../build/blog/markdown.mjs";
import { committedText, parseSpec, replay } from "../../src/domain/indic/engine";
import { getLayout } from "../../src/domain/indic/layouts";

const COLUMNS = [
  { id: "inscript-hindi", name: /inscript|इनस्क्रिप्ट/iu },
  { id: "remington-gail", name: /gail|गेल/iu },
  { id: "krutidev", name: /kruti|कृतिदेव/iu },
] as const;
const SYMBOLS: Record<string, string> = { "`": "Backquote", "~": "Backquote", "-": "Minus", "=": "Equal", "[": "BracketLeft", "]": "BracketRight", "\\": "Backslash", ";": "Semicolon", "'": "Quote", ",": "Comma", ".": "Period", "/": "Slash" };
const plain = (cell: Inline[]) => cell.map((part) => part.v).join("").trim();

/** "Shift+L" as the engine writes it: "Shift+KeyL". */
export function keyCode(label: string): string {
  if (/^Alt\+\d{4}$/.test(label)) return label;
  const [, held, key] = /^((?:Shift\+|AltGr\+)*)(.+)$/.exec(label.trim())!;
  if (/^[A-Z]$/.test(key)) return `${held}Key${key}`;
  if (/^\d$/.test(key)) return `${held}Digit${key}`;
  if (key === "Space") return `${held}Space`;
  if (!SYMBOLS[key]) throw new Error(`unknown key "${label}"`);
  return held + SYMBOLS[key];
}

export function checkKeys(blocks: Block[]): { checked: number; problems: string[] } {
  const problems: string[] = [];
  let checked = 0;
  for (const block of blocks) {
    if (block.type !== "table") continue;
    const layouts = block.head.map((cell) => COLUMNS.find(({ name }) => name.test(plain(cell))));
    for (const row of block.rows) {
      const wanted = plain(row[0]).normalize("NFC");
      if (!/^[\u0900-\u097F ]+$/u.test(wanted)) continue;
      row.forEach((cell, column) => {
        const layout = layouts[column];
        const labels = cell.filter((part) => part.t === "code").map((part) => part.v);
        if (!column || !layout || !labels.length) return;
        checked += 1;
        try {
          const typed = committedText(replay(getLayout(layout.id), labels.map((label) => parseSpec(keyCode(label))))).normalize("NFC");
          if (typed !== wanted) problems.push(`${labels.join(" ")} on ${getLayout(layout.id).name} types "${typed}", not "${wanted}".`);
        } catch (error) {
          problems.push(`${labels.join(" ")} for "${wanted}": ${(error as Error).message}`);
        }
      });
    }
  }
  return { checked, problems };
}
