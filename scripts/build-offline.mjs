import { createHash } from "node:crypto";
import {
  readdir,
  readFile,
  writeFile,
  stat,
  unlink,
  mkdir,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveDeploymentConfig } from "../build/deployment-config.mjs";
import { blocksToHtml } from "../build/blog/markdown.mjs";
import { BLOG_DIRECTORY, BLOG_INDEX, blogPreview, blogRoutes, loadBlog } from "../build/blog/store.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Route titles, descriptions, FAQ and JSON-LD come from the same file the app uses.
const seoRoutes = JSON.parse(
  await readFile(path.join(root, "src", "lib", "seo-routes.json"), "utf8"),
).routes;
// Pages for one visitor stay out of search engines, but a browser tab, a bookmark and a shared link still show their name.
const privateRoutes = JSON.parse(await readFile(path.join(root, "src", "lib", "private-routes.json"), "utf8"));
const privatePages = { ...privateRoutes.pages, "/verify": privateRoutes.verify };
const withBlog = (articles) => ({ ...seoRoutes, ...blogRoutes(articles) });
// Main pages linked from every static page, so crawlers reach them without scripts.
const STATIC_LINKS = ["/", "/1-minute-typing-test", "/3-minute-typing-test", "/learn", "/lessons", "/games", "/touch-typing", "/average-typing-speed", "/typing-class-for-coaching-centres", "/keyboard-lab", "/hindi-typing-test", "/gujarati-typing-test", "/marathi-typing-test", "/indian-language-typing-test", "/about", "/privacy", "/terms", "/contact"];
// Full page text for the Hindi pages (English and /hi/), rendered into the static HTML for crawlers.
const landingContent = JSON.parse(
  await readFile(path.join(root, "src", "domain", "indic", "landing", "content.json"), "utf8"),
);
/** The source file behind the public addresses. Every page with landing copy and no line here is a Hindi test. */
const ROUTE_PAGES = {
  "/": "src/pages/Index.tsx",
  "/typing-test": "src/pages/Index.tsx",
  "/1-minute-typing-test": "src/pages/TimedTest.tsx",
  "/3-minute-typing-test": "src/pages/TimedTest.tsx",
  "/average-typing-speed": "src/pages/AverageTypingSpeed.tsx",
  "/typing-class-for-coaching-centres": "src/pages/CoachingClass.tsx",
  "/learn": "src/pages/Learn.tsx",
  "/typing-practice": "src/pages/Learn.tsx",
  "/practice": "src/pages/Learn.tsx",
  "/lessons": "src/pages/Lessons.tsx",
  "/touch-typing": "src/pages/TouchTyping.tsx",
  "/games": "src/arcade/ui/GamesHub.tsx",
  "/typing-games": "src/arcade/ui/GamesHub.tsx",
  "/gujarati-typing-test": "src/pages/IndicTypingTest.tsx",
  "/marathi-typing-test": "src/pages/IndicTypingTest.tsx",
  "/indian-language-typing-test": "src/pages/IndicTypingTest.tsx",
  "/hindi-typing": "src/pages/hindi/HindiTutorPage.tsx",
  "/hindi-keyboard-chart": "src/pages/hindi/HindiChartPage.tsx",
  "/hindi-typing-certificate": "src/pages/hindi/HindiCertificatePage.tsx",
};
/**
 * Asks for the app and the page's own code together with the document. Without this the browser
 * finds them one after the other, each a round trip later. The home page and the typing test may show
 * the opening film first, so there the page's code is fetched at a low priority behind it.
 */
export function preloadLinks(manifest, route, base = "/") {
  const landing = seoRoutes[route]?.landing;
  const page = ROUTE_PAGES[landing ?? route] ?? (landing ? "src/pages/hindi/HindiTestPage.tsx" : null);
  if (!page) return "";
  const application = Object.keys(manifest).find((key) => manifest[key].name === "App");
  if (!application || !manifest[page]) throw new Error(`No built file for ${route} (${page}).`);
  const seen = new Set(["index.html"]); // The entry is already in the document.
  const scripts = new Set();
  const styles = new Set();
  const visit = (key) => {
    if (seen.has(key)) return;
    seen.add(key);
    const item = manifest[key];
    scripts.add(item.file);
    for (const file of item.css ?? []) styles.add(file);
    for (const next of item.imports ?? []) visit(next);
  };
  visit(application);
  visit(page);
  const later = page === "src/pages/Index.tsx" ? ' fetchpriority="low"' : "";
  return [
    ...[...styles].map((file) => `<link rel="preload" as="style" crossorigin${later} href="${text(base + file)}">`),
    ...[...scripts].map((file) => `<link rel="modulepreload" crossorigin${later} href="${text(base + file)}">`),
  ].join("");
}
async function filesWithin(directory, prefix = "") {
  const entries = await readdir(path.join(directory, prefix), {
    withFileTypes: true,
  });
  const nested = await Promise.all(
    entries.map((entry) =>
      entry.isDirectory()
        ? filesWithin(directory, path.join(prefix, entry.name))
        : path.join(prefix, entry.name),
    ),
  );
  return nested.flat().map((file) => file.replaceAll(path.sep, "/"));
}
function text(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function setHeadValue(html, pattern, value) {
  return html.replace(pattern, (_match, start, end) => `${start}${text(value)}${end}`);
}
/** The title and description of a page, in the page itself and in what other sites show of it. */
function headDocument(html, data) {
  const title = `${data.title} · SparowTyping`;
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${text(title)}</title>`);
  out = setHeadValue(out, /(<meta\s+name="description"\s+content=")[^"]*("\s*\/?>)/, data.description);
  out = setHeadValue(out, /(<meta\s+property="og:title"\s+content=")[^"]*("\s*\/?>)/, title);
  out = setHeadValue(out, /(<meta\s+property="og:description"\s+content=")[^"]*("\s*\/?>)/, data.description);
  out = setHeadValue(out, /(<meta\s+name="twitter:title"\s+content=")[^"]*("\s*\/?>)/, title);
  return setHeadValue(out, /(<meta\s+name="twitter:description"\s+content=")[^"]*("\s*\/?>)/, data.description);
}
/** Gives a public route its own title, description, social tags, JSON-LD and no-JS content. */
function routeDocument(html, route, url, image, { seoRoutes, articles }, breadcrumbs = null, link = (target) => target) {
  const data = seoRoutes[route];
  if (!data) return html;
  let out = headDocument(html, data);
  out = setHeadValue(out, /(<meta\s+property="og:locale"\s+content=")[^"]*("\s*\/?>)/, data.lang === "hi" ? "hi_IN" : "en_US");
  const name = data.title;
  const main =
    data.schema === "game"
      ? { "@type": "VideoGame", name, url, description: data.description, image, genre: ["Educational", "Typing"], gamePlatform: "Web browser", applicationCategory: "Game", operatingSystem: "Web", isAccessibleForFree: true, publisher: { "@type": "Organization", name: "SparowTyping" } }
      : data.schema === "post"
        ? { "@type": "BlogPosting", headline: data.h1, url, mainEntityOfPage: url, description: data.description, image, inLanguage: data.lang ?? "en", ...(data.published ? { datePublished: data.published, dateModified: data.updated } : {}), author: { "@type": "Organization", name: "SparowTyping", url: breadcrumbs?.[0].url ?? "/" }, publisher: { "@type": "Organization", name: "SparowTyping" } }
      : data.schema === "blog"
        ? { "@type": "Blog", name: data.h1, url, description: data.description, image, publisher: { "@type": "Organization", name: "SparowTyping" } }
      : data.schema === "article"
        ? { "@type": "Article", headline: data.h1, url, description: data.description, image, publisher: { "@type": "Organization", name: "SparowTyping" } }
        : { "@type": "WebApplication", name: data.schema === "games" ? name : "SparowTyping", url, applicationCategory: data.schema === "games" ? "GameApplication" : "EducationalApplication", operatingSystem: "Web", description: data.description, image, isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } };
  const graph = [main];
  const landing = data.landing ? landingContent[data.landing]?.[data.lang ?? "en"] : null;
  const faqItems = landing?.faq ?? data.faq ?? [];
  if (data.lang) main.inLanguage = data.lang;
  if (faqItems.length)
    graph.push({ "@type": "FAQPage", mainEntity: faqItems.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) });
  // The home page names the site for search results.
  if (route === "/")
    graph.push({ "@type": "WebSite", name: "SparowTyping", alternateName: ["Sparow Typing", "SparowType"], url }, { "@type": "Organization", name: "SparowTyping", url, sameAs: ["https://github.com/dev3434patel/typing-forge"], logo: image.replace("og-sparowtyping.png", "icon-512.png") });
  if (breadcrumbs)
    graph.push({ "@type": "BreadcrumbList", itemListElement: breadcrumbs.map((crumb, index) => ({ "@type": "ListItem", position: index + 1, name: crumb.name, item: crumb.url })) });
  const schema = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c");
  out = out.replace(/<script type="application\/ld\+json" data-sparowtype-schema="true">[\s\S]*?<\/script>/, "");
  out = out.replace("</head>", `<script type="application/ld+json" data-sparowtype-schema="true">${schema}</script></head>`);
  const faq = faqItems.map((item) => `<h3>${text(item.q)}</h3><p>${text(item.a)}</p>`).join("");
  const sections = (landing?.sections ?? [])
    .map((section) => `<h2>${text(section.h2)}</h2>${(section.paragraphs ?? []).map((paragraph) => `<p>${text(paragraph)}</p>`).join("")}${section.bullets?.length ? `<ul>${section.bullets.map((bullet) => `<li>${text(bullet)}</li>`).join("")}</ul>` : ""}`)
    .join("");
  const article = articles.find((item) => item.path === route);
  if (article) out = setHeadValue(out, /(<meta\s+property="og:type"\s+content=")[^"]*("\s*\/?>)/, "article");
  const story = article
    ? blocksToHtml(article.blocks, link)
    : data.schema === "blog"
      ? `<ul>${articles.map((item) => `<li><a href="${text(link(item.path))}">${text(item.meta.title)}</a><p>${text(item.meta.description)}</p></li>`).join("")}</ul>`
      : data.schema === "games"
        ? `<ul>${Object.keys(seoRoutes).filter((target) => seoRoutes[target].schema === "game").map((target) => `<li><a href="${text(link(target))}">${text(seoRoutes[target].h1)}</a>: ${text(seoRoutes[target].description)}</li>`).join("")}</ul>`
        : "";
  const crumbs = breadcrumbs ? `<nav aria-label="Breadcrumb">${breadcrumbs.map((crumb) => `<a href="${text(crumb.url)}">${text(crumb.name)}</a>`).join(" / ")}</nav>` : "";
  const related = landing
    ? `<nav>${Object.keys(landingContent)
        .filter((key) => key !== data.landing)
        .map((key) => {
          const target = data.lang === "hi" ? `/hi${key}` : key;
          return `<a href="${text(target)}" hreflang="${data.lang ?? "en"}">${text(landingContent[key][data.lang ?? "en"].breadcrumb)}</a>`;
        })
        .join(" ")}</nav>`
    : `<nav>${[...STATIC_LINKS, ...(articles.length ? ["/blog"] : [])].map((target) => `<a href="${text(link(target))}">${text(seoRoutes[target].h1)}</a>`).join(" ")}</nav>`;
  const note = article || data.schema === "blog" ? "" : data.lang === "hi" ? "टाइपिंग टेस्ट चलाने के लिए SparowTyping को JavaScript चाहिए।" : "SparowTyping needs JavaScript to run the typing test and games.";
  const faqTitle = faqItems.length && landing ? `<h2>${data.lang === "hi" ? "प्रश्न" : "Questions"}</h2>` : "";
  const noscript = `<noscript><section class="seo-fallback">${crumbs}<h1>${text(data.h1)}</h1>${data.intro ? `<p>${text(data.intro)}</p>` : ""}<p>${text(data.description)}</p>${story}${sections}${faqTitle}${faq}${related}${note ? `<p>${note}</p>` : ""}</section></noscript>`;
  out = out.replace(/<noscript><section class="seo-fallback">[\s\S]*?<\/noscript>/, "");
  if (data.lang) out = out.replace(/<html\b([^>]*?)\slang="[^"]*"/, `<html$1 lang="${data.lang}"`);
  return out.replace("</body>", `${noscript}</body>`);
}
/** RSS feed of the approved articles, for feed readers and search engines. */
function feed(articles, absolute) {
  const items = articles
    .map(({ path: address, meta }) => `<item><title>${text(meta.title)}</title><link>${absolute(address)}</link><guid>${absolute(address)}</guid><description>${text(meta.description)}</description><pubDate>${new Date(`${meta.published}T00:00:00Z`).toUTCString()}</pubDate></item>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${text(BLOG_INDEX.h1)}</title><link>${absolute("/blog")}</link><description>${text(BLOG_INDEX.description)}</description>${items}</channel></rss>`;
}
// Recovery must remain readable before JavaScript or the lazy app stylesheet
// can load. These classes belong only to this static, public document.
const recoveryStyles = `
:root { color-scheme: dark; font-family: "Inter Variable", "Inter Fallback", system-ui, sans-serif; }
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; min-width: 0; background: #0f1218; color: #eceff4; }
.recovery-shell { width: 100%; max-width: 52rem; margin: 0 auto; padding: clamp(48px, 10vh, 112px) clamp(20px, 5vw, 56px); }
.recovery-brand { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 48px; font: 700 18px/1.4 "Chakra Petch", "Chakra Petch Fallback", system-ui, sans-serif; letter-spacing: -0.04em; }
.recovery-logo { display: inline-flex; align-items: center; color: #ffffff; }
.recovery-logo svg { flex: none; width: 1.947em; height: 2.278em; margin-right: 0.193em; fill: currentColor; }
.recovery-logo svg + svg { width: 6.889em; height: 1.25em; margin: -0.178em 0 0; }
.recovery-logo .recovery-wings { fill: #2baae2; }
.recovery-badge { padding: 4px 8px; border: 1px solid #717a8a; border-radius: 6px; color: #a3abb9; font: 500 11px/1.5 "Inter Variable", system-ui, sans-serif; letter-spacing: 0.04em; }
.recovery-title { margin: 0; font: 650 clamp(32px, 6vw, 48px)/1.2 "Chakra Petch", "Chakra Petch Fallback", system-ui, sans-serif; letter-spacing: -0.035em; overflow-wrap: anywhere; text-wrap: balance; }
.recovery-copy { max-width: 60ch; margin: 24px 0 0; color: #a3abb9; font-size: 16px; line-height: 1.75; overflow-wrap: anywhere; }
.recovery-actions { display: flex; flex-wrap: wrap; gap: 12px; min-width: 0; margin-top: 32px; }
.recovery-link { display: inline-flex; align-items: center; justify-content: center; min-width: 0; max-width: 100%; min-height: 44px; padding: 12px 18px; border: 1px solid #717a8a; border-radius: 10px; background: #171b23; color: #eceff4; font-size: 14px; font-weight: 600; line-height: 1.5; text-align: center; text-decoration: none; overflow-wrap: anywhere; }
.recovery-link-primary { border-color: #2baae2; background: #2baae2; color: #06202e; }
.recovery-link:hover { border-color: #2baae2; background: #1f242e; }
.recovery-link-primary:hover { background: #62c2ec; }
.recovery-link:focus-visible { outline: 2px solid #2baae2; outline-offset: 4px; }
.recovery-link-primary:focus-visible { outline-color: #eceff4; }
@media (max-width: 420px) { .recovery-actions { flex-direction: column; } .recovery-link { width: 100%; } }
`;
export async function buildOffline(
  outputDirectory = path.join(root, "dist"),
  options = {},
) {
  const deployment = resolveDeploymentConfig({ ...process.env, ...options });
  const base = deployment.base;
  const articles = loadBlog({
    preview: blogPreview({ ...process.env, ...options }),
    directory: options.blogDirectory || BLOG_DIRECTORY,
  });
  const seoRoutes = withBlog(articles);
  const publicRoutes = Object.keys(seoRoutes);
  const pages = { seoRoutes, articles };
  const appPath = (route) => base + route.replace(/^\/+/, "");
  const publicPath = (route) =>
    appPath(
      deployment.target === "github-pages" && route !== "/"
        ? route + "/"
        : route,
    );
  const output = path.resolve(outputDirectory);
  let html = await readFile(path.join(output, "index.html"), "utf8");
  // Public metadata images are not transformed by Vite's asset pipeline.
  const imagePath = appPath("/og-sparowtyping.png");
  const siteUrl = deployment.siteUrl ? new URL(deployment.siteUrl) : null;
  if (
    siteUrl &&
    (!["http:", "https:"].includes(siteUrl.protocol) ||
      siteUrl.username ||
      siteUrl.password ||
      siteUrl.search ||
      siteUrl.hash ||
      siteUrl.pathname !== base)
  )
    throw new Error(
      "SPAROWTYPE_SITE_URL must match the public application base, without credentials, query or fragment.",
    );
  const image = siteUrl ? new URL(imagePath, siteUrl.origin).href : imagePath;
  html = html.replace(
    /(<meta\s+(?:property="og:image"|name="twitter:image")\s+content=")[^"]*("\s*\/?\s*>)/g,
    `$1${text(image)}$2`,
  );
  const withoutCanonical = (value) =>
    value
      .replace(/<link\b[^>]*rel="canonical"[^>]*>/gi, "")
      .replace(/<meta\b[^>]*property="og:url"[^>]*>/gi, "");
  html = withoutCanonical(html);
  html = routeDocument(html, "/", siteUrl ? siteUrl.href : base, image, pages, null, publicPath);
  if (siteUrl)
    html = html.replace(
      "</head>",
      `<link rel="canonical" href="${text(siteUrl.href)}"><meta property="og:url" content="${text(siteUrl.href)}"></head>`,
    );
  const built = await readFile(path.join(output, ".vite", "manifest.json"), "utf8").then(JSON.parse, () => null);
  // The other pages are made from `html` and name their own code. With the PHP server this file also answers for
  // /auth, /stats and other addresses without a document of their own, and those must not ask for the home page.
  await writeFile(path.join(output, "index.html"), built && deployment.frontendOnly ? html.replace("</head>", `${preloadLinks(built, "/", base)}</head>`) : html);
  const manifestPath = path.join(output, "site.webmanifest");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.id = base;
  manifest.start_url = base;
  manifest.scope = base;
  if (Array.isArray(manifest.icons))
    manifest.icons = manifest.icons.map((icon) => ({
      ...icon,
      src: appPath(icon.src.split("/").at(-1)),
    }));
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  const assetFiles = (await filesWithin(path.join(output, "assets"))).filter(
    // Articles are read online, so the offline practice download leaves their text out.
    (file) => /\.(?:js|css|woff2?|png|svg|webp|ico)$/.test(file) && !file.startsWith("blog-post-"),
  );
  if (!assetFiles.some((file) => file.endsWith(".js")))
    throw new Error(
      "A completed Vite build is required before preparing offline files.",
    );
  const cssLinks = [...html.matchAll(/<link\b[^>]*>/g)]
    .map((match) => match[0])
    .filter((tag) => /rel="stylesheet"/.test(tag))
    .join("\n");
  // The opening build inlines the same self-hosted font faces. Keep them in
  // static recovery too; the public font files remain in the cache allowlist.
  const inlineFonts =
    html.match(
      /<style\b[^>]*\bdata-inline-fonts\b[^>]*>[\s\S]*?<\/style>/i,
    )?.[0] || "";
  const offlineHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#0f1218"><title>Connection unavailable · SparowTyping</title>
${cssLinks}${inlineFonts}<style data-offline-recovery>${recoveryStyles}</style></head>
<body><main id="main-content" class="recovery-shell">
<p class="recovery-brand"><span class="recovery-logo"><svg viewBox="8.3 1.56 79.4 92.88" aria-hidden="true"><path class="recovery-wings" d="M8.3 5.24 66.25 44.55 12.09 44.58 19.57 32.8ZM44.22 25.14 51.53 21.49 35.63 1.56 32.24 16.21Z"/><path d="M48.32 27.19 71.3 17.2 87.7 38.16 77.28 36.24 70.81 43.24ZM9.8 94.44 31.73 57.37 32.19 49.23 65.39 49.23 49.7 67.46 32.31 67.28Z"/></svg><svg viewBox="0 0 6889 1250" role="img" aria-label="SparowTyping"><path class="recovery-wings" d="M3846 975v-595h-213v-121h569v121h-212v595zM4230 456h146l124 369l121 -369h142l-183 499l-33 91q-18 45-34 69q-17 24-38 39q-21 15-52 23q-31 8-70 8q-40 0-78-8l-12 -107q32 6 58 6q48 0 71-28q23-28 35-72zM4847 456h128v77q25-39 67-64q43-24 94-24q91 0 154 71q63 70 63 197q0 130-64 202q-63 72-154 72q-43 0-77-17q-35-17-74-59v261h-137zM4983 707q0 87 34 129q35 42 85 42q48 0 79-38q32-39 32-126q0-82-33-121q-32-40-81-40q-50 0-83 39q-33 39-33 115zM5462 386v-127h137v127zM5462 975v-519h137v519zM6211 975h-137v-265q0-84-9-108q-9-25-28-39q-20-13-48-13q-36 0-64 19q-28 20-39 52q-10 32-10 119v235h-138v-519h128v77q68-88 171-88q45 0 83 16q37 16 57 42q19 25 27 57q7 33 7 93zM6338 1009l156 19q4 28 18 38q20 14 62 14q54 0 80-16q19-10 28-34q6-17 6-63v-76q-61 84-155 84q-105 0-166-88q-47-70-47-174q0-131 62-199q63-69 156-69q96 0 159 84v-73h128v466q0 92-15 137q-15 45-42 71q-28 26-73 41q-46 14-116 14q-132 0-187-45q-55-45-55-114q0-7 1-17zM6460 705q0 83 32 121q32 38 79 38q50 0 85-39q35-39 35-117q0-80-34-119q-33-39-84-39q-49 0-81 38q-32 38-32 117z"/><path d="M36 742l141 -14q12 71 51 104q39 34 105 34q70 0 105-30q36-29 36-69q0-25-15-43q-15-18-52-31q-26-9-116-31q-116-29-163-71q-66-59-66-144q0-55 31-103q31-47 89-72q59-25 141-25q135 0 203 59q68 59 72 158l-145 6q-9-55-40-79q-30-24-91-24q-63 0-99 25q-23 17-23 45q0 25 22 43q27 23 132 48q106 25 156 52q51 26 80 72q28 47 28 115q0 61-34 115q-34 53-97 80q-62 26-155 26q-136 0-209-63q-73-63-87-183zM735 456h128v77q25-39 67-64q43-24 94-24q91 0 154 71q63 70 63 197q0 130-64 202q-63 72-154 72q-43 0-77-17q-35-17-74-59v261h-137zM871 707q0 87 34 129q35 42 85 42q48 0 79-38q32-39 32-126q0-82-33-121q-32-40-81-40q-50 0-83 39q-33 39-33 115zM1452 615l-124 -23q21-75 72-111q51-36 152-36q92 0 137 21q45 22 63 56q19 33 19 122l-2 161q0 68 7 100q6 33 24 70h-135q-6-14-14-41q-3-12-5-16q-35 35-75 52q-40 17-85 17q-80 0-126-44q-47-43-47-110q0-44 21-78q21-34 59-53q38-18 109-32q97-18 134-33v-14q0-40-20-56q-19-17-74-17q-36 0-57 14q-20 15-33 51zM1636 726q-27 9-84 21q-57 12-74 24q-27 19-27 48q0 29 21 50q22 21 55 21q37 0 71-24q25-19 32-46q6-17 6-67zM2037 975h-137v-519h127v74q33-52 59-69q26-16 60-16q46 0 90 26l-43 119q-34-22-64-22q-29 0-49 16q-20 16-31 57q-12 42-12 174zM2263 708q0-68 34-132q34-64 95-98q62-33 138-33q118 0 193 76q75 77 75 193q0 118-76 195q-76 78-191 78q-71 0-136-33q-64-32-98-94q-34-62-34-152zM2404 716q0 77 36 118q37 41 91 41q53 0 90-41q36-41 36-119q0-76-36-117q-37-41-90-41q-54 0-91 41q-36 41-36 118zM3002 975l-164 -519h134l97 340l89 -340h133l86 340l99 -340h135l-166 519h-132l-89 -333l-88 333z"/></svg></span><span class="recovery-badge">Offline</span></p>
<h1 class="recovery-title">This page needs a connection.</h1>
<p class="recovery-copy">Your browser can reopen the public practice workspace from its completed app download. Account requests, live rankings and human races need a connection. Your local typing history is not removed.</p>
<nav aria-label="Offline recovery" class="recovery-actions"><a class="recovery-link recovery-link-primary" href="${base}">Open guest practice</a><a class="recovery-link" href="${appPath("/learn")}">Open the lessons</a><a class="recovery-link" href="${appPath("/offline")}">Offline information</a></nav>
</main></body></html>`;
  // Keep the static fallback distinct from routed /offline: clean-URL hosts
  // resolve offline.html before the SPA, hiding its actual controls online.
  await writeFile(path.join(output, "_offline-recovery.html"), offlineHtml);
  const allOutputFiles = await filesWithin(output);
  const rootPublicFiles = allOutputFiles.filter(
    (file) =>
      !file.includes("/") &&
      (file === "theme.js" || /\.(?:svg|png|ico|webmanifest)$/.test(file)),
  );
  const publicFontFiles = allOutputFiles.filter((file) =>
    /^fonts\/[^/]+\.(?:css|woff2?)$/.test(file),
  );
  const relativePaths = [
    "/index.html",
    "/_offline-recovery.html",
    ...assetFiles.map((file) => "/assets/" + file),
    ...rootPublicFiles.map((file) => "/" + file),
    ...publicFontFiles.map((file) => "/" + file),
  ].sort();
  const paths = relativePaths.map((file) => appPath(file));
  const digest = createHash("sha256");
  const template = await readFile(path.join(root, "public", "sw.js"), "utf8");
  digest.update(template);
  digest.update(
    JSON.stringify({ base, frontendOnly: deployment.frontendOnly }),
  );
  for (let index = 0; index < paths.length; index++) {
    digest.update(paths[index]);
    digest.update(
      await readFile(path.join(output, relativePaths[index].slice(1))),
    );
  }
  const version = digest.digest("hex").slice(0, 20);
  const worker = template
    .replace("__SPAROWTYPE_BUILD__", version)
    .replace("/*__SPAROWTYPE_PRECACHE__*/ []", JSON.stringify(paths))
    .replace('/*__SPAROWTYPE_BASE__*/ "/"', JSON.stringify(base))
    .replace(
      "/*__SPAROWTYPE_STATIC__*/ false",
      JSON.stringify(deployment.frontendOnly),
    );
  if (
    worker.includes("__SPAROWTYPE_BUILD__") ||
    worker.includes("/*__SPAROWTYPE_PRECACHE__*/")
  )
    throw new Error("Offline template injection failed.");
  await writeFile(path.join(output, "sw.js"), worker);
  const bytes = (
    await Promise.all(
      relativePaths.map((file) => stat(path.join(output, file.slice(1)))),
    )
  ).reduce((sum, file) => sum + file.size, 0);
  await writeFile(
    path.join(output, "offline-build.json"),
    JSON.stringify({ version, publicFiles: paths.length, bytes }, null, 2),
  );
  // The real deployment origin is optional; never invent a production hostname.
  let sitemap = false;
  const robots = await readFile(path.join(output, "robots.txt"), "utf8").catch(
    () => "User-agent: *\nAllow: /\n",
  );
  const cleanRobots = robots.replace(/^Sitemap:.*$/gm, "").trimEnd();
  if (siteUrl) {
    const origin = siteUrl;
    if (
      !["http:", "https:"].includes(origin.protocol) ||
      origin.username ||
      origin.password
    )
      throw new Error(
        "SPAROWTYPE_SITE_URL must be a public HTTP(S) origin without credentials.",
      );
    const absolute = (route) => text(new URL(publicPath(route), origin.origin).href);
    const entry = (route) => {
      const alternates = seoRoutes[route].alternates;
      const links = alternates
        ? [["en", alternates.en], ["hi", alternates.hi], ["x-default", alternates.en]]
            .map(([lang, target]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${absolute(target)}"/>`)
            .join("")
        : "";
      const changed = seoRoutes[route].updated;
      return `<url><loc>${absolute(route)}</loc>${changed ? `<lastmod>${changed}</lastmod>` : ""}${links}</url>`;
    };
    const urlset = (routes) =>
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${routes.map(entry).join("")}</urlset>`;
    // Addresses that point to another page as the original stay out of the sitemap.
    await writeFile(path.join(output, "sitemap.xml"), urlset(publicRoutes.filter((route) => !seoRoutes[route].canonicalPath && !seoRoutes[route].draft)));
    if (articles.length) await writeFile(path.join(output, "blog-feed.xml"), feed(articles, absolute));
    // Per-language sitemap for the Hindi-language pages.
    await writeFile(path.join(output, "sitemap-hi.xml"), urlset(publicRoutes.filter((route) => seoRoutes[route].lang === "hi")));
    await writeFile(
      path.join(output, "robots.txt"),
      cleanRobots +
        `\nSitemap: ${new URL(appPath("/sitemap.xml"), origin.origin).href}\nSitemap: ${new URL(appPath("/sitemap-hi.xml"), origin.origin).href}\n`,
    );
    sitemap = true;
  } else {
    for (const file of ["sitemap.xml", "sitemap-hi.xml"])
      await unlink(path.join(output, file)).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    await writeFile(path.join(output, "robots.txt"), cleanRobots + "\n");
  }
  {
    // Every public route gets its own document (title, description, JSON-LD),
    // so crawlers and link previews see the right page without running scripts.
    // Pages also needs the private routes as real directories because it has
    // no SPA rewrite. Queries stay in the URL and unknown paths remain 404s.
    const routes = [
      ...publicRoutes,
      ...(deployment.frontendOnly
        ? Object.keys(privatePages)
        : []),
    ];
    for (const route of routes.filter((route) => route !== "/")) {
      const directory = path.join(output, route.slice(1));
      await mkdir(directory, { recursive: true });
      let routeHtml = withoutCanonical(html);
      if (!publicRoutes.includes(route))
        routeHtml = headDocument(routeHtml, privatePages[route]).replace(
          "</head>",
          '<meta name="robots" content="noindex,nofollow"></head>',
        );
      else {
        const canonical = siteUrl
          ? new URL(publicPath(seoRoutes[route].canonicalPath || route), siteUrl.origin).href
          : null;
        const data = seoRoutes[route];
        const absolute = (target) => (siteUrl ? new URL(publicPath(target), siteUrl.origin).href : publicPath(target));
        const breadcrumbs = data.landing
          ? [
              { name: data.lang === "hi" ? "SparowTyping" : "Home", url: absolute(data.lang === "hi" ? "/hi/hindi-typing-test" : "/") },
              { name: data.breadcrumb || data.h1, url: absolute(route) },
            ]
          : [
              { name: "Home", url: absolute("/") },
              ...(data.schema === "post" ? [{ name: BLOG_INDEX.h1, url: absolute("/blog") }] : []),
              ...(data.schema === "game" ? [{ name: seoRoutes["/games"].h1, url: absolute("/games") }] : []),
              { name: data.h1, url: canonical || publicPath(route) },
            ];
        routeHtml = routeDocument(routeHtml, route, canonical || publicPath(route), image, pages, breadcrumbs, publicPath);
        if (data.draft) routeHtml = routeHtml.replace("</head>", '<meta name="robots" content="noindex,nofollow"></head>');
        if (siteUrl && (data.schema === "blog" || data.schema === "post"))
          routeHtml = routeHtml.replace("</head>", `<link rel="alternate" type="application/rss+xml" title="${text(BLOG_INDEX.h1)}" href="${absolute("/blog-feed.xml").replace(/\/$/, "")}"></head>`);
        if (data.alternates && siteUrl)
          routeHtml = routeHtml.replace(
            "</head>",
            `${[["en", data.alternates.en], ["hi", data.alternates.hi], ["x-default", data.alternates.en]]
              .map(([lang, target]) => `<link rel="alternate" hreflang="${lang}" href="${text(absolute(target))}">`)
              .join("")}</head>`,
          );
        if (canonical)
          routeHtml = routeHtml.replace(
            "</head>",
            `<link rel="canonical" href="${text(canonical)}"><meta property="og:url" content="${text(canonical)}"></head>`,
          );
      }
      if (built && publicRoutes.includes(route))
        routeHtml = routeHtml.replace("</head>", `${preloadLinks(built, route, base)}</head>`);
      await writeFile(path.join(directory, "index.html"), routeHtml);
    }
  }
  if (deployment.frontendOnly) {
    await writeFile(
      path.join(output, "404.html"),
      headDocument(withoutCanonical(html), { title: "Page not found", description: "This page is not here. Go back to typing practice or read the touch typing guide." }).replace(
        "</head>",
        '<meta name="robots" content="noindex,nofollow"></head>',
      ),
    );
    await writeFile(path.join(output, ".nojekyll"), "");
  }
  await writeFile(
    path.join(output, "deployment.json"),
    JSON.stringify(
      {
        target: deployment.target,
        base,
        frontendOnly: deployment.frontendOnly,
        api: deployment.frontendOnly ? "disabled" : "configured-separately",
        siteUrl: deployment.siteUrl || null,
      },
      null,
      2,
    ) + "\n",
  );
  return { version, publicFiles: paths.length, bytes, sitemap };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const result = await buildOffline(process.argv[2] || undefined);
  process.stdout.write(
    `Offline public app prepared: ${result.publicFiles} files, ${result.bytes} bytes, version ${result.version}. Sitemap ${result.sitemap ? "uses the configured origin" : "omitted until SPAROWTYPE_SITE_URL is configured"}.\n`,
  );
}
