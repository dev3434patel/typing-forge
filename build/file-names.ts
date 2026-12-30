import { blogChunkName } from "./blog-plugin";

/**
 * Filters against cookie notices block files by names like these. The privacy page and the notice itself need them,
 * so they get a plain name. Files of the ads keep theirs: a visitor who blocks them gets the page without ads.
 */
const plain = (name: string) => (/^cookies?\b/i.test(name) ? "choices" : name);

export const chunkName = (chunk: { name: string; facadeModuleId?: string | null }) =>
  blogChunkName(chunk).replace("[name]", plain(chunk.name) === chunk.name ? "[name]" : plain(chunk.name));
export const assetName = (asset: { names: string[] }) =>
  /^cookies?\b/i.test(asset.names[0] ?? "") ? "assets/choices-[hash][extname]" : "assets/[name]-[hash][extname]";
