import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { adsenseClient, adsTxt, STRICT_META_CSP } from "./ads-config.mjs";

/**
 * AdSense build wiring:
 * - with a publisher ID: emit /ads.txt (unless public/ads.txt is hand-made) and
 *   add the google-adsense-account meta tag that AdSense site verification reads;
 * - without one: add the original strict CSP as a <meta> policy, so the
 *   AdSense-capable header policy grants nothing extra.
 */
export function adsPlugin(environment: Record<string, string | undefined>, root = process.cwd()): Plugin {
  const client = adsenseClient(environment);
  return {
    name: "sparowtype-adsense",
    apply: "build",
    transformIndexHtml() {
      return client
        ? [{ tag: "meta", attrs: { name: "google-adsense-account", content: client }, injectTo: "head-prepend" }]
        : [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: STRICT_META_CSP }, injectTo: "head-prepend" }];
    },
    generateBundle() {
      if (!client || existsSync(path.join(root, "public", "ads.txt"))) return;
      this.emitFile({ type: "asset", fileName: "ads.txt", source: adsTxt(client) });
    },
  };
}
