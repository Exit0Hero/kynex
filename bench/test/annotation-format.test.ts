import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain JavaScript module shared with the browser tool
import { problems, toSequenceLabels, mergeExports, agreement } from "../annotation/format.mjs";
import { scoreRecorded, type RecordedClip } from "../src/recorded-events.ts";

const base = () => ({
  clipId: "dr-squat-x", exercise: "squat", source: "human-annotator", annotator: "AB", annotatedAt: "2026-12-23T10:00:00Z", durationMs: 10000,
  reps: [{ kind: "full", side: null, startMs: 1000, peakMs: 1800, endMs: 2600 }, { kind: "partial", side: null, startMs: 3000, peakMs: 3500, endMs: 4000 }],
  stationary: [{ startMs: 0, endMs: 900 }],
});

test("a valid annotation has no problems and becomes scorer input the scorer accepts", () => {
  const a = base();
  assert.deepEqual(problems(a, 10000), []);
  const clip: RecordedClip = { id: a.clipId, exercise: "squat", split: "dev", placed: true, durationMs: 10000,
    predictions: [{ startMs: 1100, endMs: 2500, full: true, side: null } as never] };
  const [r] = scoreRecorded([clip], { [a.clipId]: toSequenceLabels(a) });
  assert.equal(r!.tp, 1);
  assert.equal(r!.fn, 1); // the partial rep was not predicted
  assert.equal(r!.fp, 0);
});

test("problems are reported in plain words", () => {
  const a = base();
  a.annotator = " ";
  a.reps[0]!.peakMs = 500; // before start
  a.reps.push({ kind: "maybe" as never, side: null, startMs: 3800, peakMs: 3900, endMs: 12000 });
  const p = problems(a, 10000).join(" | ");
  assert.match(p, /annotator initials missing/);
  assert.match(p, /rep 1: needs start <= peak <= end/);
  assert.match(p, /rep 3: kind must be/);
  assert.match(p, /rep 3: start, peak and end must be inside the video/);
  assert.match(p, /reps overlap/);
});

test("a non-human source is refused by both the format and the scorer", () => {
  const a = { ...base(), source: "owner-count" };
  assert.match(problems(a, 10000).join(), /human-annotator/);
  const lab = { ...toSequenceLabels(base()), source: "owner-count" };
  assert.throws(() => scoreRecorded([{ id: "dr-squat-x", exercise: "squat", split: "dev", placed: true, durationMs: 10000, predictions: [] }], { "dr-squat-x": lab as never }));
});

test("merge keeps the newest export per person and flags clips done by two people", () => {
  const old = { "c1": { ...toSequenceLabels(base()), annotatedAt: "2026-12-23T09:00:00Z", reps: [] } };
  const neu = { "c1": toSequenceLabels(base()) };
  const other = { "c1": { ...toSequenceLabels(base()), annotator: "CD" } };
  assert.equal(mergeExports([old, neu]).merged.c1.reps.length, 2);
  assert.deepEqual(mergeExports([neu, other]).conflicts, ["c1"]);
  assert.equal(mergeExports([neu, other], "CD").merged.c1.annotator, "CD");
});

test("agreement matches reps by peak and ignores not-a-rep marks", () => {
  const a = toSequenceLabels(base());
  const b = toSequenceLabels({ ...base(), reps: [{ kind: "full", side: null, startMs: 1100, peakMs: 1900, endMs: 2500 }, { kind: "none", side: null, startMs: 3000, peakMs: 3500, endMs: 4000 }] });
  const g = agreement(a, b);
  assert.equal(g.countA, 2); assert.equal(g.countB, 1); assert.equal(g.matched, 1);
  assert.deepEqual(g.peakDiffMs, [100]);
});
