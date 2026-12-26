/** What the site already says, for the draft checks and for the writer's brief. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { BLOG_DIRECTORY, loadDrafts, loadPosts } from "../../build/blog/store.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const json = async (...parts) => JSON.parse(await readFile(path.join(root, ...parts), "utf8"));
/** Compiling and measuring take seconds and always give the same answer, so both happen once per run. */
const once = (make) => {
  const kept = new Map();
  return (name) => kept.get(name) ?? kept.set(name, make(name)).get(name);
};
const load = once(async (name) => (await runnerImport(path.join(root, "scripts", "blog", name), { configFile: false, logLevel: "error" })).module);
const fact = once(async (name) => {
  const module = await load("facts.ts");
  if (typeof module[name] !== "function") throw new Error(`Unknown fact "${name}". Known: ${Object.keys(module).join(", ")}.`);
  return module[name]();
});
const strings = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);

export async function siteContext(directory = BLOG_DIRECTORY) {
  const [{ checkKeys }, { routes }, landing, plan] = await Promise.all([load("keys.ts"), json("src", "lib", "seo-routes.json"), json("src", "domain", "indic", "landing", "content.json"), loadTopics(directory)]);
  const articles = [...loadPosts(directory, { verify: false }), ...loadDrafts(directory)];
  const pages = Object.entries(routes).map(([address, data]) => {
    const page = data.landing ? landing[data.landing]?.[data.lang ?? "en"] : null;
    return { path: address, title: data.title, text: strings([data.h1, data.description, data.intro ?? "", data.faq ?? [], page ?? []]).join("\n") };
  });
  // A draft may link to an approved article, never to another draft.
  const known = [...Object.keys(routes), "/feedback", "/blog", ...articles.filter(({ draft }) => !draft).map((article) => article.path)];
  return { routes: known, pages, articles, taken: plan.takenOnSisterSites, checkKeys };
}

export async function loadTopics(directory = BLOG_DIRECTORY) {
  return JSON.parse(await readFile(path.join(directory, "topics.json"), "utf8"));
}

/** Measures the named facts with the site's own engine. */
export async function measure(names) {
  const wanted = names ?? Object.keys(await load("facts.ts"));
  return Object.fromEntries(await Promise.all(wanted.map(async (name) => [name, await fact(name)])));
}
