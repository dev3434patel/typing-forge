// Builds packages/core from the website's own source files.
import { spawnSync } from "node:child_process";
import { copyFile, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, "packages", "core");
const dist = path.join(target, "dist");
await rm(dist, { recursive: true, force: true });
const tsc = spawnSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "-p", target], { stdio: "inherit" });
if (tsc.status !== 0) process.exit(tsc.status ?? 1);

// TypeScript rewrites "./file.ts" to "./file.js" in code but not in declarations,
// where consumers without allowImportingTsExtensions would get an error.
for (const name of await readdir(dist, { recursive: true })) {
  if (!name.endsWith(".d.ts")) continue;
  const file = path.join(dist, name);
  const text = await readFile(file, "utf8");
  await writeFile(file, text.replace(/((?:from|import\()\s*['"]\.[^'"]*)\.tsx?(['"])/g, "$1.js$2"));
}
await copyFile(path.join(root, "LICENSE"), path.join(target, "LICENSE"));
