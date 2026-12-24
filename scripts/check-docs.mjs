// Checks links between files in the maintained documentation, including headings,
// and that every "npm run" command it mentions exists. Dated reports and archives are
// historical and are skipped.
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const list = async (folder, recursive = false) =>
  (await readdir(path.join(root, folder), { recursive })).filter((name) => name.endsWith(".md") && !name.includes("node_modules")).map((name) => path.join(folder, name));
const files = [
  ...(await list(".")), ...(await list("docs")), ...(await list("packages", true)), ...(await list("examples", true)),
  "LICENSES/ATTRIBUTION.md",
].filter((name) => !/\d{4}-\d{2}-\d{2}/.test(name));
const { scripts } = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
// GitHub's heading anchors: lowercase, punctuation removed, spaces to hyphens.
const anchors = (text) => new Set([...text.replace(/^```[\s\S]*?^```/gm, "").matchAll(/^#{1,6}\s+(.+)$/gm)].map(([, heading]) =>
  heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "").replace(/\s/g, "-")));

const problems = [];
for (const file of files) {
  const text = await readFile(path.join(root, file), "utf8");
  const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
  for (const target of targets) {
    if (/^[a-z][a-z+.-]*:/i.test(target)) continue;
    const [name, anchor] = decodeURI(target).split("#");
    const destination = name ? path.resolve(root, path.dirname(file), name) : path.join(root, file);
    try {
      await access(destination);
      if (anchor && !anchors(await readFile(destination, "utf8")).has(anchor)) problems.push(`${file}: no heading for ${target}`);
    } catch {
      problems.push(`${file}: ${target} does not exist`);
    }
  }
  if (file.startsWith("examples")) continue; // Examples have their own scripts.
  for (const [, name] of text.matchAll(/npm run ([a-z][\w:-]*)/g))
    if (!scripts[name]) problems.push(`${file}: "npm run ${name}" is not in package.json`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${files.length} documentation files checked`);
