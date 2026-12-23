#!/usr/bin/env node
/**
 * Writes the Hindi pages' SEO entries (English and /hi/ versions) into src/lib/seo-routes.json from the
 * landing copy in src/domain/indic/landing/content.json, so there is one source for the words. Run it
 * after editing the landing copy: `node scripts/sync-hindi-seo.mjs`. A test fails if the two drift.
 *
 * Entries stay small (no long sections) because the app bundles seo-routes.json; the static build reads
 * content.json directly for the full page text.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seoFile = path.join(root, "src", "lib", "seo-routes.json");
const contentFile = path.join(root, "src", "domain", "indic", "landing", "content.json");

/** Article pages explain; the rest are tools. */
const ARTICLE = new Set(["/hindi-keyboard-chart", "/hindi-typing-certificate"]);

export function hindiSeoEntries(content) {
  const entries = {};
  for (const [enPath, copy] of Object.entries(content)) {
    const hiPath = `/hi${enPath}`;
    for (const [locale, routePath] of [["en", enPath], ["hi", hiPath]]) {
      const page = copy[locale];
      if (!page) continue;
      entries[routePath] = {
        title: page.title,
        description: page.description,
        schema: ARTICLE.has(enPath) ? "article" : "app",
        h1: page.h1,
        intro: page.intro,
        lang: locale,
        alternates: { en: enPath, hi: hiPath },
        breadcrumb: page.breadcrumb,
        landing: enPath,
      };
    }
  }
  return entries;
}

export function syncedRoutes(routes, content) {
  const hindi = hindiSeoEntries(content);
  const next = {};
  // Keep the existing order; Hindi entries replace old ones in place and new ones go at the end.
  for (const [route, data] of Object.entries(routes)) next[route] = hindi[route] ?? data;
  for (const [route, data] of Object.entries(hindi)) if (!next[route]) next[route] = data;
  return next;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const seo = JSON.parse(await readFile(seoFile, "utf8"));
  const content = JSON.parse(await readFile(contentFile, "utf8"));
  seo.routes = syncedRoutes(seo.routes, content);
  await writeFile(seoFile, `${JSON.stringify(seo, null, 2)}\n`);
  process.stdout.write(`Hindi SEO entries synced: ${Object.keys(hindiSeoEntries(content)).length} routes.\n`);
}
