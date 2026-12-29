import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import type { Detailed, DQ } from "./api.ts";
import { backFrom, begun, firstOpenIn, forward, opensAt } from "./flow.ts";
import { aloudD, askD, howD, HI_D, keptAs, keptLine, optD, PARTS } from "./words.ts";

/** The detailed assessment (approved 26 Dec 2026): its wording in both languages, and where each answer leads. */
const server = readFileSync(new URL("../../../../api-server/src/questionnaire/detailed.ts", import.meta.url), "utf8");
const IDS = [...server.matchAll(/^ {2}\{ id: "([^"]+)", part: (\d)/gm)].map((m) => ({ id: m[1]!, part: Number(m[2]) }));
const CHOICES = [...server.matchAll(/^ {2}\{ id: "([^"]+)".*?options: \[([^\]]*)\]/gm)].flatMap((m) => [...m[2]!.matchAll(/"([^"]+)"/g)].map((o) => [m[1]!, o[1]!] as const));

const state = (answers: Record<string, unknown>): Detailed => {
  const parts = [1, 2, 3, 4].map((n) => {
    const ids = IDS.filter((x) => x.part === n).map((x) => x.id);
    return { n, ids, done: ids.every((id) => answers[id] !== undefined) };
  });
  const next = IDS.find((x) => answers[x.id] === undefined)?.id ?? null;
  return { version: 1, open: true, parts, questions: [], answers, next, done: next === null, putOff: false, journey: "centre", age: 52 };
};
const upTo = (id: string) => Object.fromEntries(IDS.slice(0, IDS.findIndex((x) => x.id === id) + 1).map((x) => [x.id, 1]));
const q = (id: string, more: Partial<DQ> = {}): DQ => ({ id, part: 1, prompt: "", kind: "one", options: [], none: null, other: false, safety: false, told: [], ...more });

describe("the wording", () => {
  test("22 questions, each in English and in Hinglish", () => {
    assert.equal(IDS.length, 22);
    for (const { id } of IDS) {
      for (const f of [askD, aloudD]) {
        assert.ok(f(id, "", "en").length > 10, id);
        assert.match(f(id, "", "hi"), /[\u0900-\u097F]/, id);
      }
    }
    assert.equal(PARTS.length, 4);
  });
  test("every choice has its Hinglish wording", () => {
    assert.ok(CHOICES.length > 50);
    const same = CHOICES.filter(([id, o]) => id !== "7.1" && !/^(X-ray|MRI|CT)$/.test(o) && !/[\u0900-\u097F]/.test(optD(id, o, "hi"))).map(([id, o]) => `${id}: ${o}`);
    assert.deepEqual(same, []);
    for (const [en, hi] of Object.entries(HI_D)) assert.match(hi, /[\u0900-\u097F]/, en);
  });
  test("what was already told is named, not asked", () => {
    assert.equal(howD(q("d6", { kind: "many", told: ["Sitting"] }), "en"), "Choose all that apply. You already told me about sitting.");
    assert.equal(howD(q("d15", { kind: "many", safety: true }), "en"), "Choose all that apply. I ask everyone.");
    assert.equal(howD(q("d3"), "en"), "Choose one");
  });
  test("a kept answer reads on its own, as drawn", () => {
    assert.equal(keptAs(q("2.11"), "Morning", "en"), "Worst in the morning");
    assert.equal(keptAs(q("d9"), "Up to 30 minutes", "en"), "Stiff for up to 30 minutes");
    assert.equal(keptAs(q("4.7"), "Pain wakes me sometimes", "en"), "Pain wakes me sometimes");
    assert.equal(keptAs(q("d6"), ["Twisting", { other: "Ladders" }], "en"), "Also worse with: twisting and Ladders");
    assert.equal(keptAs(q("d5"), ["Stiffness", "Tingling"], "en"), "Also there: stiffness and tingling");
    assert.equal(keptAs(q("6.1"), ["Blood tests", "MRI"], "en"), "Scans and tests: blood tests and MRI");
    assert.equal(keptAs(q("7.1"), { choice: "Write my own", text: "Dance" }, "en"), "Big goal: dance");
    assert.equal(keptLine(3, "en"), "I have kept all three, and will not ask them again");
  });
});

describe("where each answer leads", () => {
  test("it opens on the four parts, and later straight at the next question", () => {
    assert.equal(opensAt(state({})), "overview");
    assert.equal(opensAt(state({ "2.11": 1 })), "overview", "something said at sign-up is not a beginning");
    assert.equal(opensAt(state(upTo("d3"))), "d4");
    assert.equal(opensAt(state(upTo("d7"))), "2.11");
    assert.equal(opensAt(state(upTo("7.1"))), "end");
    assert.equal(begun(state({})), false);
  });
  test("no question is skipped, and a finished part stops for a breath", () => {
    let answers: Record<string, unknown> = {};
    const seen: string[] = [];
    let at = firstOpenIn(state(answers), 1);
    for (let i = 0; i < 40 && at !== "end"; i++) {
      seen.push(at);
      if (at.startsWith("break")) at = firstOpenIn(state(answers), Number(at.slice(5)) + 1);
      else at = forward(state((answers = { ...answers, [at]: 1 })), at, false);
    }
    assert.deepEqual(seen.filter((x) => !x.startsWith("break")), IDS.map((x) => x.id));
    assert.deepEqual(seen.filter((x) => x.startsWith("break")), ["break1", "break2", "break3"]);
    assert.equal(at, "end");
  });
  test("one left behind is asked before the part ends", () => {
    const { d3: _, ...rest } = upTo("d7");
    assert.equal(forward(state(rest), "d7", false), "d3");
  });
  test("looking through a finished part goes question by question, then back to the list", () => {
    const s = state(upTo("7.1"));
    assert.equal(forward(s, "d1", true), "2.6");
    assert.equal(forward(s, "d7", true), "overview");
    assert.equal(backFrom(s, "2.6"), "d1");
    assert.equal(backFrom(s, "2.11"), "overview");
  });
});
