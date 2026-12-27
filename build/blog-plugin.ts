import path from "node:path";
import type { Plugin } from "vite";
import { BLOG_DIRECTORY, blogPreview, blogRoutes, loadBlog, summary } from "./blog/store.mjs";

const INDEX = "virtual:blog";
const POST = "virtual:blog-post/";

/**
 * Gives the app its blog: `virtual:blog` lists the articles and their search data, and each article's
 * text is a chunk of its own that loads only on its page.
 */
export function blogPlugin(environment: Record<string, string | undefined> = process.env): Plugin {
  const load = () => loadBlog({ preview: blogPreview(environment) });
  return {
    name: "sparowtype-blog",
    resolveId(id) {
      return id === INDEX || id.startsWith(POST) ? `\0${id}` : null;
    },
    load(id) {
      if (id === `\0${INDEX}`) {
        const articles = load();
        return [
          `export const articles = ${JSON.stringify(articles.map(summary))};`,
          `export const routes = ${JSON.stringify(blogRoutes(articles))};`,
          `export const loaders = {${articles.map(({ slug }) => `${JSON.stringify(slug)}: () => import(${JSON.stringify(POST + slug)})`).join(",")}};`,
        ].join("\n");
      }
      if (id.startsWith(`\0${POST}`)) {
        const article = load().find(({ slug }) => slug === id.slice(POST.length + 1));
        if (!article) throw new Error(`Unknown blog article: ${id}`);
        return `export default ${JSON.stringify(article.blocks)};`;
      }
      return null;
    },
    configureServer(server) {
      server.watcher.add(BLOG_DIRECTORY);
      server.watcher.on("all", (_event, file) => {
        if (!path.resolve(file).startsWith(BLOG_DIRECTORY + path.sep)) return;
        server.moduleGraph.invalidateAll();
        server.ws.send({ type: "full-reload" });
      });
    },
  };
}

/** Article chunks carry this prefix, so the offline download can leave them out. */
export const blogChunkName = (chunk: { facadeModuleId?: string | null }) =>
  chunk.facadeModuleId?.startsWith(`\0${POST}`) ? "assets/blog-post-[name]-[hash].js" : "assets/[name]-[hash].js";
