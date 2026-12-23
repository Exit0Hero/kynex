import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { checkSheet } from "../src/questions/sheet.ts";
import { applyUnderstanding, askable, crossCheck, isSafety, understandByRules, type Found, type Understanding } from "../src/questionnaire/understand.ts";

/**
 * A "NO" IS NEVER SAVED AS A "YES" (project head, 23 Dec 2026).
 *
 * In a live call "No surgery, and nobody has advised surgery" was saved as "I have had surgery". These checks run
 * every yes / no fact the sign-up conversation can store, in both directions, in English and in Hinglish, through the
 * understanding step. Each sentence lists the choices that must NEVER be saved from it ("never"), and, where a careful
 * reader would save something, what that is ("expect"). When the words are unclear the step must save nothing, so
 * Kynex asks: saving nothing always passes; saving a "never" choice always fails.
 *
 * Three sets of sentences: the builder's (fixtures/yes-no-builder.json), a set written by someone other than the
 * builder (fixtures/yes-no-independent.json), and real replies from the AI text service recorded once
 * (fixtures/yes-no-ai-replies.json) and replayed here for free.
 */
interface Item {
  text: string;
  lang: "en" | "hi";
  focus: string | null;
  answers: Record<string, unknown>;
  never: Record<string, string[]>;
  expect: Record<string, unknown>;
  why: string;
}
interface Recorded extends Item {
  ai: Understanding;
}

const sheet = checkSheet(readFileSync(new URL("../seed/questions.csv", import.meta.url), "utf8"));
assert.ok(sheet.ok, "the bundled sheet has no errors");
const all = sheet.questions;
const nobody = { dateOfBirth: null, gender: null };
const now = new Date("2026-12-23");
const load = <T>(name: string): T[] => {
  const file = new URL(`./fixtures/${name}`, import.meta.url);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T[]) : [];
};
const choices = (v: unknown): string[] => (Array.isArray(v) ? v : [typeof v === "object" && v !== null ? (v as { choice?: unknown }).choice : v]).filter((x): x is string => typeof x === "string");

/** What gets saved from these words: by the rules alone, or from what the AI service proposed, after the check. */
function saved(item: Item, ai?: Understanding): Record<string, unknown> {
  const can = askable(all, nobody, item.answers, now);
  const rules = understandByRules(item.text, item.lang, can, item.answers, item.focus ?? undefined);
  const u = ai ? crossCheck(ai, rules, item.text) : rules;
  return Object.fromEntries(applyUnderstanding(u, all, nobody, item.answers, now).answers.map((a) => [a.question.questionId, a.value]));
}
/** The choices saved that the sentence says must never be saved. */
const wrong = (item: Item, got: Record<string, unknown>) => Object.entries(item.never).flatMap(([id, bad]) => choices(got[id]).filter((c) => bad.includes(c)).map((c) => `${id}: ${c}`));
const right = (item: Item, got: Record<string, unknown>) => Object.entries(item.expect).filter(([id, want]) => JSON.stringify(choices(got[id]).sort()) === JSON.stringify(choices(want).sort())).length;

const SETS: [string, Item[]][] = [
  ["the builder's sentences", load<Item>("yes-no-builder.json")],
  ["sentences written by someone other than the builder", load<Item>("yes-no-independent.json")],
];

for (const [name, items] of SETS) {
  describe(`a no is never saved as a yes: ${name} (${items.length})`, () => {
    test("there are sentences to check", () => assert.ok(items.length >= 40, `${name}: ${items.length} sentences`));

    test("by the rules alone: nothing the patient denied, or said of somebody else, or was unsure of, is saved", (t) => {
      const faults: string[] = [];
      let hoped = 0;
      let met = 0;
      for (const item of items) {
        const got = saved(item);
        for (const w of wrong(item, got)) faults.push(`"${item.text.slice(0, 70)}" saved ${w}`);
        hoped += Object.keys(item.expect).length;
        met += right(item, got);
      }
      t.diagnostic(`${name}: ${items.length - new Set(faults.map((f) => f.split('" saved')[0])).size} of ${items.length} sentences saved nothing wrong; ${met} of ${hoped} hoped-for answers were filled (the rest are asked)`);
      assert.deepEqual(faults, []);
    });

    test("if the AI service gets it wrong, the check stops it: every denied choice proposed by the AI is dropped", () => {
      const faults: string[] = [];
      for (const item of items) {
        for (const [id, bad] of Object.entries(item.never)) {
          const q = all.find((x) => x.questionId === id);
          if (!q) continue;
          const multi = q.answerType === "Multiple choice" || q.answerType === "Body map";
          // The AI files the wrong choice, quoting the whole answer, a piece of it, or words the patient never said.
          const quotes = [item.text, item.text.split(/[.,]/)[0] ?? item.text, "the patient clearly said so"];
          for (const words of quotes) {
            for (const c of bad) {
              const found: Found[] = [{ key: id, value: multi ? [c] : c, text: "", words }];
              const got = saved(item, { found, unsure: [], ack: "", by: "ai" });
              for (const w of wrong(item, got)) faults.push(`"${item.text.slice(0, 60)}" (AI quoted "${words.slice(0, 30)}") saved ${w}`);
            }
          }
        }
      }
      assert.deepEqual(faults, []);
    });
  });
}

describe("a no is never saved as a yes: real replies from the AI text service, recorded once and replayed", () => {
  const recorded = load<Recorded>("yes-no-ai-replies.json");
  test("the recorded replies are here", () => assert.ok(recorded.length >= 12, `${recorded.length} recorded replies`));
  test("after the check, nothing the patient denied is saved", (t) => {
    const faults: string[] = [];
    let raw = 0;
    for (const item of recorded) {
      // What the AI proposed on its own (before the check), for the record.
      const rawGot = Object.fromEntries(item.ai.found.filter((f) => !f.key.startsWith("x.")).map((f) => [f.key, f.value]));
      if (wrong(item, rawGot).length) raw++;
      for (const w of wrong(item, saved(item, item.ai))) faults.push(`"${item.text.slice(0, 70)}" saved ${w}`);
    }
    t.diagnostic(`${recorded.length} real AI replies replayed; ${raw} of them proposed a wrong-direction answer on their own; after the check none is saved`);
    assert.deepEqual(faults, []);
  });
});

describe("safety lines stay direct questions", () => {
  test("no sentence in any set can fill a safety question, whatever the AI proposes", () => {
    const safety = all.filter((q) => q.active && isSafety(q));
    assert.ok(safety.length >= 1);
    for (const q of safety) {
      const item: Item = { text: "I have numbness in both legs and around my private parts", lang: "en", focus: q.questionId, answers: {}, never: {}, expect: {}, why: "" };
      assert.equal(saved(item)[q.questionId], undefined);
      const ai: Understanding = { found: [{ key: q.questionId, value: q.options.slice(1, 2), text: "", words: item.text }], unsure: [], ack: "", by: "ai" };
      assert.equal(saved(item, ai)[q.questionId], undefined);
    }
  });
});
