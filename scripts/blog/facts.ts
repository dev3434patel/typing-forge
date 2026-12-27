/**
 * Numbers for blog drafts, measured with the same engine and passages the site uses.
 * Every figure a draft quotes from here can be measured again with `npm run blog -- facts`.
 */
import { planKeystrokes, type KeyPlan } from "../../src/domain/indic/inverse";
import { getLayout } from "../../src/domain/indic/layouts";
import { altCodeCharacter, LEGACY_ENCODINGS, legacyBufferToUnicode } from "../../src/domain/indic/legacy";
import { HINDI_PASSAGE_BANK } from "../../src/domain/indic/passages/bank";

const LAYOUTS = ["inscript-hindi", "remington-gail", "krutidev"] as const;
const round = (value: number, digits = 1) => Number(value.toFixed(digits));

/**
 * The shortest keys for a text. The site's own planner types InScript one character at a time, but that
 * layout also has keys for whole joins (Shift+3 types \u094D\u0930), and leaving them out makes InScript look slower.
 */
export function shortestKeys(id: (typeof LAYOUTS)[number], text: string): KeyPlan {
  const layout = getLayout(id);
  if (layout.family !== "inscript") return planKeystrokes(layout, text);
  const joins = new Map(Object.entries(layout.keymap).filter(([, output]) => output.length > 1).map(([key, output]) => [output, key]));
  const longestFirst = [...joins.keys()].sort((a, b) => b.length - a.length).join("|");
  const plans = text.normalize("NFC").split(new RegExp(`(${longestFirst})`, "u")).filter(Boolean).map((part): KeyPlan => {
    const key = joins.get(part);
    return key ? { keys: [key], untypeable: [], keyDepressions: 1, physicalPresses: key.split("+").length } : planKeystrokes(layout, part);
  });
  return {
    keys: plans.flatMap(({ keys }) => keys),
    untypeable: plans.flatMap(({ untypeable }) => untypeable),
    keyDepressions: plans.reduce((sum, plan) => sum + plan.keyDepressions, 0),
    physicalPresses: plans.reduce((sum, plan) => sum + plan.physicalPresses, 0),
  };
}

/** Key presses that the 300 original passages need on each layout. */
export function layoutEffort() {
  const words = HINDI_PASSAGE_BANK.reduce((sum, passage) => sum + passage.text.trim().split(/\s+/u).length, 0);
  const layouts = LAYOUTS.map((id) => {
    let keys = 0, shifted = 0, alt = 0, physical = 0, skipped = 0;
    for (const passage of HINDI_PASSAGE_BANK) {
      const plan = shortestKeys(id, passage.text);
      keys += plan.keyDepressions;
      physical += plan.physicalPresses;
      skipped += plan.untypeable.length;
      for (const key of plan.keys) {
        if (key.startsWith("Alt+")) alt += 1;
        else if (key.includes("Shift+")) shifted += 1;
      }
    }
    return { id, name: getLayout(id).name, keys, keysPerWord: round(keys / words, 2), shiftPercent: round((shifted / keys) * 100), altPer1000Words: round((alt / words) * 1000), physicalPerWord: round(physical / words, 2), skipped };
  });
  return { passages: HINDI_PASSAGE_BANK.length, words, layouts };
}

const CONJUNCT = /(?:[\u0915-\u0939]\u093C?\u094D)+[\u0915-\u0939]\u093C?/gu;

/** The joined letters that appear most often in the passages, with the keys that type each one. */
export function commonConjuncts(limit = 20) {
  const counts = new Map<string, number>();
  let total = 0;
  for (const passage of HINDI_PASSAGE_BANK)
    for (const [found] of passage.text.normalize("NFC").matchAll(CONJUNCT)) {
      counts.set(found, (counts.get(found) ?? 0) + 1);
      total += 1;
    }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, limit);
  return {
    total,
    different: counts.size,
    topShare: round((top.reduce((sum, [, count]) => sum + count, 0) / total) * 100),
    top: top.map(([text, count]) => ({
      text,
      count,
      share: round((count / total) * 100),
      keys: Object.fromEntries(LAYOUTS.map((id) => [id, shortestKeys(id, text).keys])),
    })),
  };
}

/**
 * What one correction costs. Going back `letters` characters takes that many Backspaces and the same
 * number of keys again. Reaction time is left out, so a real correction costs a little more.
 */
export function correctionCost(wpm = 35) {
  const keysPerSecond = (wpm * 5) / 60;
  return {
    wpm,
    rows: [1, 3, 6, 12, 30].map((letters) => ({
      letters,
      extraKeys: letters * 2,
      seconds: round((letters * 2) / keysPerSecond),
      words: round((letters * 2) / 5),
    })),
  };
}

/** The words that appear most often in the passages, and how much of the text they cover. */
export function commonWords(limit = 100) {
  const counts = new Map<string, number>();
  let total = 0;
  for (const passage of HINDI_PASSAGE_BANK)
    for (const [word] of passage.text.normalize("NFC").matchAll(/[\u0900-\u0963\u0970-\u097F]+/gu)) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
      total += 1;
    }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const covered = (size: number) => round((ranked.slice(0, size).reduce((sum, [, count]) => sum + count, 0) / total) * 100);
  return { total, different: counts.size, coveredByTop: { 10: covered(10), 25: covered(25), 50: covered(50), 100: covered(100) }, top: ranked.slice(0, limit).map(([text, count]) => ({ text, count })) };
}

/** Kruti Dev characters that need an Alt code, with how often each one appears. */
export function altCodes() {
  const counts = new Map<string, number>();
  for (const passage of HINDI_PASSAGE_BANK)
    for (const key of planKeystrokes(getLayout("krutidev"), passage.text).keys)
      if (key.startsWith("Alt+")) counts.set(key, (counts.get(key) ?? 0) + 1);
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return { total, codes: [...counts].sort((a, b) => b[1] - a[1]).map(([code, count]) => ({ code, character: legacyBufferToUnicode(LEGACY_ENCODINGS["krutidev-010"], altCodeCharacter(code.slice(4)) ?? ""), count, share: round((count / total) * 100) })) };
}

/** Signs that beginners ask about: how many words have them, and the keys of one example word. */
export function signs() {
  const words = HINDI_PASSAGE_BANK.flatMap((passage) => passage.text.normalize("NFC").match(/[\u0900-\u0963\u0970-\u097F]+/gu) ?? []);
  const kinds = [
    { name: "short i (ि)", pattern: /\u093F/u, example: "किताब" },
    { name: "reph (र् above the next letter)", pattern: /\u0930\u094D[\u0915-\u0939]/u, example: "कर्म" },
    { name: "anusvara (ं)", pattern: /\u0902/u, example: "हिंदी" },
    { name: "chandrabindu (ँ)", pattern: /\u0901/u, example: "पाँच" },
    { name: "nukta (़)", pattern: /\u093C|[\u0958-\u095F]/u, example: "सड़क" },
  ];
  return kinds.map(({ name, pattern, example }) => {
    const count = words.filter((word) => pattern.test(word)).length;
    return { name, words: count, share: round((count / words.length) * 100), example, keys: Object.fromEntries(LAYOUTS.map((id) => [id, shortestKeys(id, example).keys])) };
  });
}
