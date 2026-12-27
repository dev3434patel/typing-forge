import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { blocksToHtml, blocksToText, parseMarkdown } from "../../../build/blog/markdown.mjs";
import { BLOG_DIRECTORY, blogPreview, blogRoutes, contentHash, formatArticle, loadBlog, loadDrafts, loadPosts, parseArticle } from "../../../build/blog/store.mjs";
import { overlap, reviewArticle } from "../../../build/blog/review.mjs";
import { nextTopic, PACE, paceProblem, run, searchPhrases } from "../../../scripts/blog.mjs";
import { buildBrief, MODEL, writeDraft } from "../../../scripts/blog/writer.mjs";
import { siteContext } from "../../../scripts/blog/site.mjs";
import { shortestKeys } from "../../../scripts/blog/facts";
import { committedText, parseSpec, replay } from "@/domain/indic/engine";
import { getLayout } from "@/domain/indic/layouts";
import { buildOffline } from "../../../scripts/build-offline.mjs";

const folders: string[] = [];
afterEach(async () => {
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true });
});
async function desk() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "sparowtyping-blog-"));
  folders.push(directory);
  await mkdir(path.join(directory, "drafts"));
  await mkdir(path.join(directory, "posts"));
  await writeFile(path.join(directory, "topics.json"), await readFile(path.join(BLOG_DIRECTORY, "topics.json"), "utf8"));
  return directory;
}
const sentence = (index: number) => `Lesson ${"abcdefghij"[index % 10]}${index} shows another small habit that keeps hands calm while passage number ${index} scrolls past slowly.`;
const goodBody = `Kruti dev alt codes look hard, but only a few matter.

## Which ones matter

${Array.from({ length: 20 }, (_, index) => sentence(index)).join(" ").replace(/((?:\S+ ){80})/g, "$1\n\n")}

## How to practise

${Array.from({ length: 20 }, (_, index) => sentence(index + 20)).join(" ").replace(/((?:\S+ ){80})/g, "$1\n\n")} Try the [test](/krutidev-typing-test) with the [chart](/hindi-keyboard-chart).

## Sources and method

See the [Unicode chart](https://www.unicode.org/charts/PDF/U0900.pdf).`;
const header = { title: "Kruti Dev Alt codes: the few you really need", description: "Which Kruti Dev Alt codes turn up in real Hindi text, how often each one is needed, and which letters you can type without them.", lang: "en", keyword: "kruti dev alt codes", topic: "alt-codes" };
const source = (fields: Record<string, string> = header, body = goodBody) => `---\n${Object.entries(fields).map(([name, value]) => `${name}: ${value}`).join("\n")}\n---\n\n${body}\n`;
const quiet = { print: () => undefined, today: "2027-01-10" };

describe("article text", () => {
  it("reads the supported Markdown and escapes everything else", () => {
    const blocks = parseMarkdown("## A <b>\n\nPress `Shift+L`, **then** [learn](/learn).\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | <script> |\n\n```bars Keys\nX | 5.2 | about 5\n```");
    expect(blocks.map(({ type }) => type)).toEqual(["heading", "paragraph", "list", "table", "bars"]);
    const html = blocksToHtml(blocks, (address) => `/base${address}`);
    expect(html).toContain('<a href="/base/learn">learn</a>');
    expect(html).toContain("<kbd>Shift+L</kbd>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(blocksToText(blocks)).toContain("X about 5");
  });
  it("refuses unsafe links and broken tables", () => {
    for (const address of ["javascript:alert(1)", "//evil.example", "http://plain.example", "learn"]) expect(() => parseMarkdown(`[x](${address})`)).toThrow(/not allowed/);
    expect(() => parseMarkdown("| a | b |\n|---|---|\n| 1 |")).toThrow(/needs 2 cells/);
    expect(() => parseMarkdown("# Title")).toThrow(/Only ## and ###/);
  });
});

describe("approval", () => {
  it("keeps drafts out of the site and needs a named reader", async () => {
    const directory = await desk();
    await writeFile(path.join(directory, "drafts", "alt-codes.md"), source());
    expect(loadBlog({ directory })).toEqual([]);
    expect(blogRoutes([])).toEqual({});
    await expect(run(["approve", "alt-codes"], { directory, ...quiet })).rejects.toThrow(/--by/);
    await run(["approve", "alt-codes", "--by", "Asha"], { directory, ...quiet });
    const [post] = loadPosts(directory);
    expect(post.meta).toMatchObject({ approvedBy: "Asha", published: "2027-01-10", approvedHash: contentHash(post) });
    expect(loadDrafts(directory)).toEqual([]);
    expect(Object.keys(blogRoutes([post]))).toEqual(["/blog", "/blog/alt-codes"]);
  });
  it("stops a build when an approved text was changed, until it is approved again", async () => {
    const directory = await desk();
    await writeFile(path.join(directory, "drafts", "alt-codes.md"), source());
    await run(["approve", "alt-codes", "--by", "Asha"], { directory, ...quiet });
    const file = path.join(directory, "posts", "alt-codes.md");
    await writeFile(file, (await readFile(file, "utf8")).replace("look hard", "look very hard"));
    expect(() => loadBlog({ directory })).toThrow(/changed after its approval/);
    await run(["approve", "alt-codes", "--by", "Asha"], { directory, ...quiet, today: "2027-02-01" });
    expect(loadPosts(directory)[0].meta).toMatchObject({ published: "2027-01-10", updated: "2027-02-01" });
    await run(["unpublish", "alt-codes"], { directory, ...quiet });
    expect(loadPosts(directory)).toEqual([]);
    expect(loadDrafts(directory)[0].meta.approvedHash).toBeUndefined();
  });
  it("refuses an unapproved file in posts, and a preview for a public address", async () => {
    const directory = await desk();
    await writeFile(path.join(directory, "posts", "sneaky.md"), source());
    expect(() => loadPosts(directory)).toThrow(/has no approval/);
    expect(blogPreview({})).toBe(false);
    expect(blogPreview({ BLOG_PREVIEW: "true" })).toBe(true);
    expect(() => blogPreview({ BLOG_PREVIEW: "true", SPAROWTYPE_SITE_URL: "https://sparowtyping.com/" })).toThrow(/cannot be used/);
  });
});

describe("draft checks", () => {
  it("passes a sound draft and names what is wrong with a poor one", async () => {
    const site = await siteContext(await desk());
    const good = reviewArticle(parseArticle("alt-codes", source()), site);
    expect(good.findings.filter(({ level }) => level === "stop")).toEqual([]);
    const poor = reviewArticle(parseArticle("poor", source({ ...header, title: "Guaranteed rank 1" }, "Kruti dev alt codes TODO. See [x](/nowhere).\n\n| Letter | Kruti Dev |\n|---|---|\n| त्र | `L` |")), site);
    const messages = poor.findings.map(({ message }) => message).join("\n");
    expect(poor.blocked).toBe(true);
    for (const part of ["Title has", "Only", "/nowhere", "outside source", "Unfinished", "promise", "Wrong key"]) expect(messages).toContain(part);
  });
  it("notices copied wording, a phrase that is taken and keyword stuffing", async () => {
    const site = await siteContext(await desk());
    const first = parseArticle("first", source());
    const messages = reviewArticle(parseArticle("second", source(header, `${goodBody}\n\n${"Kruti dev alt codes. ".repeat(30)}`)), { ...site, articles: [first] }).findings.map(({ message }) => message).join("\n");
    expect(messages).toMatch(/of the wording is the same as \/blog\/first/);
    expect(messages).toContain('already answers "kruti dev alt codes"');
    expect(messages).toContain("keyword stuffing");
    expect(overlap("one two three four five six", "one two three four five six seven")).toBe(1);
  });
  it("finds nothing that blocks the drafts and articles in this repository", async () => {
    const site = await siteContext();
    for (const article of site.articles) expect({ slug: article.slug, stops: reviewArticle(article, site).findings.filter(({ level }) => level === "stop") }).toEqual({ slug: article.slug, stops: [] });
  });
});

const answer = (over: Record<string, unknown> = {}, stop_reason = "end_turn") => ({
  model: MODEL, stop_reason, usage: { input_tokens: 100, output_tokens: 50 },
  content: [{ type: "text", text: JSON.stringify({ slug: "alt-codes-you-need", title: header.title, description: header.description, body: goodBody, ...over }) }],
});
function fakeClient(...answers: ReturnType<typeof answer>[]) {
  const stream = vi.fn((_request: { messages: unknown[] }) => ({ finalMessage: async () => answers.shift() }));
  return { client: { beta: { messages: { stream } } } as never, stream };
}

describe("draft writer", () => {
  it("writes one draft, never a published article", async () => {
    const directory = await desk();
    const { client, stream } = fakeClient(answer());
    await run(["write", "alt-codes"], { directory, ...quiet, client });
    expect(await readdir(path.join(directory, "drafts"))).toEqual(["alt-codes-you-need.md"]);
    expect(await readdir(path.join(directory, "posts"))).toEqual([]);
    expect(loadBlog({ directory })).toEqual([]);
    expect(loadDrafts(directory)[0].meta).toMatchObject({ topic: "alt-codes", created: "2027-01-10", writer: MODEL });
    expect(stream).toHaveBeenCalledTimes(1);
  });
  it("sends the findings back once and keeps the better version", async () => {
    const site = await siteContext(await desk());
    const [topic] = JSON.parse(await readFile(path.join(BLOG_DIRECTORY, "topics.json"), "utf8")).topics.filter(({ id }: { id: string }) => id === "alt-codes");
    const { client, stream } = fakeClient(answer({ title: "Short" }), answer());
    const result = await writeDraft(topic, { measured: {}, site, today: "2027-01-10", client });
    expect(result.review.blocked).toBe(false);
    expect(result.usage).toEqual({ input: 200, output: 100 });
    expect(JSON.stringify(stream.mock.calls[1][0].messages.at(-1))).toContain("Title has 5 characters");
    expect(buildBrief(topic, { measured: { altCodes: 1 }, site })).toContain("https://www.unicode.org/charts/PDF/U0900.pdf");
  });
  it("saves nothing when the model stops early", async () => {
    const directory = await desk();
    for (const reason of ["refusal", "max_tokens", "schema_enforcement_failed"]) await expect(run(["write", "alt-codes"], { directory, ...quiet, client: fakeClient(answer({}, reason)).client })).rejects.toThrow(reason);
    expect(await readdir(path.join(directory, "drafts"))).toEqual([]);
  });
  it("keeps a slow pace and takes topics in order", () => {
    const article = (created: string, draft = true) => ({ draft, meta: { created, writer: "claude-opus-5-6", topic: "a" } });
    expect(paceProblem([], "2027-01-10")).toBeNull();
    expect(paceProblem([article("2027-01-08")], "2027-01-10")).toMatch(/2 days old/);
    expect(paceProblem([article("2027-01-03")], "2027-01-10")).toBeNull();
    expect(paceProblem(Array.from({ length: PACE.openDrafts }, () => article("2026-12-01")), "2027-01-10")).toMatch(/already wait/);
    expect(nextTopic({ topics: [{ id: "a" }, { id: "b" }] }, [article("2027-01-03")])).toEqual({ id: "b" });
  });
  it("finds phrases worth writing for in a Search Console export", () => {
    const rows = searchPhrases('Top queries,Clicks,Impressions,CTR,Position\n"a, b",1,"1,200",1%,12.4\nfirst,9,900,9%,2\nlow,0,5,0%,28\n');
    expect(rows).toEqual([{ phrase: "a, b", impressions: 1200, position: 12.4 }, { phrase: "low", impressions: 5, position: 28 }]);
  });
});

describe("static pages", () => {
  const build = async (blogDirectory: string, options: Record<string, string>) => {
    const output = await mkdtemp(path.join(os.tmpdir(), "sparowtyping-blog-site-"));
    folders.push(output);
    await mkdir(path.join(output, "assets"));
    await writeFile(path.join(output, "index.html"), "<html lang=\"en\"><head></head><body></body></html>");
    for (const name of ["main-1.js", "style-1.css", "blog-post-alt-1.js"]) await writeFile(path.join(output, "assets", name), "");
    await writeFile(path.join(output, "site.webmanifest"), '{"name":"SparowTyping"}');
    await writeFile(path.join(output, "robots.txt"), "User-agent: *\nAllow: /\n");
    await buildOffline(output, { blogDirectory, ...options });
    return { output, read: (name: string) => readFile(path.join(output, name), "utf8") };
  };
  it("publishes an approved article with its text, dates, feed and sitemap entry", async () => {
    const directory = await desk();
    await writeFile(path.join(directory, "drafts", "alt-codes.md"), source());
    await run(["approve", "alt-codes", "--by", "Asha"], { directory, ...quiet });
    await writeFile(path.join(directory, "drafts", "waiting.md"), source());
    const { read, output } = await build(directory, { SPAROWTYPE_SITE_URL: "https://typing.example/" });
    const page = await read("blog/alt-codes/index.html");
    expect(page).toContain('"@type":"BlogPosting"');
    expect(page).toContain('"datePublished":"2027-01-10"');
    expect(page).toContain("<h2 id=\"which-ones-matter\">");
    expect(page).toContain('rel="canonical" href="https://typing.example/blog/alt-codes"');
    expect(page).not.toContain("noindex");
    const sitemap = await read("sitemap.xml");
    expect(sitemap).toContain("<loc>https://typing.example/blog/alt-codes</loc><lastmod>2027-01-10</lastmod>");
    expect(sitemap).not.toContain("waiting");
    expect(await read("blog-feed.xml")).toContain("https://typing.example/blog/alt-codes");
    expect(await readdir(path.join(output, "blog"))).not.toContain("waiting");
    expect(await read("sw.js").catch(() => "")).not.toContain("blog-post-");
  });
  it("adds nothing to the site while no article is approved", async () => {
    const directory = await desk();
    await writeFile(path.join(directory, "drafts", "waiting.md"), source());
    const { read, output } = await build(directory, { SPAROWTYPE_SITE_URL: "https://typing.example/" });
    expect(await readdir(output)).not.toContain("blog");
    expect(await readdir(output)).not.toContain("blog-feed.xml");
    expect(await read("sitemap.xml")).not.toContain("/blog");
    expect(await read("index.html")).not.toContain("/blog");
  });
});

describe("shortest keys", () => {
  it("uses the InScript keys that type a whole join", () => {
    expect(shortestKeys("inscript-hindi", "प्र").keys).toEqual(["KeyH", "Shift+Digit3"]);
    expect(shortestKeys("inscript-hindi", "र्म").keys).toEqual(["Shift+Digit4", "KeyC"]);
    expect(shortestKeys("inscript-hindi", "क्षत्रिय ज्ञान श्रम").keys.slice(0, 2)).toEqual(["Shift+Digit7", "Shift+Digit6"]);
  });
  it("still types the same text", () => {
    const text = "प्रकार कर्म पत्र राष्ट्र क्षमता ज्ञान श्रम स्थान";
    const typed = replay(getLayout("inscript-hindi"), shortestKeys("inscript-hindi", text).keys.map(parseSpec));
    expect(committedText(typed).normalize("NFC")).toBe(text.normalize("NFC"));
  });
});
