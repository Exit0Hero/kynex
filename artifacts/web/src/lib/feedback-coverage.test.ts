/**
 * 27 Dec 2026 movement-intelligence audit, item 5: every reason a movement does not count reaches the patient with the
 * right words, in English and Hindi. One test per reason the app supports: range not reached, end position not held,
 * a form fault, poor visibility (framing and view), and low tracking confidence (movement not confirmed).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXERCISES, framingText, HOLD_CUE, PARTIAL_CUE } from "@kynex/motion-experimental";
import { videoMovedExercises } from "../../../../lib/motion-experimental/src/exercises/video-moved.ts";
import { isHoldPartial, partialTip } from "./rep-feedback.ts";
import { seenLine, NO_SEEN } from "./seen-line.ts";
import { VIEW_HINT_TEXT } from "./view-hint.ts";

const DEVANAGARI = /[\u0900-\u097F]/;
const both = (t: { en: string; hi: string }, what: string) => {
  assert.ok(t.en.trim().length > 3, `${what}: English`);
  assert.ok(DEVANAGARI.test(t.hi), `${what}: Hindi`);
  assert.notEqual(t.en, t.hi, `${what}: Hindi is not the English text`);
};
const inactive = new Set(videoMovedExercises.map((e) => e.id));
const active = EXERCISES.filter((e) => !inactive.has(e.id));

test("range not reached: the engine's cue and the on-screen tip say not counted, only as far as is comfortable (H17; English and Hindi)", () => {
  assert.equal(isHoldPartial(PARTIAL_CUE), false);
  both(PARTIAL_CUE, "partial cue");
  assert.equal(partialTip(false, "en"), "Not counted. Move only as far as is comfortable.");
  assert.ok(DEVANAGARI.test(partialTip(false, "hi")));
});

test("end position not held: recognised from the engine patients use, and never called short of range", () => {
  // Regression: ExerciseRun compared with the original engine's HOLD_CUE object, which is never the same object.
  assert.equal(isHoldPartial(HOLD_CUE), true);
  both(HOLD_CUE, "hold cue");
  assert.equal(partialTip(true, "en"), "Full range reached: hold the top a little longer.");
  assert.ok(!/Not the full range/.test(partialTip(true, "en")));
  assert.ok(DEVANAGARI.test(partialTip(true, "hi")) && !/पूरी सीमा नहीं/.test(partialTip(true, "hi")));
});

test("form faults: every check of every active exercise has a message and a spoken cue in both languages", () => {
  let n = 0;
  for (const e of active) for (const f of e.faults) { both(f.message, `${e.id} ${f.id} message`); both(f.cue, `${e.id} ${f.id} cue`); n++; }
  assert.ok(n >= 30, `checked ${n} form checks`);
});

test("poor visibility: every framing problem and wrong view has guidance in both languages", () => {
  const issues = [
    { missing: [27, 28], edges: ["bottom"], view: "side", room: true },
    { missing: [11, 27], edges: ["top", "bottom"], view: "front" },
    { missing: [27, 28], edges: ["bottom"], view: "front" },
    { missing: [11, 12], edges: ["top"], view: "front" },
    { missing: [12], edges: ["left"], view: "front" },
    { missing: [11], edges: ["right"], view: "front" },
    { missing: [11], edges: ["right"], view: "side" },
  ];
  const seen = new Set<string>();
  for (const i of issues) { const t = framingText(i as never); both(t, `framing ${i.edges.join("+")} ${i.view}`); seen.add(t.en); }
  assert.equal(seen.size, issues.length, "each problem gets its own words");
  both(VIEW_HINT_TEXT.front, "view front");
  both(VIEW_HINT_TEXT.side, "view side");
});

test("low tracking confidence: an unconfirmed movement is shown as not confirmed, not as short of range", () => {
  const s = { reps: { full: 2, partial: 0 }, uncertain: 1, holdsCompleted: 0 };
  assert.equal(seenLine(s, NO_SEEN, true, "en"), "3 seen · 1 not confirmed by the camera");
  assert.ok(DEVANAGARI.test(seenLine(s, NO_SEEN, true, "hi")!));
});

test("whole-rep identity check: the discarded line says tracking was interrupted, not the patient's fault, and to repeat", async () => {
  const { discardedTip } = await import("./rep-feedback.ts");
  assert.match(discardedTip("en"), /Tracking was interrupted/);
  assert.match(discardedTip("en"), /do it again/);
  assert.ok(!/wrong|fail|error/i.test(discardedTip("en")), "no blaming words");
  assert.ok(DEVANAGARI.test(discardedTip("hi")));
});
