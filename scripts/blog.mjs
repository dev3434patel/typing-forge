/**
 * The blog desk: plans, writes, checks and approves articles.  npm run blog -- help
 * Nothing here publishes. An approval puts an article into content/blog/posts; it reaches readers
 * only when that change is merged and the site is deployed.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { approvalProblem, BLOG_DIRECTORY, contentHash, formatArticle, loadDrafts, parseArticle } from "../build/blog/store.mjs";
import { reviewArticle } from "../build/blog/review.mjs";
import { loadTopics, measure, siteContext } from "./blog/site.mjs";

/** Few, checked articles. Many pages made at once are what Google calls scaled content abuse. */
export const PACE = { openDrafts: 4, daysBetweenDrafts: 6 };

const HELP = `npm run blog -- <command>

  list                      topics, drafts and published articles
  facts [name]              measure the figures again
  brief [topic]             what the writer is told, without calling anyone
  write [topic]             write one draft with Claude (off by default, see docs/BLOG.md; costs money)
      --dry-run             show the topic and stop
      --force               write although drafts wait or the last one is recent
  check [slug]              run the quality checks on drafts and published articles
  approve <slug> --by <name> [--where <link>]
                            after a person has read it: move it to posts/, or approve an edited post again
  unpublish <slug>          move an article back to drafts/
  topics --from-gsc <file>  search phrases on positions 8 to 30 from a Search Console "Queries" export

To read drafts as pages: BLOG_PREVIEW=true npm run dev, then open /blog`;

const file = (directory, folder, slug) => path.join(directory, folder, `${slug}.md`);
const readArticle = async (target) => parseArticle(path.basename(target, ".md"), await readFile(target, "utf8"));
async function find(directory, slug) {
  for (const folder of ["drafts", "posts"]) if (slug && existsSync(file(directory, folder, slug))) return { folder, article: await readArticle(file(directory, folder, slug)) };
  throw new Error(slug ? `There is no article "${slug}".` : "Name the article, for example: npm run blog -- approve my-article --by Asha");
}

/** The next topic nobody has written about yet. */
export function nextTopic({ topics }, articles) {
  const used = new Set(articles.map(({ meta }) => meta.topic));
  return topics.find(({ id }) => !used.has(id)) ?? null;
}
/** Why no new draft should be written now, or null. */
export function paceProblem(articles, today) {
  const open = articles.filter(({ draft }) => draft).length;
  if (open >= PACE.openDrafts) return `${open} drafts already wait for a reader. Approve or delete one first.`;
  const last = articles.filter(({ meta }) => meta.writer?.startsWith("claude")).map(({ meta }) => meta.created).filter(Boolean).sort().at(-1);
  const days = last ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000) : Infinity;
  if (days < PACE.daysBetweenDrafts) return `The last draft is ${days} day${days === 1 ? "" : "s"} old. One a week keeps every article worth reading.`;
  return null;
}
/** Phrases that people already find us with, but too far down to click. */
export function searchPhrases(csv) {
  const [head, ...rows] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((cell) => (cell[1] ?? cell[2]).replaceAll('""', '"')));
  const column = (pattern) => head.findIndex((name) => pattern.test(name));
  const [phrase, impressions, position] = [column(/quer/i), column(/impression/i), column(/position/i)];
  if ([phrase, impressions, position].includes(-1)) throw new Error("This file needs the columns query, impressions and position (Search Console, Performance, Export, Queries.csv).");
  return rows
    .map((row) => ({ phrase: row[phrase], impressions: Number(row[impressions].replaceAll(",", "")), position: Number(row[position]) }))
    .filter((row) => row.position >= 8 && row.position <= 30)
    .sort((a, b) => b.impressions - a.impressions);
}

function report(article, review) {
  const lines = [`${article.slug}: ${review.words} words, ${review.blocked ? "NOT READY" : "ready for a person to read"}`];
  for (const { level, message } of review.findings) lines.push(`  ${level === "stop" ? "must fix" : "look at "}  ${message}`);
  if (review.keysChecked) lines.push(`  Typed ${review.keysChecked} key combinations from its tables in our own engine.`);
  if (review.claims.length) lines.push("  Compare these statements with the facts and sources:", ...review.claims.map((claim) => `    - ${claim}`));
  return lines.join("\n");
}

export async function run(argv, { directory = BLOG_DIRECTORY, today = new Date().toISOString().slice(0, 10), print = console.log, client } = {}) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { by: { type: "string" }, where: { type: "string" }, force: { type: "boolean" }, "dry-run": { type: "boolean" }, "from-gsc": { type: "string" } },
  });
  const [command = "help", name] = positionals;
  const pickTopic = async (articles) => {
    const plan = await loadTopics(directory);
    const topic = name ? plan.topics.find(({ id }) => id === name) : nextTopic(plan, articles);
    if (!topic) throw new Error(name ? `There is no topic "${name}" in content/blog/topics.json.` : "Every topic has an article. Add new ones to content/blog/topics.json.");
    return topic;
  };

  if (command === "help") return print(HELP);
  if (command === "facts") return print(JSON.stringify(await measure(name ? [name] : undefined), null, 2));
  if (command === "approve") {
    const { folder, article } = await find(directory, name);
    if (!values.by?.trim()) throw new Error("Say who read and approved the article: --by <name>");
    const review = reviewArticle(article, await siteContext(directory));
    if (review.blocked) throw new Error(`${report(article, review)}\n\nNot approved. Fix the "must fix" points first.`);
    const meta = { ...article.meta, approvedBy: values.by.trim(), approvedAt: today, approvedIn: values.where, published: article.meta.published ?? today, updated: today };
    const approved = { ...article, meta: { ...meta, approvedHash: contentHash(article) } };
    await mkdir(path.join(directory, "posts"), { recursive: true });
    await writeFile(file(directory, folder, name), formatArticle(approved));
    if (folder === "drafts") await rename(file(directory, "drafts", name), file(directory, "posts", name));
    return print(`Approved ${name}. It goes live when this change is merged and the site is deployed.`);
  }
  if (command === "unpublish") {
    const { folder, article } = await find(directory, name);
    if (folder !== "posts") throw new Error(`"${name}" is not published.`);
    const { approvedBy: _by, approvedAt: _at, approvedIn: _in, approvedHash: _hash, updated: _updated, ...meta } = article.meta;
    await mkdir(path.join(directory, "drafts"), { recursive: true });
    await writeFile(file(directory, "posts", name), formatArticle({ ...article, meta }));
    await rename(file(directory, "posts", name), file(directory, "drafts", name));
    return print(`Moved ${name} back to drafts. Its page disappears with the next deployment.`);
  }

  const context = await siteContext(directory);
  if (command === "list") {
    const plan = await loadTopics(directory);
    const used = new Map(context.articles.map((article) => [article.meta.topic, article]));
    for (const article of context.articles) print(`${article.draft ? "draft    " : approvalProblem(article) ? "CHANGED  " : "approved "}  ${article.slug}  (${article.meta.lang}) ${article.meta.title}`);
    for (const topic of plan.topics.filter(({ id }) => !used.has(id))) print(`topic      ${topic.id}  (${topic.lang}) ${topic.keyword}`);
    return;
  }
  if (command === "check") {
    const chosen = context.articles.filter(({ slug }) => !name || slug === name);
    if (name && !chosen.length) throw new Error(`There is no article "${name}".`);
    let blocked = 0;
    for (const article of chosen) {
      const review = reviewArticle(article, context);
      if (review.blocked) blocked += 1;
      print(report(article, review));
    }
    if (blocked) throw new Error(`${blocked} article${blocked === 1 ? " is" : "s are"} not ready.`);
    return;
  }
  if (command === "topics") {
    if (!values["from-gsc"]) throw new Error("Give the exported file: npm run blog -- topics --from-gsc Queries.csv");
    const phrases = searchPhrases(await readFile(values["from-gsc"], "utf8"));
    if (!phrases.length) return print("No phrase stands on positions 8 to 30 yet.");
    for (const { phrase, impressions, position } of phrases.slice(0, 30)) print(`${String(impressions).padStart(7)} shown  position ${position.toFixed(1).padStart(4)}  ${phrase}`);
    return print("\nAdd a phrase to content/blog/topics.json only when we have something of our own to say about it.");
  }
  if (command === "brief" || command === "write") {
    const topic = await pickTopic(context.articles);
    const { buildBrief, explainError, writeDraft } = await import("./blog/writer.mjs");
    if (command === "brief") return print(buildBrief(topic, { measured: await measure(topic.facts), site: context }));
    const wait = paceProblem(context.articles, today);
    if (values["dry-run"]) return print(`Next topic: ${topic.id} (${topic.lang}), "${topic.keyword}".${wait ? `\nIt would wait: ${wait}` : ""}`);
    if (wait && !values.force) return print(`No draft written. ${wait}`);
    if (context.articles.some(({ meta }) => meta.topic === topic.id)) throw new Error(`"${topic.id}" already has an article.`);
    if (!client && !process.env.ANTHROPIC_API_KEY) throw new Error("No ANTHROPIC_API_KEY in the environment. Without it, use `brief` and write the draft by hand or in a Claude session.");
    const { article, review, usage } = await writeDraft(topic, { measured: await measure(topic.facts), site: context, today, client }).catch((error) => {
      throw new Error(explainError(error));
    });
    if (existsSync(file(directory, "drafts", article.slug)) || existsSync(file(directory, "posts", article.slug))) throw new Error(`An article "${article.slug}" exists already. Nothing was changed.`);
    await mkdir(path.join(directory, "drafts"), { recursive: true });
    await writeFile(file(directory, "drafts", article.slug), formatArticle(article));
    return print(`${report(article, review)}\n\nSaved as a draft (${usage.input} tokens read, ${usage.output} written). A person has to read and approve it.`);
  }
  throw new Error(`Unknown command "${command}".\n\n${HELP}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
