/**
 * Reads blog articles from content/blog. drafts/ holds articles that wait for a person; posts/ holds
 * approved ones. An approval is tied to the exact text: change one letter in posts/ and the build
 * stops until the article is approved again.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blocksToText, parseMarkdown } from "./markdown.mjs";

export const BLOG_DIRECTORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../content/blog");
/** Everything a reader sees or a search engine reads. The rest of the header is bookkeeping. */
const CONTENT_FIELDS = ["title", "description", "lang"];
const FIELDS = [...CONTENT_FIELDS, "keyword", "topic", "created", "writer", "published", "updated", "approvedBy", "approvedAt", "approvedIn", "approvedHash"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseArticle(slug, source) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 70) throw new Error(`${slug}: a file name may use only a-z, 0-9 and single hyphens, up to 70 characters.`);
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
  if (!match) throw new Error(`${slug}: the file must start with a header between two --- lines.`);
  const meta = {};
  for (const line of match[1].split("\n").filter((value) => value.trim())) {
    const field = /^([A-Za-z]+): (.+)$/.exec(line);
    if (!field || !FIELDS.includes(field[1])) throw new Error(`${slug}: unknown header line "${line}".`);
    meta[field[1]] = field[2].trim();
  }
  for (const name of CONTENT_FIELDS) if (!meta[name]) throw new Error(`${slug}: the header needs "${name}".`);
  if (!["en", "hi"].includes(meta.lang)) throw new Error(`${slug}: lang must be en or hi.`);
  for (const name of ["created", "published", "updated", "approvedAt"]) if (meta[name] && !DATE.test(meta[name])) throw new Error(`${slug}: ${name} must look like 2026-12-26.`);
  const body = match[2].trim();
  let blocks;
  try {
    blocks = parseMarkdown(body);
  } catch (error) {
    throw new Error(`${slug}: ${error.message}`);
  }
  const words = blocksToText(blocks).split(/\s+/).filter(Boolean).length;
  return { slug, path: `/blog/${slug}`, meta, body, blocks, words, minutes: Math.max(1, Math.round(words / 200)) };
}

export function formatArticle({ meta, body }) {
  return `---\n${FIELDS.filter((name) => meta[name]).map((name) => `${name}: ${String(meta[name]).replace(/\s+/g, " ").trim()}`).join("\n")}\n---\n\n${body.trim()}\n`;
}

/** Fingerprint of what gets published. */
export function contentHash({ slug, meta, body }) {
  return createHash("sha256").update(JSON.stringify([slug, ...CONTENT_FIELDS.map((name) => meta[name]), body.trim()])).digest("hex").slice(0, 32);
}

export function approvalProblem(article) {
  const { meta } = article;
  if (!meta.approvedBy || !meta.approvedAt || !meta.published || !meta.approvedHash) return "has no approval. Move it to drafts/ and run npm run blog -- approve.";
  if (meta.approvedHash !== contentHash(article)) return "was changed after its approval. Run npm run blog -- approve again.";
  return null;
}

function read(directory, folder) {
  const target = path.join(directory, folder);
  if (!existsSync(target)) return [];
  return readdirSync(target)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => parseArticle(name.slice(0, -3), readFileSync(path.join(target, name), "utf8")));
}

export function loadDrafts(directory = BLOG_DIRECTORY) {
  return read(directory, "drafts").map((article) => ({ ...article, draft: true }));
}

/**
 * Approved articles, newest first. Throws when one of them is not approved as it stands. Only the
 * tools that check and approve articles may read them with `verify: false`.
 */
export function loadPosts(directory = BLOG_DIRECTORY, { verify = true } = {}) {
  const posts = read(directory, "posts");
  for (const post of verify ? posts : []) {
    const problem = approvalProblem(post);
    if (problem) throw new Error(`content/blog/posts/${post.slug}.md ${problem}`);
  }
  return posts.map((article) => ({ ...article, draft: false })).sort((a, b) => b.meta.published.localeCompare(a.meta.published) || a.slug.localeCompare(b.slug));
}

/** What a build shows: approved posts, plus drafts in a local preview (BLOG_PREVIEW=true). */
export function loadBlog({ preview = false, directory = BLOG_DIRECTORY } = {}) {
  const posts = loadPosts(directory);
  if (!preview) return posts;
  const known = new Set(posts.map((post) => post.slug));
  return [...loadDrafts(directory).filter((draft) => !known.has(draft.slug)), ...posts];
}

/** A preview must never reach a public address. */
export function blogPreview(environment = process.env) {
  if (environment.BLOG_PREVIEW !== "true") return false;
  if (environment.SPAROWTYPE_SITE_URL || environment.VITE_SITE_URL || environment.VERCEL_ENV === "production")
    throw new Error("BLOG_PREVIEW shows drafts, so it cannot be used in a build for a public address.");
  return true;
}

export const BLOG_INDEX = {
  title: "Typing blog: exam rules, layouts and measured tips",
  h1: "SparowTyping blog",
  description: "Articles about typing tests, Hindi keyboard layouts and exam rules, with figures measured in our own typing engine and sources you can open.",
};

/** The header data the app needs for lists, titles and search data. */
export function summary({ slug, path: address, meta, minutes, draft }) {
  return { slug, path: address, title: meta.title, description: meta.description, lang: meta.lang, published: meta.published ?? null, updated: meta.updated ?? null, reviewer: meta.approvedBy ?? null, minutes, draft };
}

/** Entries in the shape of src/lib/seo-routes.json. Empty while nothing is published. */
export function blogRoutes(articles) {
  if (!articles.length) return {};
  const hidden = articles.every((article) => article.draft);
  return {
    "/blog": { ...BLOG_INDEX, schema: "blog", ...(hidden ? { draft: true } : {}) },
    ...Object.fromEntries(
      articles.map((article) => [
        article.path,
        { title: article.meta.title, h1: article.meta.title, description: article.meta.description, schema: "post", ...(article.meta.lang === "hi" ? { lang: "hi" } : {}), ...(article.draft ? { draft: true } : { published: article.meta.published, updated: article.meta.updated ?? article.meta.published }) },
      ]),
    ),
  };
}
