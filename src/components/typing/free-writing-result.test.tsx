import { renderToReadableStream } from "react-dom/server.browser";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { SessionController, type SessionConfig } from "@/lib/typing-core";
import { formatWpmDisplay } from "@/domain/metrics/canonical";
import { ResultEvidence } from "./ResultEvidence";
import { SessionResults } from "./SessionResults";

function run(change: Partial<SessionConfig>) {
  let now = 0;
  const controller = new SessionController(
    { clientSessionId: "c", ownerScope: "guest", mode: "zen", initialTarget: "", scoringPolicy: "free", language: "en", keyboardLayout: "qwerty", inputMethod: "keyboard", contentRevision: "test", privacy: "public-corpus", settings: {}, ...change } as SessionConfig,
    { now: () => now, wallNow: () => 1_700_000_000_000 + now },
  );
  for (const letter of "I write what I like today") { controller.input({ type: "insert", text: letter }); now += 200; }
  return controller.finish("completed");
}
const html = async (node: React.ReactNode) => {
  const stream = await renderToReadableStream(<MemoryRouter>{node}</MemoryRouter>);
  await stream.allReady;
  return (await new Response(stream).text()).replace(/<!-- -->/g, "");
};

describe("the result of free writing", () => {
  it("tells the speed and offers nothing that needs a text to compare with", async () => {
    const result = run({});
    expect([result.metrics.wpm, result.metrics.inputAccuracy]).toEqual([null, null]);
    const page = await html(<SessionResults result={result} onRestart={() => {}} onRepeat={() => {}} />);
    expect(page).toContain(`>${formatWpmDisplay(result.metrics.rawWpm, result.elapsedMs)}<`);
    for (const text of ["Share image", "Repeat passage", "Every key was right", "extra", "With mistakes"]) expect(page).not.toContain(text);
    const numbers = await html(<ResultEvidence result={result} />);
    expect(numbers).not.toContain("has no speed");
    expect(numbers).toContain("letters in the final text");
  });
  it("leaves every other result as it was", async () => {
    const page = await html(<SessionResults result={run({ mode: "custom", scoringPolicy: "prose", initialTarget: "I write what I like today" })} onRestart={() => {}} onRepeat={() => {}} />);
    for (const text of ["Share image", "Repeat passage", "With mistakes"]) expect(page).toContain(text);
  });
});
