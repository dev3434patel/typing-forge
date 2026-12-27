/**
 * Checks a draft before a person reads it. "stop" findings block an approval; "look" findings are for
 * the reader. The checks find weak or risky drafts. They cannot tell whether a claim is true, so every
 * sentence with a number is listed for the reviewer to compare with the measured facts and the sources.
 */
import { blockLinks, blocksToText } from "./markdown.mjs";

export const LIMITS = { titleMin: 25, titleMax: 65, descriptionMin: 90, descriptionMax: 160, words: 500, headings: 3, internalLinks: 2, keywordPer100Words: 2.5, overlap: 0.08, paragraphWords: 110 };
/** Pages where a visitor can type. An article that leads to none of them helps nobody practise. */
const TOOL_PAGE = /^\/(?:$|hi\/|learn|lessons|practice|typing-|keyboard-lab|games|[a-z0-9-]*typing(?:-test)?$|\d-minute)/;
const PROMISES = [
  /\bguarantee[sd]?\b/i, /\b(?:rank|ranks|ranking)\s+(?:#|no\.?\s*|number\s*)?(?:1|one|first)\b/i, /\b100\s?%\s+(?:success|selection|pass|accurate)/i,
  /\bin (?:just )?\d+ days? you will\b/i, /\b(?:best|no\.? ?1|number one) (?:website|site|app|typing test) in (?:india|the world)\b/i, /गारंटी/u, /पक्का (?:पास|चयन)/u,
];
const FILLER = [
  /in today'?s (?:fast[- ]paced|digital|modern)/i, /\bdelve\b/i, /\bgame[- ]changer\b/i, /unlock (?:the|your) (?:power|potential|secrets?)/i, /\bever[- ]evolving\b/i,
  /look no further/i, /\bin conclusion\b/i, /\bas an ai\b/i, /\bit'?s important to note\b/i, /आज के (?:डिजिटल|आधुनिक) (?:युग|दौर)/u, /निष्कर्ष के तौर पर/u,
];
const UNFINISHED = /\[(?:check|todo|source|link|insert)[^\]]*\](?!\()|\bTODO\b|\bTBD\b|lorem ipsum|example\.com/i;

const normal = (text) => text.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const tokens = (text) => normal(text).split(" ").filter(Boolean);
function shingles(text, size = 6) {
  const words = tokens(text);
  const found = new Set();
  for (let index = 0; index + size <= words.length; index += 1) found.add(words.slice(index, index + size).join(" "));
  return found;
}
/** Share of the first text's six-word runs that also stand in the second one. */
export function overlap(text, other) {
  const own = shingles(text);
  if (!own.size) return 0;
  const theirs = shingles(other);
  return [...own].filter((run) => theirs.has(run)).length / own.size;
}
const SMALL = new Set("a an and are as at by do does for from how in is it of on or the to vs what which why with your you की के का में से और या को है कैसे क्या".split(" "));
function similar(a, b) {
  const [left, right] = [a, b].map((text) => new Set(tokens(text).filter((word) => !SMALL.has(word))));
  if (left.size < 2 || right.size < 2) return 0;
  return [...left].filter((word) => right.has(word)).length / Math.min(left.size, right.size);
}

/**
 * @param article parsed draft
 * @param site { routes: known site paths, pages: [{ path, title, text }], articles: other articles, taken: [{ title, url }],
 *   checkKeys: types the key tables in the engine and reports wrong keys }
 */
export function reviewArticle(article, { routes, pages = [], articles = [], taken = [], checkKeys }) {
  const findings = [];
  const stop = (message) => findings.push({ level: "stop", message });
  const look = (message) => findings.push({ level: "look", message });
  const { meta, blocks, body } = article;
  const text = blocksToText(blocks);
  const all = `${meta.title}\n${meta.description}\n${body}`;

  if (meta.title.length < LIMITS.titleMin || meta.title.length > LIMITS.titleMax) stop(`Title has ${meta.title.length} characters; search results show ${LIMITS.titleMin} to ${LIMITS.titleMax}.`);
  if (meta.description.length < LIMITS.descriptionMin || meta.description.length > LIMITS.descriptionMax) stop(`Description has ${meta.description.length} characters; aim for ${LIMITS.descriptionMin} to ${LIMITS.descriptionMax}.`);
  if (article.words < LIMITS.words) stop(`Only ${article.words} words. Under ${LIMITS.words} an article rarely answers its question fully.`);
  const headings = blocks.filter((block) => block.type === "heading" && block.level === 2);
  if (headings.length < LIMITS.headings) stop(`Only ${headings.length} main headings; at least ${LIMITS.headings} help readers scan.`);
  if (new Set(headings.map(({ id }) => id)).size !== headings.length) stop("Two headings have the same text, so their anchors clash.");
  const long = blocks.filter((block) => block.type === "paragraph" && block.parts.map((part) => part.v).join("").split(/\s+/).length > LIMITS.paragraphWords).length;
  if (long) look(`${long} paragraph${long === 1 ? " is" : "s are"} longer than ${LIMITS.paragraphWords} words.`);

  if (!meta.keyword) stop('The header has no "keyword": the search phrase this article answers.');
  else {
    const phrase = tokens(meta.keyword);
    const has = (value) => phrase.every((word) => tokens(value).includes(word));
    if (!has(meta.title)) look(`The title does not hold every word of the search phrase "${meta.keyword}".`);
    if (!has(`${meta.description} ${text.split(/\s+/).slice(0, 150).join(" ")}`)) look(`The start of the article does not mention "${meta.keyword}".`);
    // Two spaces between words, so that a phrase repeated back to back is counted every time.
    const spaced = (value) => ` ${tokens(value).join("  ")} `;
    const uses = spaced(text).split(spaced(meta.keyword)).length - 1;
    if ((uses / article.words) * 100 > LIMITS.keywordPer100Words) stop(`"${meta.keyword}" stands ${uses} times. That reads like keyword stuffing.`);
  }

  const links = blockLinks(blocks);
  const internal = [...new Set(links.filter((href) => href.startsWith("/")).map((href) => href.split(/[?#]/)[0].replace(/(.)\/$/, "$1")))];
  const known = new Set(routes);
  for (const href of internal) if (!known.has(href)) stop(`Link to a page that does not exist: ${href}`);
  if (internal.length < LIMITS.internalLinks) stop(`Only ${internal.length} link${internal.length === 1 ? "" : "s"} to our own pages; at least ${LIMITS.internalLinks} are needed.`);
  if (!internal.some((href) => TOOL_PAGE.test(href))) stop("No link to a page where the reader can practise.");
  const sources = [...new Set(links.filter((href) => href.startsWith("https://")))];
  if (!sources.length) stop("No outside source is linked.");
  if (!headings.some((block) => /source|method|स्रोत|कैसे मापा/iu.test(block.text))) stop('No "Sources" or "How we measured" section.');

  const keys = checkKeys?.(blocks);
  for (const problem of keys?.problems ?? []) stop(`Wrong key: ${problem}`);

  if (UNFINISHED.test(all)) stop(`Unfinished text: "${UNFINISHED.exec(all)[0]}".`);
  for (const pattern of PROMISES) if (pattern.test(all)) stop(`A promise nobody can keep: "${pattern.exec(all)[0]}".`);
  for (const pattern of FILLER) if (pattern.test(all)) look(`Empty phrase: "${pattern.exec(all)[0]}".`);

  for (const other of [...articles.filter(({ slug }) => slug !== article.slug).map((item) => ({ path: item.path, title: item.meta.title, keyword: item.meta.keyword, text: blocksToText(item.blocks) })), ...pages]) {
    const share = overlap(text, other.text ?? "");
    if (share > LIMITS.overlap) stop(`${Math.round(share * 100)}% of the wording is the same as ${other.path}.`);
    if (other.keyword && meta.keyword && normal(other.keyword) === normal(meta.keyword)) stop(`${other.path} already answers "${meta.keyword}". Two pages for one phrase compete with each other.`);
    else if (similar(meta.title, other.title) >= 0.8) look(`The title is close to ${other.path} ("${other.title}"). Make sure both pages have their own purpose.`);
  }
  for (const other of taken) if (similar(meta.title, other.title) >= 0.6) look(`Our sister site has a close article: "${other.title}" (${other.url}).`);

  return { findings, blocked: findings.some(({ level }) => level === "stop"), claims: claims(text), sources, keysChecked: keys?.checked ?? 0, words: article.words };
}

/** Sentences with a number: the ones that can be wrong. */
export function claims(text) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?।])\s+(?=[\p{Lu}\p{Lo}\p{N}])/u))
    .map((sentence) => sentence.trim())
    .filter((sentence) => /\p{N}/u.test(sentence) && sentence.split(/\s+/).length > 4);
}
