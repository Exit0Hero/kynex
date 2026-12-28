import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { countLines, encouragement, markedHard, setEndLines, SetTally, type Has, type Line, type SetEnd } from "./commentary.ts";
import { clipsFor } from "./voice.ts";

const manifest = JSON.parse(readFileSync(new URL("../../public/voice/manifest.json", import.meta.url), "utf8")) as Record<"en" | "hi", Record<string, string>>;
const all: Has = () => true;
const none: Has = () => false;
const real = (lang: "en" | "hi"): Has => (l) => clipsFor(l[lang], manifest[lang]) !== null;
const en = (lines: Line[]) => lines.map((l) => l.en);

const clean = { faults: [] as string[] };
const bad = { faults: ["elbow"] };
const tallyOf = (good: number, flawed: number) => {
  const t = new SetTally();
  for (let i = 0; i < good; i++) t.rep(clean);
  for (let i = 0; i < flawed; i++) t.rep(bad);
  return t.result(10, false);
};
const done = { en: "Well done. Exercise complete.", hi: "बहुत बढ़िया। एक्सरसाइज़ पूरी हो गई।" };
const end = (o: Partial<SetEnd>): SetEnd => ({ verdict: "perfect", good: 10, perSet: 10, final: false, totalSets: 2, allPerfect: false, restSeconds: 30, done, ...o });

test("the set's verdict follows the reps: perfect, good from 7 in 10, otherwise tough", () => {
  assert.deepEqual(tallyOf(10, 0), { verdict: "perfect", good: 10 });
  assert.deepEqual(tallyOf(9, 1), { verdict: "good", good: 9 });
  assert.deepEqual(tallyOf(7, 3), { verdict: "good", good: 7 });
  assert.deepEqual(tallyOf(6, 4), { verdict: "tough", good: 6 });
});

test("a redone rep means the set is not called perfect, and an unmade form check means no praise at all", () => {
  const t = new SetTally();
  t.partial();
  for (let i = 0; i < 10; i++) t.rep(clean);
  assert.deepEqual(t.result(10, false), { verdict: "good", good: 10 });
  t.rep({ faults: [], unassessed: ["knee"] });
  assert.equal(t.result(10, false).verdict, "unchecked");
});

test("alternating exercises: one good rep is a good left and a good right", () => {
  const t = new SetTally();
  for (let i = 0; i < 10; i++) t.rep({ side: "left", faults: [] });
  for (let i = 0; i < 8; i++) t.rep({ side: "right", faults: [] });
  for (let i = 0; i < 2; i++) t.rep({ side: "right", faults: ["elbow"] });
  assert.deepEqual(t.result(10, true), { verdict: "good", good: 8 });
});

test("one before the last says it is the last one; without the clip it is just the number", () => {
  assert.deepEqual(en(countLines(9, 10, all)), ["Nine. Last one."]);
  assert.deepEqual(en(countLines(11, 12, all)), ["11", "Last one."]);
  assert.deepEqual(en(countLines(8, 10, all)), ["8"]);
  assert.deepEqual(en(countLines(9, 10, none)), ["9"]);
});

test("extra encouragement only on a hard exercise, and never after a rep with a problem", () => {
  const o = { n: 5, perSet: 10, encourage: true, clean: true, previousFlawed: false, saidBetter: false };
  assert.equal(encouragement(o, all)?.en, "Halfway there. Nice and steady.");
  assert.equal(encouragement({ ...o, encourage: false }, all), null);
  assert.equal(encouragement({ ...o, clean: false }, all), null);
  assert.equal(encouragement({ ...o, n: 3, previousFlawed: true }, all)?.en, "That's it. Much better.");
  assert.equal(encouragement({ ...o, n: 3, previousFlawed: true, saidBetter: true }, all), null);
});

test("set end: praise, then a rest line in the matching tone, then the next side", () => {
  const perfect = setEndLines(end({ nextSide: "right" }), all);
  assert.equal(perfect.replacesCount, true);
  assert.deepEqual(en(perfect.lines), ["Ten! Perfect set! Every single rep with good form. Well done!", "Upbeat Rest 30 seconds. Breathe easy.", "Then the right side."]);
  const tough = setEndLines(end({ verdict: "tough", good: 4 }), all);
  assert.equal(tough.replacesCount, false);
  assert.equal(tough.lines[1]!.en, "Rest 30 seconds. Breathe easy.");
});

test("end of the exercise: all sets perfect, one set, and the plain line", () => {
  assert.match(setEndLines(end({ final: true, allPerfect: true }), all).lines[0]!.en, /^Exercise complete! 20 out of 20/);
  assert.match(setEndLines(end({ final: true, allPerfect: true, totalSets: 3 }), all).lines[0]!.en, /^Exercise complete! Every rep/);
  assert.match(setEndLines(end({ final: true, allPerfect: true, totalSets: 1 }), all).lines[0]!.en, /^Ten! Perfect set/);
  assert.match(setEndLines(end({ final: true, verdict: "tough", good: 3, totalSets: 1 }), all).lines[0]!.en, /next time\.$/);
  assert.deepEqual(setEndLines(end({ final: true, verdict: "unchecked" }), all).lines, [done]);
});

test("without the new clips the app says what it said before", () => {
  assert.deepEqual(en(setEndLines(end({}), none).lines), ["Set done.", "Rest 30 seconds."]);
  assert.deepEqual(setEndLines(end({ final: true }), none).lines, [done]);
});

test("every line the app can choose has a Fola clip, in both languages", () => {
  for (const lang of ["en", "hi"] as const) {
    const has = real(lang);
    const speakable = (l: Line) => assert.ok(has(l), `${lang}: ${l[lang]}`);
    for (const perSet of [5, 8, 10, 12, 15]) {
      for (let n = 1; n <= perSet; n++) {
        countLines(n, perSet, has).forEach(speakable);
        const push = encouragement({ n, perSet, encourage: true, clean: true, previousFlawed: true, saidBetter: false }, has);
        if (push) speakable(push);
      }
      for (const verdict of ["perfect", "short", "good", "tough", "unchecked"] as const)
        for (const final of [true, false])
          for (let restSeconds = 0; restSeconds <= 120; restSeconds += 5)
            setEndLines(end({ verdict, good: Math.ceil(perSet * 0.7), perSet, final, allPerfect: verdict === "perfect", restSeconds, nextSide: "left" }), has).lines.forEach(speakable);
    }
  }
});

test("hard exercises: the latest time decides, and one that hurt gets no push", () => {
  const x = (slug: string, feeling: string | null, feedbackTags: string[] = []) => ({ exercise: { slug }, feeling, feedbackTags });
  const hard = markedHard([
    { exercises: [x("squat", "hard"), x("bridge", "ok"), x("raise", "painful", ["too-hard"])] },
    { exercises: [x("bridge", "hard"), x("lunge", "ok", ["too-hard"])] },
  ]);
  assert.deepEqual([...hard].sort(), ["lunge", "squat"]);
});

test("a set with a rep that did not go all the way is never a \"Perfect set\" (phone test, 27 Dec 2026)", () => {
  const t = new SetTally();
  for (let i = 0; i < 9; i++) t.rep({ faults: [] });
  t.rep({ faults: [], shortOfRange: true });
  assert.deepEqual(t.result(10, false), { verdict: "short", good: 10 });
  const said = setEndLines(end({ verdict: "short", good: 10 }), all).lines.map((l) => l.en);
  assert.ok(!said.some((l) => /perfect|every single rep/i.test(l)), said.join(" | "));
  assert.equal(said[0], "Good set. Next time, go a little further if it feels comfortable.");
  // Until its Fola clip exists, the plain "Set done." is said instead, never "Perfect set".
  assert.equal(setEndLines(end({ verdict: "short", good: 10 }), none).lines[0]!.en, "Set done.");
});
