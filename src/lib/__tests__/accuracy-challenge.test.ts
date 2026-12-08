import { describe, expect, it } from "vitest";
import {
  ACCURACY_CHALLENGE_GOAL,
  AccuracyChallengeAnalyzer,
  advanceAccuracyChallenge,
  advanceAccuracyChallengeFromIntent,
  buildAccuracyChallengeLearnLink,
  buildAccuracyChallengeSummary,
  createAccuracyChallenge,
  type AccuracyChallengeProgress,
  type AccuracyChallengeState,
} from "../accuracy-challenge";
import { SessionController, type SessionSnapshot } from "../typing-core";

function batch(
  state: AccuracyChallengeState,
  sequence: number,
  correct: boolean[],
) {
  return advanceAccuracyChallenge(
    state,
    state.sessionId,
    sequence,
    correct.map((value) => ({ correct: value, eventSequence: sequence })),
  );
}

function fixture(target = "a".repeat(100)) {
  const controller = new SessionController(
    {
      clientSessionId: "canonical-challenge",
      mode: "time",
      durationMs: 30_000,
      initialTarget: target,
    },
    { now: () => 0, wallNow: () => 1_700_000_000_000 },
  );
  let state = createAccuracyChallenge(controller.configuration.clientSessionId);
  return {
    controller,
    get state() {
      return state;
    },
    consume(snapshot: SessionSnapshot) {
      state = advanceAccuracyChallenge(
        state,
        controller.configuration.clientSessionId,
        snapshot.events.at(-1)?.sequence,
        controller.lastInputAttempts,
      );
      return state;
    },
  };
}

describe("optional local accuracy challenge", () => {
  it("starts empty and reaches its fixed goal on the 25th correct attempt", () => {
    let state = createAccuracyChallenge("one");
    expect(state).toMatchObject({
      current: 0,
      best: 0,
      completed: false,
      lastSequence: -1,
    });
    for (let sequence = 0; sequence < ACCURACY_CHALLENGE_GOAL - 1; sequence++) {
      state = batch(state, sequence, [true]);
      expect(state.completed).toBe(false);
    }
    expect(state.current).toBe(24);
    expect(batch(state, 24, [true])).toMatchObject({
      current: 25,
      best: 25,
      completed: true,
    });
  });

  it("restarts at a mistake within a batch while preserving the best earlier chain", () => {
    const state = batch(createAccuracyChallenge("one"), 0, [
      ...Array<boolean>(12).fill(true),
      false,
      true,
      true,
      true,
    ]);
    expect(state).toMatchObject({ current: 3, best: 12, completed: false });
  });

  it("keeps completion recorded after later errors and bounds all displayed counts", () => {
    let state = batch(
      createAccuracyChallenge("one"),
      0,
      Array<boolean>(40).fill(true),
    );
    expect(state).toMatchObject({ current: 25, best: 25, completed: true });
    state = batch(state, 1, [false, true]);
    expect(state).toMatchObject({ current: 1, best: 25, completed: true });
  });

  it("retains a goal reached before a later error in the same input batch", () => {
    const state = batch(createAccuracyChallenge("one"), 0, [
      ...Array<boolean>(25).fill(true),
      false,
      true,
    ]);
    expect(state).toMatchObject({ current: 1, best: 25, completed: true });
  });

  it("does not award deletion progress or refund the mistake that was deleted", () => {
    const test = fixture();
    test.consume(test.controller.input({ type: "insert", text: "aaaa" }, 0));
    expect(test.state.current).toBe(4);
    test.consume(test.controller.input({ type: "delete" }, 10));
    expect(test.state.current).toBe(4);
    test.consume(test.controller.input({ type: "insert", text: "x" }, 20));
    expect(test.state.current).toBe(0);
    test.consume(test.controller.input({ type: "delete" }, 30));
    expect(test.state).toMatchObject({ current: 0, best: 4, completed: false });
    test.consume(test.controller.input({ type: "insert", text: "a" }, 40));
    expect(test.state.current).toBe(1);
    expect(test.controller.snapshot(40).metrics).toMatchObject({
      insertionAttempts: 6,
      correctAttempts: 5,
      incorrectAttempts: 1,
    });
  });

  it("does not farm progress from repeated snapshots, clock refreshes or older sequences", () => {
    const test = fixture();
    const first = test.controller.input({ type: "insert", text: "aaa" }, 0);
    const state = test.consume(first);
    for (let time = 100; time <= 10_000; time += 100) {
      expect(test.consume(test.controller.tick(time))).toBe(state);
    }
    test.consume(test.controller.input({ type: "insert", text: "aa" }, 10_100));
    const latest = test.state;
    expect(test.consume(first)).toBe(latest);
    expect(latest).toMatchObject({ current: 5, best: 5, completed: false });
  });

  it("resets all progress for a new controller session even before its first edit", () => {
    const complete = batch(
      createAccuracyChallenge("old"),
      4,
      Array<boolean>(25).fill(true),
    );
    const ready = advanceAccuracyChallenge(complete, "new", undefined, []);
    expect(ready).toEqual(createAccuracyChallenge("new"));
    expect(
      advanceAccuracyChallenge(complete, "new", 0, [
        { correct: true, eventSequence: 0 },
      ]),
    ).toMatchObject({
      sessionId: "new",
      current: 1,
      best: 1,
      completed: false,
      lastSequence: 0,
    });
  });

  it("counts composed accents, emoji sequences and CJK as canonical grapheme attempts", () => {
    const text = `${"a".repeat(22)}e\u0301👩🏽‍💻中`;
    const test = fixture(`${text} remaining`);
    test.consume(
      test.controller.input({ type: "insert", text: "a".repeat(22) }, 0),
    );
    const snapshot = test.controller.input(
      { type: "composition", text: "e\u0301👩🏽‍💻中", compositionId: "ime-1" },
      100,
    );
    expect(
      test.controller.lastInputAttempts.map((attempt) => attempt.typed),
    ).toEqual(["é", "👩🏽‍💻", "中"]);
    expect(test.consume(snapshot)).toMatchObject({
      current: 25,
      best: 25,
      completed: true,
    });
    expect(snapshot.metrics.insertionAttempts).toBe(25);
    expect(text.length).toBeGreaterThan(25);
  });

  it("ignores a duplicate composition's new empty attempt batch", () => {
    const test = fixture("中文 remaining");
    test.consume(
      test.controller.input(
        { type: "composition", text: "中文", compositionId: "same-ime" },
        0,
      ),
    );
    const duplicate = test.controller.input(
      { type: "composition", text: "中文", compositionId: "same-ime" },
      100,
    );
    expect(test.controller.lastInputAttempts).toEqual([]);
    expect(test.consume(duplicate)).toMatchObject({
      current: 2,
      best: 2,
      completed: false,
    });
  });

  it("consumes every attempt in order when a composition contains an error", () => {
    const test = fixture("中文文字 remaining");
    const snapshot = test.controller.input(
      { type: "composition", text: "中文x字", compositionId: "mixed-ime" },
      0,
    );
    expect(
      test.controller.lastInputAttempts.map((attempt) => attempt.correct),
    ).toEqual([true, true, false, true]);
    expect(test.consume(snapshot)).toMatchObject({
      current: 1,
      best: 2,
      completed: false,
    });
  });

  it("counts a correctly inserted space, but a non-inserting submission adds nothing", () => {
    const test = fixture("cat dog remaining");
    test.consume(test.controller.input({ type: "insert", text: "cat " }, 0));
    expect(test.state.current).toBe(4);
    test.consume(test.controller.input({ type: "submit" }, 100));
    expect(test.state.current).toBe(4);
  });

  it("rejects stale attempt attribution without treating it as a new insertion", () => {
    const state = batch(createAccuracyChallenge("one"), 0, [true, true]);
    const newer = advanceAccuracyChallenge(state, "one", 1, [
      { correct: true, eventSequence: 0 },
    ]);
    expect(newer).toMatchObject({ lastSequence: 1, current: 2, best: 2 });
    expect(
      advanceAccuracyChallenge(newer, "one", 1, [
        { correct: true, eventSequence: 1 },
      ]),
    ).toBe(newer);
  });

  it.each([
    undefined,
    null,
    -1,
    0.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ])("ignores an invalid or absent event sequence (%s)", (sequence) => {
    const state = createAccuracyChallenge("one");
    expect(advanceAccuracyChallenge(state, "one", sequence, [])).toBe(state);
  });

  it("does not mutate a previous state or canonical attempt batch", () => {
    const state = Object.freeze(createAccuracyChallenge("one"));
    const attempts = Object.freeze([
      Object.freeze({ correct: true, eventSequence: 0 }),
    ]);
    expect(advanceAccuracyChallenge(state, "one", 0, attempts).current).toBe(1);
    expect(state.current).toBe(0);
    expect(attempts).toEqual([{ correct: true, eventSequence: 0 }]);
  });
});

describe("§8.10 untimed accuracy challenge session analysis", () => {
  it("records { index, typed, expected, prevExpected } for every mistake and computes sorted per-key and per-bigram tables", () => {
    // Target: "the then"
    // Typing: 't' (ok), 'x' (err on 'h' after 't'), 'e' (ok), ' ' (ok),
    //         't' (ok), 'z' (err on 'h' after 't'), 'q' (err on 'e' after 'h'), 'n' (ok)
    const analyzer = new AccuracyChallengeAnalyzer({
      targetText: "the then",
      language: "en",
      layout: "qwerty",
    });

    const progress: AccuracyChallengeProgress = createAccuracyChallenge("s1");
    expect(
      advanceAccuracyChallengeFromIntent(
        progress,
        "s1",
        0,
        { kind: "char", char: "t", code: "KeyT", t: 10, source: "key" },
        "t",
      ).current,
    ).toBe(1);

    const typedSeq = ["t", "x", "e", " ", "t", "z", "q", "n"];
    const expectedSeq = [..."the then"];
    typedSeq.forEach((typed, index) => {
      analyzer.record({ index, typed, expected: expectedSeq[index] });
    });

    expect(analyzer.getErrors()).toEqual([
      { index: 1, typed: "x", expected: "h", prevExpected: "t" },
      { index: 5, typed: "z", expected: "h", prevExpected: "t" },
      { index: 6, typed: "q", expected: "e", prevExpected: "h" },
    ]);

    const summary = analyzer.summary();
    expect(summary.untimed).toBe(true);
    expect(summary.totalAttempts).toBe(8);
    expect(summary.correctAttempts).toBe(5);
    expect(summary.totalErrors).toBe(3);

    // Per-key table: 'h' has 2/2 errors (rate 1.0), 'e' has 1/2 errors (rate 0.5),
    // followed by 0-error keys ('t' 2 attempts, ' ' 1, 'n' 1)
    expect(summary.perKey.slice(0, 2)).toEqual([
      { key: "h", attempts: 2, errors: 2, errorRate: 1 },
      { key: "e", attempts: 2, errors: 1, errorRate: 0.5 },
    ]);
    expect(summary.perKey.slice(2).every((entry) => entry.errors === 0)).toBe(
      true,
    );

    // Per-bigram table: 'th' has 2/2 errors, 'he' has 1/2 errors
    expect(summary.perBigram.slice(0, 2)).toEqual([
      { bigram: "th", attempts: 2, errors: 2, errorRate: 1 },
      { bigram: "he", attempts: 2, errors: 1, errorRate: 0.5 },
    ]);

    // Targeted Learn deep-link starts with /learn?focusKeys=...
    expect(summary.focusKeys).toEqual(["h", "e"]);
    expect(summary.learnHref).toBe(
      "/learn?focusKeys=h,e&keys=he&language=en&layout=qwerty",
    );
    expect(summary.heatmap.h).toEqual({
      attempts: 2,
      errors: 2,
      errorRate: 1,
    });
  });

  it("supports sortBy errorRate and omits learnHref when zero errors occur", () => {
    const clean = buildAccuracyChallengeSummary([
      { index: 0, typed: "c", expected: "c" },
      { index: 1, typed: "a", expected: "a", prevExpected: "c" },
      { index: 2, typed: "t", expected: "t", prevExpected: "a" },
    ]);
    expect(clean.totalErrors).toBe(0);
    expect(clean.errors).toEqual([]);
    expect(clean.focusKeys).toEqual([]);
    expect(clean.learnHref).toBeNull();
    expect(buildAccuracyChallengeLearnLink([])).toBeNull();

    // Key 'z' has 1 error in 1 attempt (100% rate); key 'e' has 2 errors in 10 attempts (20% rate)
    const obs = [
      { index: 0, typed: "x", expected: "z", prevExpected: null },
      ...Array.from({ length: 10 }, (_, idx) => ({
        index: idx + 1,
        typed: idx < 2 ? "r" : "e",
        expected: "e",
        prevExpected: idx === 0 ? "z" : "e",
      })),
    ];
    const byCount = buildAccuracyChallengeSummary(obs, { sortBy: "errors" });
    expect(byCount.perKey.slice(0, 2).map((item) => item.key)).toEqual([
      "e",
      "z",
    ]);

    const byRate = buildAccuracyChallengeSummary(obs, { sortBy: "errorRate" });
    expect(byRate.perKey.slice(0, 2).map((item) => item.key)).toEqual([
      "z",
      "e",
    ]);
  });

  it("integrates with SessionController attempts and InputIntents without double-counting sequences", () => {
    const controller = new SessionController(
      {
        clientSessionId: "untimed-analysis",
        mode: "custom",
        initialTarget: "cat dog",
      },
      { now: () => 0, wallNow: () => 1_700_000_000_000 },
    );
    const analyzer = new AccuracyChallengeAnalyzer({
      targetText: "cat dog",
    });

    const s1 = controller.input({ type: "insert", text: "cxt" }, 0);
    const added1 = analyzer.recordSessionAttempts(
      s1.events.at(-1)?.sequence,
      controller.lastInputAttempts,
    );
    expect(added1).toEqual([
      { index: 1, typed: "x", expected: "a", prevExpected: "c" },
    ]);
    // Re-feeding the same sequence is a no-op
    expect(
      analyzer.recordSessionAttempts(
        s1.events.at(-1)?.sequence,
        controller.lastInputAttempts,
      ),
    ).toEqual([]);

    // Non-char intents are ignored; char intents record mistakes
    expect(
      analyzer.recordIntent({ kind: "backspace", t: 20 }, 2, "t", "a"),
    ).toBeNull();
    const intentErr = analyzer.recordIntent(
      { kind: "char", char: "z", code: "KeyZ", t: 30, source: "key" },
      3,
      " ",
      "t",
    );
    expect(intentErr).toEqual({
      index: 3,
      typed: "z",
      expected: " ",
      prevExpected: "t",
    });

    analyzer.reset("ok");
    expect(analyzer.getErrors()).toEqual([]);
    expect(analyzer.getObservations()).toEqual([]);
  });
});
