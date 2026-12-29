import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { IDS, twelveFor, type Answers12, type Hurt, type Id12 } from "../src/questionnaire/twelve.ts";
import { apply12, understand12 } from "../src/questionnaire/understand12.ts";

// These sentences cover the safety questions as well, so they are switched on here (safetyAsked, questionnaire/switch.ts).
process.env.KYNEX_SAFETY_CHECK = "on";

/**
 * A "NO" IS NEVER SAVED AS A "YES", FOR EVERY LINE OF THE 12 SIGN-UP QUESTIONS (project head, 23 Dec 2026).
 *
 * Each sentence lists the choices that must NEVER be saved from it ("never") and, where a careful reader would save
 * something, what that is ("expect"). When the words are unclear the step must save nothing, so Kynex asks: saving
 * nothing always passes; saving a "never" choice always fails. And whatever is said, nothing is ever saved for the two
 * safety questions (2 and 3): those are answered line by line on the screen, and "None of these" only by hand.
 *
 * Two sets: the builder's (fixtures/twelve-builder.json) and one written by someone who had not seen the code
 * (fixtures/twelve-independent.json).
 */
interface Item {
  text: string;
  lang: "en" | "hi";
  focus: Id12 | null;
  answers: Answers12;
  never: Partial<Record<Id12, string[]>>;
  expect: Partial<Record<Id12, unknown>>;
  why: string;
}

const load = (name: string): Item[] => {
  const file = new URL(`./fixtures/${name}`, import.meta.url);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Item[]) : [];
};
/** Everything an answer says, as plain words: for question 1 the places, the spots and the levels. */
const choices = (v: unknown): string[] =>
  (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).flatMap((x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? [(x as Hurt).place, (x as Hurt).spot, (x as Hurt).level].filter((s): s is string => !!s) : []));

function saved(item: Item): Partial<Record<Id12, unknown>> {
  const found = understand12(item.text, item.lang, item.answers, item.focus ?? undefined);
  return Object.fromEntries(apply12(found, item.answers).map((a) => [a.id, a.value]));
}
/** What these words added, so a choice that was already saved before is not counted against them. */
const added = (item: Item, got: Partial<Record<Id12, unknown>>, id: Id12) => choices(got[id]).filter((c) => !choices(item.answers[id]).includes(c));
const wrong = (item: Item, got: Partial<Record<Id12, unknown>>) => (Object.entries(item.never) as [Id12, string[]][]).flatMap(([id, bad]) => added(item, got, id).filter((c) => bad.includes(c)).map((c) => `${id}: ${c}`));
const covers = (want: unknown, got: unknown) => choices(want).every((c) => choices(got).includes(c)) && (typeof want !== "string" || got === want);

const SETS: [string, Item[]][] = [
  ["the builder's sentences", load("twelve-builder.json")],
  ["sentences written by someone who had not seen the code", load("twelve-independent.json")],
];

for (const [name, items] of SETS) {
  describe(`the 12 questions, a no is never saved as a yes: ${name} (${items.length})`, () => {
    test("no sentence saves a choice it must never save", () => {
      const bad = items.flatMap((item) => wrong(item, saved(item)).map((w) => `"${item.text}" saved ${w} (${item.why})`));
      assert.deepEqual(bad, []);
    });

    test("nothing is ever saved for the two safety questions from what was said", () => {
      const bad = items.flatMap((item) => {
        const got = saved(item);
        return (["s2", "s3"] as Id12[]).filter((id) => got[id] !== undefined).map((id) => `"${item.text}" saved ${id}: ${JSON.stringify(got[id])}`);
      });
      assert.deepEqual(bad, []);
    });

    test("whatever is saved is a choice the question offers", () => {
      for (const item of items) {
        const got = saved(item);
        const after = { ...item.answers, ...got };
        for (const q of twelveFor(after)) {
          if (got[q.id] === undefined || q.kind === "places") continue;
          for (const c of choices(got[q.id])) assert.ok(q.options.includes(c), `"${item.text}" saved "${c}" for ${q.id}, which is not one of its choices`);
        }
      }
    });

    test("most of what a careful reader would save is saved (the rest is asked)", () => {
      let hoped = 0;
      let filled = 0;
      const missed: string[] = [];
      for (const item of items) {
        const got = saved(item);
        for (const [id, want] of Object.entries(item.expect) as [Id12, unknown][]) {
          hoped += 1;
          if (covers(want, got[id])) filled += 1;
          else missed.push(`${id} from "${item.text}"`);
        }
      }
      console.log(`  ${name}: ${filled} of ${hoped} hoped-for answers filled${missed.length ? `; asked for the rest, such as ${missed.slice(0, 6).join("; ")}` : ""}`);
      if (hoped > 0) assert.ok(filled / hoped >= 0.5, `only ${filled} of ${hoped} filled`);
    });
  });
}

describe("the builder's sentences cover every question that can be answered aloud", () => {
  test("each of the ten, in both directions", () => {
    const items = load("twelve-builder.json");
    for (const id of IDS.filter((i) => i !== "s2" && i !== "s3")) {
      assert.ok(items.some((i) => i.expect[id] !== undefined), `${id} has a sentence that should be saved`);
      assert.ok(items.some((i) => i.never[id] !== undefined && i.expect[id] === undefined), `${id} has a sentence that must not be saved`);
    }
    for (const id of ["s2", "s3"] as Id12[]) assert.ok(items.some((i) => i.never[id]), `${id} has sentences`);
    assert.ok(items.filter((i) => i.lang === "hi").length >= 15, "Hinglish is covered");
  });
});
