// The move from www.darvikstore.in to sparowtyping.com (see docs/FRONTEND_DEPLOYMENT.md).
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_ORIGIN = "https://sparowtyping.com";
const source = path.join(path.dirname(fileURLToPath(import.meta.url)), "site-move");

async function copyPage(output, name) {
  const css = await readFile(path.join(source, "page.css"), "utf8");
  const html = await readFile(path.join(source, `${name}.html`), "utf8");
  await writeFile(path.join(output, `${name}.html`), html.replace("/*__PAGE_CSS__*/", css.trim()));
  await writeFile(path.join(output, `${name}.js`), await readFile(path.join(source, `${name}.js`)));
}

/**
 * Adds the page that receives saved history to builds for sparowtyping.com. With
 * oldAddress, also adds the page that sends it, and the worker that leads there.
 */
export async function addSiteMove(output, { siteUrl, oldAddress = false }) {
  if (!siteUrl || new URL(siteUrl).origin !== SITE_ORIGIN) return false;
  await copyPage(output, "welcome-back");
  if (oldAddress) {
    await copyPage(output, "moved");
    await writeFile(path.join(output, "sw.js"), await readFile(path.join(source, "old-sw.js")));
  }
  return true;
}
