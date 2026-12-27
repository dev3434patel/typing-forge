/// <reference types="vite/client" />

declare module "virtual:keyboard-worker-url" {
  const url: string;
  export default url;
}

declare module "virtual:keyboard-bloom-url" {
  const url: string;
  export default url;
}

/** Blog articles, made by build/blog-plugin.ts from content/blog. */
declare module "virtual:blog" {
  import type { ArticleSummary } from "../build/blog/store.mjs";
  import type { Block } from "../build/blog/markdown.mjs";
  export const articles: ArticleSummary[];
  export const routes: Record<string, Record<string, unknown>>;
  export const loaders: Record<string, () => Promise<{ default: Block[] }>>;
}
