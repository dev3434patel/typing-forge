import { appPath, DEPLOYMENT_TARGET, PUBLIC_SITE_URL } from "./deployment";
import seoRoutes from "./seo-routes.json";
import { routes as blogRoutes } from "virtual:blog";
import { getUiLocale, intlLocale } from "@/i18n";

export interface PageSeo {
  title: string;
  description: string;
  indexable: boolean;
  canonicalPath?: string;
}

const page = (
  title: string,
  description: string,
  indexable = true,
  canonicalPath?: string,
): PageSeo => ({
  title: `${title} · SparowTyping`,
  description,
  indexable,
  canonicalPath,
});
interface SeoRouteData {
  title: string;
  description: string;
  schema: "app" | "article" | "games" | "game" | "blog" | "post";
  canonicalPath?: string;
  faq?: { q: string; a: string }[];
  h1: string;
  intro?: string;
  /** Page language when it is not English (the Hindi pages). */
  lang?: "en" | "hi";
  /** The same page in each language, for hreflang. */
  alternates?: { en: string; hi: string };
  breadcrumb?: string;
  /** Landing-copy key in src/domain/indic/landing/content.json. */
  landing?: string;
  /** Blog articles: first publication and last change. */
  published?: string;
  updated?: string;
  /** An unapproved article in a local preview: never indexed. */
  draft?: boolean;
}
/**
 * One source for route metadata: the app and the static build both read seo-routes.json, and both add
 * the approved blog articles from content/blog.
 */
export const SEO_ROUTE_DATA: Readonly<Record<string, SeoRouteData>> = { ...seoRoutes.routes, ...blogRoutes } as Record<string, SeoRouteData>;
export const PUBLIC_SEO_ROUTES: Readonly<Record<string, PageSeo>> = Object.fromEntries(
  Object.entries(SEO_ROUTE_DATA).map(([path, data]) => [path, page(data.title, data.description, !data.draft, data.canonicalPath)]),
);
const PRIVATE_PAGES: Readonly<Record<string, PageSeo>> = {
  "/hindi-admin": page("Hindi typing admin", "Pro access and exam preset tools for administrators.", false),
  "/studio": page("Practice studio", "Local themes, passage fonts and interface-language choices for your practice workspace.", false),
  "/progression": page("Your practice journey", "Owner-scoped quests, progression receipts, cosmetic rewards and practice goals.", false),
  "/classroom": page("Private classroom", "Manage private class codes and aggregate practice summaries without sharing keystroke content.", false),
  "/friends": page("Friends and private duels", "Account-only friend requests and server-replayed asynchronous typing duels.", false),
  "/arena": page("Human typing arena", "Create a private authenticated typing room with up to eight participants and server-replayed results.", false),
  "/stats": page(
    "Your typing progress",
    "Your owner-scoped typing history, measured key evidence and comparable practice results.",
    false,
  ),
  "/profile": page(
    "Your account and data",
    "Manage your account identity, local history, exports and deletion controls.",
    false,
  ),
  "/settings": page(
    "Practice preferences",
    "Choose your typing preferences, theme, language, keyboard reference and data controls.",
    false,
  ),
  "/auth": page(
    "Sign in or create an account",
    "Sign in to use optional account sync. Guest typing practice is available without an account.",
    false,
  ),
  "/ranked": page(
    "Server-issued typing challenge",
    "Request an authenticated typing challenge. Results remain provisional until the configured server accepts their replay.",
    false,
  ),
  "/race": page(
    "Typing races",
    "Practice with a labelled local opponent or use authenticated human rooms when the backend is available.",
    false,
  ),
  "/leaderboard": page(
    "Verified comparison rankings",
    "Browse results accepted by the configured server within matching typing rules and settings.",
    false,
  ),
  "/feedback": page(
    "Problems and ideas",
    "Tell us what does not work in SparowTyping, or what we could do better. You can add up to three pictures.",
    false,
  ),
  "/offline": page(
    "Offline practice",
    "See what works without a connection and manage this device’s public app download.",
    false,
  ),
};
/** Pages of the app that stay out of search engines. */
export const PRIVATE_ROUTES: readonly string[] = Object.keys(PRIVATE_PAGES);
const DYNAMIC_ROUTES = [/^\/verify\/[^/]+$/, /^\/race\/[^/]+$/, /^\/arena\/[^/]+$/, /^\/arcade(?:\/[^/]+)?$/];
/** False for an address the app answers with "Page not found". */
export function isKnownRoute(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  return Object.hasOwn(PUBLIC_SEO_ROUTES, path) || Object.hasOwn(PRIVATE_PAGES, path) || DYNAMIC_ROUTES.some((route) => route.test(path));
}
export function getRouteSeo(pathname: string): PageSeo {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  if (Object.hasOwn(PUBLIC_SEO_ROUTES, path)) return PUBLIC_SEO_ROUTES[path];
  if (Object.hasOwn(PRIVATE_PAGES, path)) return PRIVATE_PAGES[path];
  if (/^\/verify\/[^/]+$/.test(path))
    return page("Certificate check", "Check a SparowTyping Hindi typing certificate by its ID.", false);
  if (/^\/race\/[^/]+$/.test(path))
    return page(
      "Private race room",
      "An authenticated typing room. Room details are not intended for search indexing.",
      false,
    );
  return page(
    "Page not found",
    "This page is unavailable. Return to typing practice or explore the touch typing guide.",
    false,
  );
}
export function canonicalUrl(pathname: string, origin: string): string | null {
  const metadata = getRouteSeo(pathname);
  if (!metadata.indexable) return null;
  try {
    const parsed = new URL(PUBLIC_SITE_URL || origin);
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    )
      return null;
    const path =
      metadata.canonicalPath ??
      (pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/");
    const finalPath =
      DEPLOYMENT_TARGET === "github-pages" && path !== "/" ? path + "/" : path;
    return new URL(appPath(finalPath), parsed.origin).href;
  } catch {
    return null;
  }
}
function setMeta(
  documentValue: Document,
  attribute: "name" | "property",
  key: string,
  content: string,
) {
  let element = documentValue.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`,
  );
  if (!element) {
    element = documentValue.createElement("meta");
    element.setAttribute(attribute, key);
    documentValue.head.append(element);
  }
  element.content = content;
}
/** Route metadata follows the current origin; no invented deployment domain or private query values. */
export function applyRouteSeo(
  pathname: string,
  origin: string,
  documentValue: Document = document,
): void {
  const metadata = getRouteSeo(pathname);
  const canonical = canonicalUrl(pathname, origin);
  documentValue.title = metadata.title;
  setMeta(documentValue, "name", "description", metadata.description);
  setMeta(
    documentValue,
    "name",
    "robots",
    metadata.indexable ? "index,follow" : "noindex,nofollow",
  );
  setMeta(documentValue, "property", "og:title", metadata.title);
  setMeta(documentValue, "property", "og:description", metadata.description);
  const kind = SEO_ROUTE_DATA[pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/"]?.schema;
  setMeta(documentValue, "property", "og:type", kind === "post" ? "article" : "website");
  setMeta(documentValue, "name", "twitter:title", metadata.title);
  setMeta(documentValue, "name", "twitter:description", metadata.description);
  const image = new URL(
    appPath("/og-sparowtyping.png"),
    PUBLIC_SITE_URL || origin,
  ).href;
  setMeta(documentValue, "property", "og:image", image);
  setMeta(documentValue, "property", "og:image:width", "1200");
  setMeta(documentValue, "property", "og:image:height", "630");
  setMeta(documentValue, "name", "twitter:image", image);
  let schema = documentValue.head.querySelector<HTMLScriptElement>(
    "script[data-sparowtype-schema]",
  );
  if (canonical) {
    if (!schema) {
      schema = documentValue.createElement("script");
      schema.type = "application/ld+json";
      schema.dataset.sparowtypeSchema = "true";
      documentValue.head.append(schema);
    }
    const data = SEO_ROUTE_DATA[pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/"];
    // The static page already carries fuller data for this address (breadcrumbs, the
    // Hindi questions, the site name). Replace it only after moving to another page.
    if (!schemaDescribes(schema.textContent, canonical))
      schema.textContent = JSON.stringify(routeSchema(data, metadata, canonical, image));
  } else schema?.remove();
  let link = documentValue.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (canonical) {
    if (!link) {
      link = documentValue.createElement("link");
      link.rel = "canonical";
      documentValue.head.append(link);
    }
    link.href = canonical;
    setMeta(documentValue, "property", "og:url", canonical);
  } else {
    link?.remove();
    documentValue.head.querySelector('meta[property="og:url"]')?.remove();
  }
  const routeData = SEO_ROUTE_DATA[pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/"];
  // Hindi landing pages are always Hindi; every other page keeps the interface language the user chose.
  documentValue.documentElement.lang = routeData?.lang ?? intlLocale(getUiLocale());
  applyAlternates(documentValue, routeData?.alternates, origin);
}

/** hreflang links for pages that exist in English and Hindi; removed on every other page. */
function applyAlternates(documentValue: Document, alternates: SeoRouteData["alternates"], origin: string) {
  documentValue.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((element) => element.remove());
  if (!alternates) return;
  let base: URL;
  try {
    base = new URL(PUBLIC_SITE_URL || origin);
  } catch {
    return;
  }
  const entries: [string, string][] = [["en", alternates.en], ["hi", alternates.hi], ["x-default", alternates.en]];
  for (const [hreflang, path] of entries) {
    const link = documentValue.createElement("link");
    link.rel = "alternate";
    link.hreflang = hreflang;
    link.href = new URL(appPath(DEPLOYMENT_TARGET === "github-pages" ? `${path}/` : path), base.origin).href;
    documentValue.head.append(link);
  }
}

/** True when a page already holds the JSON-LD for this address. */
export function schemaDescribes(schema: string | null, canonical: string): boolean {
  try {
    return JSON.parse(schema || "{}")["@graph"]?.[0]?.url === canonical;
  } catch {
    return false;
  }
}

/** JSON-LD for a public route: the app, an article, the games collection or one game, plus FAQ when present. */
export function routeSchema(
  data: SeoRouteData | undefined,
  metadata: PageSeo,
  canonical: string,
  image: string,
): Record<string, unknown> {
  const name = metadata.title.replace(/ · SparowTyping$/, "");
  const main: Record<string, unknown> =
    data?.schema === "game"
      ? { "@type": "VideoGame", name, url: canonical, description: metadata.description, image, genre: ["Educational", "Typing"], gamePlatform: "Web browser", applicationCategory: "Game", operatingSystem: "Web", isAccessibleForFree: true, publisher: { "@type": "Organization", name: "SparowTyping" } }
      : data?.schema === "post"
        ? { "@type": "BlogPosting", headline: data.h1, url: canonical, mainEntityOfPage: canonical, description: metadata.description, image, inLanguage: data.lang ?? "en", ...(data.published ? { datePublished: data.published, dateModified: data.updated ?? data.published } : {}), author: { "@type": "Organization", name: "SparowTyping", url: new URL("/", canonical).href }, publisher: { "@type": "Organization", name: "SparowTyping" } }
      : data?.schema === "blog"
        ? { "@type": "Blog", name: data.h1, url: canonical, description: metadata.description, image, publisher: { "@type": "Organization", name: "SparowTyping" } }
      : data?.schema === "article"
        ? { "@type": "Article", headline: data.h1, url: canonical, description: metadata.description, image, publisher: { "@type": "Organization", name: "SparowTyping" } }
        : { "@type": "WebApplication", name: data?.schema === "games" ? name : "SparowTyping", url: canonical, applicationCategory: data?.schema === "games" ? "GameApplication" : "EducationalApplication", operatingSystem: "Web", description: metadata.description, image, isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } };
  const graph: Record<string, unknown>[] = [main];
  if (data?.faq?.length)
    graph.push({ "@type": "FAQPage", mainEntity: data.faq.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) });
  return { "@context": "https://schema.org", "@graph": graph };
}
