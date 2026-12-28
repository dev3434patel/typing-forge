import { describe, expect, it } from "vitest";
import { SessionController, type SessionResult } from "@/lib/typing-core";
import { certificateOf } from "./result-certificate";

function run(seconds: number, change: Partial<SessionResult["configuration"]> = {}): SessionResult {
  let now = 0;
  const controller = new SessionController(
    { clientSessionId: "c", ownerScope: "guest", mode: "time", initialTarget: "a fox ran home ".repeat(40).trim(), durationMs: seconds * 1000, scoringPolicy: "prose", language: "en", keyboardLayout: "qwerty", inputMethod: "keyboard", contentRevision: "test", privacy: "public-corpus", settings: {}, ...change } as SessionResult["configuration"],
    { now: () => now, wallNow: () => 1_700_000_000_000 + now },
  );
  for (const letter of "a fox ran home a fox ran home") {
    controller.input({ type: "insert", text: letter });
    now += 200;
  }
  now = seconds * 1000;
  controller.tick();
  return controller.finish("completed");
}

describe("typing certificate", () => {
  it("states the numbers of the result and nothing else", () => {
    const result = run(60);
    const certificate = certificateOf(result, "  Asha Patel ")!;
    expect(certificate).toMatchObject({ holderName: "Asha Patel", language: "English", durationSeconds: 60, id: null });
    expect(certificate.netWpm).toBe(result.metrics.wpm);
    expect(certificate.accuracy).toBe(100);
  });
  it("is not given for short tests, other modes or a repeated passage", () => {
    expect(certificateOf(run(30), "Asha")).toBeNull();
    expect(certificateOf(run(60, { mode: "words" }), "Asha")).toBeNull();
    expect(certificateOf(run(60, { repeatedContent: true }), "Asha")).toBeNull();
  });
});
