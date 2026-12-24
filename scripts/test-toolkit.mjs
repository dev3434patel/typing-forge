// Packs @sparowtype/core, installs the archive in empty projects outside this
// repository and checks it there: Node, strict TypeScript and React in a browser.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const work = await mkdtemp(path.join(tmpdir(), "sparowtype-toolkit-"));
const run = (command, args, cwd) => {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};
const npmInstall = (cwd) => run("npm", ["install", "--no-audit", "--no-fund", "--prefer-offline"], cwd);
let browser, server;
try {
  run(process.execPath, [path.join(root, "scripts/build-toolkit.mjs")], root);
  const [packed] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", work], path.join(root, "packages/core")));
  const names = packed.files.map((file) => file.path);
  for (const name of ["LICENSE", "README.md", "CHANGELOG.md", "dist/toolkit/core.js", "dist/toolkit/react.d.ts"]) assert(names.includes(name), `${name} is missing from the package`);
  assert(names.every((name) => !/test|\.map$/.test(name)), "Tests must stay out of the package");
  const archive = `file:${path.join(work, packed.filename)}`;
  console.log(`Packed ${packed.name}@${packed.version}: ${packed.files.length} files, ${Math.round(packed.size / 1024)} KB`);

  // 1. Node and strict TypeScript, without React or DOM types.
  const node = path.join(work, "node");
  await mkdir(node);
  await writeFile(path.join(node, "package.json"), JSON.stringify({ private: true, type: "module", dependencies: { "@sparowtype/core": archive } }));
  npmInstall(node);
  await cp(path.join(root, "examples/node-replay/replay.mjs"), path.join(node, "replay.mjs"));
  assert.match(run(process.execPath, ["replay.mjs"], node), /same speed: true/);
  await writeFile(path.join(node, "use.ts"), `import { createTypingSession, sessionStatistics, type SessionResult } from "@sparowtype/core";
const result: SessionResult = createTypingSession({ text: "x" }).finish();
const speed: number | null = sessionStatistics(result).wpm;
export { speed };
`);
  for (const [module, resolution] of [["nodenext", "nodenext"], ["esnext", "bundler"]])
    run(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "--noEmit", "--strict", "--target", "es2022", "--lib", "es2022", "--module", module, "--moduleResolution", resolution, "use.ts"], node);
  console.log("Node replay and strict TypeScript (nodenext, bundler): passed");

  // 2. The React example, exactly as it is in the repository.
  const react = path.join(work, "examples/react-typing-test");
  await cp(path.join(root, "examples/react-typing-test"), react, { recursive: true, filter: (source) => !/node_modules|dist$/.test(source) });
  await cp(path.join(root, "examples/practice-packs"), path.join(work, "examples/practice-packs"), { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(react, "package.json"), "utf8"));
  manifest.dependencies["@sparowtype/core"] = archive;
  await writeFile(path.join(react, "package.json"), JSON.stringify(manifest));
  npmInstall(react);
  run("npm", ["run", "build"], react);
  server = await preview({ root: react, configFile: false, logLevel: "silent", preview: { host: "127.0.0.1", port: 0 } });
  // Set CHROMIUM_PATH to use a browser that Playwright did not install.
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(server.resolvedUrls.local[0]);
  const field = page.getByRole("textbox", { name: "Type the passage here" });
  const results = page.getByRole("status");

  const passage = async (key) => {
    await page.getByRole("combobox", { name: "Passage" }).selectOption(key);
    await assertValue(field, "");
    return page.locator(".passage > span").first().textContent();
  };
  const assertValue = async (locator, expected) => {
    for (let attempt = 0; attempt < 50 && (await locator.inputValue()) !== expected; attempt++) await page.waitForTimeout(20);
    assert.equal(await locator.inputValue(), expected);
  };
  // English keys, with one corrected mistake.
  const english = await passage("en/home-row");
  await field.pressSequentially(english.slice(0, 2) + "x");
  await page.locator('.passage [data-status="incorrect"]').waitFor();
  await field.press("Backspace");
  await field.pressSequentially(english.slice(2));
  await results.getByText("Speed").waitFor();
  assert.match(await results.innerText(), /Mistakes corrected\s+1\s+Wrong or missing\s+0/);
  assert(await field.isDisabled());
  await page.getByRole("button", { name: "Start again" }).click();
  await assertValue(field, "");
  assert.equal((await results.innerText()).trim(), "");

  // Hindi and Gujarati, one code point at a time as a direct layout sends them.
  for (const key of ["hi/conjuncts", "gu/conjuncts", "hi/sentences"]) {
    const text = await passage(key);
    await field.focus();
    for (const point of text) await page.keyboard.insertText(point);
    await results.getByText("Accuracy").waitFor();
    assert.match(await results.innerText(), /Accuracy\s+100%/, key);
  }
  // Finishing early scores a letter that still waits for its vowel sign.
  const unfinished = await passage("hi/conjuncts");
  await field.focus();
  await page.keyboard.insertText(unfinished[0]);
  assert.equal(await page.locator('.passage [data-status="incorrect"]').count(), 0);
  await page.getByRole("button", { name: "Finish" }).click();
  await results.getByText("Accuracy").waitFor();
  assert.match(await results.innerText(), /Accuracy\s+0%\s+Mistakes corrected\s+0\s+Wrong or missing\s+[1-9]/);
  await assertValue(field, unfinished[0]);

  // A real composition through Chromium's input method interface.
  const simple = await passage("hi/simple");
  await field.focus();
  const devtools = await page.context().newCDPSession(page);
  const words = simple.split(" ");
  for (const [index, word] of words.entries()) {
    for (let length = 1; length <= word.length; length++) await devtools.send("Input.imeSetComposition", { text: word.slice(0, length), selectionStart: length, selectionEnd: length });
    await devtools.send("Input.insertText", { text: word });
    if (index < words.length - 1) await page.keyboard.insertText(" ");
  }
  await results.getByText("Accuracy").waitFor();
  assert.match(await results.innerText(), /Accuracy\s+100%/, "composition");

  // Paste is refused, and the page has no automated accessibility violations.
  await passage("en/short-words");
  await field.evaluate((element) => element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true })) || element.setAttribute("data-blocked", ""));
  assert.equal(await field.getAttribute("data-blocked"), "");
  await page.evaluate(await readFile(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8"));
  const violations = await page.evaluate(async () => (await globalThis.axe.run()).violations.map(({ id, nodes }) => `${id}: ${nodes.map((item) => item.target).join(", ")}`));
  assert.deepEqual(violations, []);
  assert.deepEqual(errors, []);
  if (process.env.TOOLKIT_SCREENSHOT) await page.screenshot({ path: process.env.TOOLKIT_SCREENSHOT });
  console.log("React example in Chromium: typing, correction, restart, Hindi, Gujarati, composition, paste and accessibility passed");
} finally {
  await browser?.close();
  server?.httpServer.closeAllConnections?.();
  await server?.close();
  await rm(work, { recursive: true, force: true });
}
