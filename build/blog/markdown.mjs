/**
 * The small Markdown subset that blog articles use, parsed into plain blocks. The app (React) and the
 * static pages (HTML text) both draw these blocks, so nobody has to trust raw HTML from a draft.
 *
 * Supported: ## and ### headings, paragraphs, "-" and "1." lists, tables, bar charts in a ```bars
 * fence, and **bold**, `key`, [text](address) inside a line. Everything else is shown as typed.
 */
const SAFE_LINK = /^(?:https:\/\/[^\s)]+|\/[^\s)/][^\s)]*|\/)$/;

/** @returns {{t: "text"|"bold"|"code"|"link", v: string, href?: string}[]} */
export function parseInline(source) {
  const parts = [];
  const push = (part) => {
    const last = parts.at(-1);
    if (part.t === "text" && last?.t === "text") last.v += part.v;
    else if (part.v) parts.push(part);
  };
  const pattern = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let at = 0;
  for (const match of source.matchAll(pattern)) {
    push({ t: "text", v: source.slice(at, match.index) });
    if (match[1] !== undefined) push({ t: "bold", v: match[1] });
    else if (match[2] !== undefined) push({ t: "code", v: match[2] });
    else if (SAFE_LINK.test(match[4])) push({ t: "link", v: match[3], href: match[4] });
    else throw new Error(`Link address not allowed: ${match[4]}. Use https:// or a path such as /learn.`);
    at = match.index + match[0].length;
  }
  push({ t: "text", v: source.slice(at) });
  return parts;
}

/** Heading anchor, stable for Latin and Devanagari text. */
export function anchor(text) {
  return text.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "").trim().replace(/[\s-]+/g, "-");
}

const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

export function parseMarkdown(source) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;
  const isList = (line) => /^(?:- |\d+\. )/.test(line);
  const starts = (line) => /^#{2,3} /.test(line) || isList(line) || line.startsWith("|") || line.startsWith("```");
  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }
    const heading = /^(#{2,3}) (.+)$/.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2], id: anchor(heading[2]) });
      index += 1;
    } else if (/^#/.test(line)) {
      throw new Error(`Only ## and ### headings are allowed: "${line}". The title comes from the header.`);
    } else if (line.startsWith("```")) {
      const [, kind, caption] = /^```(\S*)\s*(.*)$/.exec(line);
      if (kind !== "bars") throw new Error(`Unknown block "${line}". Only \`\`\`bars is supported.`);
      const rows = [];
      index += 1;
      while (index < lines.length && lines[index].trim() !== "```") {
        if (lines[index].trim()) {
          const [label, value, shown] = lines[index].split("|").map((cell) => cell.trim());
          if (!label || !(Number(value) >= 0)) throw new Error(`A bar needs "label | number": "${lines[index]}".`);
          rows.push({ label, value: Number(value), shown: shown || value });
        }
        index += 1;
      }
      if (index >= lines.length) throw new Error("A ```bars block is not closed.");
      index += 1;
      if (!caption || !rows.length) throw new Error("A ```bars block needs a caption and at least one bar.");
      blocks.push({ type: "bars", caption, rows });
    } else if (line.startsWith("|")) {
      const rows = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) rows.push(cells(lines[index++]));
      if (rows.length < 3 || !rows[1].every((cell) => /^:?-+:?$/.test(cell))) throw new Error(`A table needs a header row and a |---| row: "${line}".`);
      const [head, , ...body] = rows;
      if (body.some((row) => row.length !== head.length)) throw new Error(`Every row of the table "${line}" needs ${head.length} cells.`);
      blocks.push({ type: "table", head: head.map(parseInline), rows: body.map((row) => row.map(parseInline)) });
    } else if (isList(line)) {
      const ordered = /^\d/.test(line);
      const items = [];
      while (index < lines.length && isList(lines[index].trim()) && /^\d/.test(lines[index].trim()) === ordered)
        items.push(parseInline(lines[index++].trim().replace(/^(?:- |\d+\. )/, "")));
      blocks.push({ type: "list", ordered, items });
    } else {
      const text = [];
      while (index < lines.length && lines[index].trim() && (!text.length || !starts(lines[index].trim()))) text.push(lines[index++].trim());
      blocks.push({ type: "paragraph", parts: parseInline(text.join(" ")) });
    }
  }
  return blocks;
}

const plain = (parts) => parts.map((part) => part.v).join("");
/** All words of an article, for counting and comparing. */
export function blocksToText(blocks) {
  return blocks
    .map((block) => {
      if (block.type === "heading") return block.text;
      if (block.type === "paragraph") return plain(block.parts);
      if (block.type === "list") return block.items.map(plain).join("\n");
      if (block.type === "table") return [block.head, ...block.rows].map((row) => row.map(plain).join(" ")).join("\n");
      return [block.caption, ...block.rows.map((row) => `${row.label} ${row.shown}`)].join("\n");
    })
    .join("\n\n");
}

export function blockLinks(blocks) {
  const parts = blocks.flatMap((block) =>
    block.type === "paragraph" ? block.parts : block.type === "list" ? block.items.flat() : block.type === "table" ? [block.head, ...block.rows].flat(2) : [],
  );
  return parts.filter((part) => part.t === "link").map((part) => part.href);
}

const escape = (value) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
/** Static HTML for visitors and crawlers without scripts. `link` maps a site path to its address. */
export function blocksToHtml(blocks, link = (path) => path) {
  const inline = (parts) =>
    parts
      .map((part) => {
        const value = escape(part.v);
        if (part.t === "bold") return `<strong>${value}</strong>`;
        if (part.t === "code") return `<kbd>${value}</kbd>`;
        if (part.t === "link") return `<a href="${escape(part.href.startsWith("/") ? link(part.href) : part.href)}">${value}</a>`;
        return value;
      })
      .join("");
  return blocks
    .map((block) => {
      if (block.type === "heading") return `<h${block.level} id="${escape(block.id)}">${escape(block.text)}</h${block.level}>`;
      if (block.type === "paragraph") return `<p>${inline(block.parts)}</p>`;
      if (block.type === "list") {
        const tag = block.ordered ? "ol" : "ul";
        return `<${tag}>${block.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${tag}>`;
      }
      if (block.type === "table")
        return `<table><thead><tr>${block.head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${block.rows.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      return `<table><caption>${escape(block.caption)}</caption><tbody>${block.rows.map((row) => `<tr><th>${escape(row.label)}</th><td>${escape(row.shown)}</td></tr>`).join("")}</tbody></table>`;
    })
    .join("");
}
