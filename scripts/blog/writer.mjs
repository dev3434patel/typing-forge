/**
 * Asks Claude for one draft. The model gets the topic, our measured figures and the sources with what
 * they say, and may use nothing else as a fact. Its answer is checked like any other draft, and it gets
 * one chance to repair what the checks refuse. The result is only ever a file in content/blog/drafts.
 */
import { parseArticle } from "../../build/blog/store.mjs";
import { LIMITS, reviewArticle } from "../../build/blog/review.mjs";

export const MODEL = "claude-opus-5-6";

const SYSTEM = `You write for the blog of SparowTyping, a free typing practice site used mostly by people in India who prepare for typing tests. A person reads and corrects every draft before it is published.

What makes a draft useful here: it answers one real question early, uses our own measurements, says what they do not show, and ends with something the reader can practise today. Write short, plain sentences for a reader who may not have English as a first language. Hindi articles are written in everyday Hindi in Devanagari, not translated word for word.

Facts:
- Use only the figures under "measured" and the statements under "sources". Do not add figures, exam rules, dates, studies or quotes from memory.
- Say that a figure is measured by us when it is, and on what text. Link each source next to the statement it supports.
- Exam rules differ between notices, so tell the reader that their own notice decides.
- Make no promise about exam results, ranks or speed gains.

Format of "body": Markdown with ## and ### headings, paragraphs, "- " and "1. " lists, tables, **bold**, \`Key\` for a key, and [text](address). No title line, images, HTML, emoji or em-dashes. A bar chart is a fence that opens with \`\`\`bars and a caption, holds lines of "label | number | text shown", and closes with \`\`\`.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["slug", "title", "description", "body"],
  properties: {
    slug: { type: "string", description: "Address in lower-case Latin letters, digits and hyphens, 3 to 7 words" },
    title: { type: "string", description: `${LIMITS.titleMin} to ${LIMITS.titleMax} characters, holds the search phrase naturally` },
    description: { type: "string", description: `${LIMITS.descriptionMin} to ${LIMITS.descriptionMax} characters, says what the reader learns` },
    body: { type: "string" },
  },
};

/** Everything the writer is told about one topic. Also what `blog -- brief` prints. */
export function buildBrief(topic, { measured, site }) {
  return [
    `Language: ${topic.lang === "hi" ? "Hindi" : "English"}`,
    `Search phrase this article answers: ${topic.keyword}`,
    `Purpose: ${topic.angle}`,
    `Length: 700 to 1,100 words, at least ${LIMITS.headings} main headings, the last one "${topic.lang === "hi" ? "स्रोत और तरीका" : "Sources and method"}".`,
    `Pages of ours to link where they help (at least ${LIMITS.internalLinks}): ${topic.links.join(", ")}`,
    `sources:\n${topic.sources.map(({ url, says }) => `- ${url}\n  ${says}`).join("\n")}`,
    `measured (Hindi figures come from our 300 original practice passages; key names are keyboard event codes, so write KeyD as D and Slash as /):\n${JSON.stringify(measured)}`,
    `Already covered, do not repeat: ${[...site.articles.map(({ meta }) => meta.title), ...site.taken.map(({ title }) => title)].join("; ") || "nothing yet"}`,
  ].join("\n\n");
}

/**
 * Anthropic's official package is not part of this project, so that nothing here can call a paid
 * service by accident. Whoever switches the writer on installs it first.
 */
async function connect() {
  const { default: Anthropic } = await import(/* @vite-ignore */ "@anthropic-ai/sdk").catch(() => {
    throw new Error("The package @anthropic-ai/sdk is not installed. The project owner has to agree to it first: npm install --save-dev @anthropic-ai/sdk");
  });
  return new Anthropic();
}

async function ask(client, messages) {
  const message = await client.beta.messages
    .stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "high", format: { type: "json_schema", schema: SCHEMA } },
      messages,
    })
    .finalMessage();
  if (message.stop_reason !== "end_turn") throw new Error(`The model stopped early (${message.stop_reason}), so no draft was saved. Try again later or choose another topic.`);
  const answer = message.content.filter((block) => block.type === "text").map((block) => block.text).join("");
  return { message, answer: JSON.parse(answer) };
}

/** @returns {Promise<{article: object, review: object, usage: {input: number, output: number}}>} */
export async function writeDraft(topic, { measured, site, today, client }) {
  const connection = client ?? (await connect());
  const usage = { input: 0, output: 0 };
  const attempt = async (messages) => {
    const { message, answer } = await ask(connection, messages);
    usage.input += message.usage.input_tokens;
    usage.output += message.usage.output_tokens;
    const meta = { title: answer.title, description: answer.description, lang: topic.lang, keyword: topic.keyword, topic: topic.id, created: today, writer: message.model };
    try {
      const article = parseArticle(answer.slug, `---\n${Object.entries(meta).map(([name, value]) => `${name}: ${String(value).replace(/\s+/g, " ").trim()}`).join("\n")}\n---\n\n${answer.body}\n`);
      return { message, article, review: reviewArticle(article, site) };
    } catch (error) {
      return { message, problem: error.message };
    }
  };
  const messages = [{ role: "user", content: buildBrief(topic, { measured, site }) }];
  let result = await attempt(messages);
  const refused = result.problem ? [result.problem] : result.review.findings.map(({ message }) => message);
  if (refused.length) {
    const first = result;
    messages.push({ role: "assistant", content: result.message.content }, { role: "user", content: `Our checks found these points. Return the whole corrected article.\n${refused.map((line) => `- ${line}`).join("\n")}` });
    result = await attempt(messages);
    // A repair that broke the format must not cost the usable first version.
    if (result.problem && first.article) result = first;
  }
  if (!result.article) throw new Error(`The draft could not be read twice in a row: ${result.problem}`);
  return { article: result.article, review: result.review, usage };
}

/** One plain sentence for each way the service can say no. Never holds the key. */
export function explainError(error) {
  const status = error?.status;
  if (status === 401) return "The Anthropic key was refused. Check ANTHROPIC_API_KEY in the environment.";
  if (status === 403) return `The Anthropic account may not use ${MODEL}.`;
  if (status === 429) return "The Anthropic account is over its limit. Try again later.";
  if (status) return `Anthropic answered with an error (${status}): ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}
