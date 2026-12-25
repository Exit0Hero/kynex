/**
 * Accepted-rep synchronisation across all 25 exercises of both engines' libraries (SIMULATED: event sequences, not video).
 * For every exercise: a success sound only with an accepted rep; partial, uncertain, broken-hold and pre-start events never
 * give success feedback; alternating exercises ask for the other side instead of sounding success for an extra rep; the
 * saved reps match the counter.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EXERCISES as EXPERIMENTAL } from "@kynex/motion-experimental";
import { EXERCISES as ORIGINAL } from "@kynex/motion";
import { acceptedRepsOf, isSuccessSound, markOf, NO_MARK, repFeedback, setCountOf, setTargetOf, type CountMark } from "./rep-feedback.ts";

type Side = "left" | "right";
type Ev = { type: "rep" | "partial" | "uncertain" | "hold-complete" | "hold-broken"; side: Side | null };
const SOUND: Record<Ev["type"], string | null> = { rep: "rep", partial: "redo", uncertain: null, "hold-complete": "done", "hold-broken": "reset" };

/** Runs events one per frame through the same logic the app uses; returns what the person would have heard and seen. */
function simulate(def: { kind: string; laterality: string }, evs: Ev[], perSet: number, startAt = 0) {
  const snap = { holdsCompleted: 0, reps: { full: 0, fullLeft: 0, fullRight: 0 } };
  let mark: CountMark = NO_MARK;
  let counting = startAt === 0;
  const out = { success: 0, switches: [] as Side[], counts: [] as number[], reps: [] as { full: boolean; side: Side | null; endMs: number }[] };
  evs.forEach((e, i) => {
    if (!counting && i === startAt) {
      counting = true;
      mark = markOf(snap);
    }
    const before = counting ? setCountOf(def, snap, mark, perSet) : 0;
    if (e.type === "rep") {
      snap.reps.full++;
      if (e.side === "left") snap.reps.fullLeft++;
      if (e.side === "right") snap.reps.fullRight++;
    }
    if (e.type === "rep" || e.type === "partial") out.reps.push({ full: e.type === "rep", side: e.side, endMs: i });
    if (e.type === "hold-complete") snap.holdsCompleted++;
    const after = counting ? setCountOf(def, snap, mark, perSet) : 0;
    const fb = repFeedback(def, before, after, snap, mark, perSet, e.type === "rep" ? [e.side] : []);
    if (isSuccessSound(SOUND[e.type]) && fb.success) out.success++;
    assert.ok(!(isSuccessSound(SOUND[e.type]) && fb.success && e.type !== "rep" && e.type !== "hold-complete"), "success sound for a non-success event");
    if (fb.switchTo) out.switches.push(fb.switchTo);
    out.counts.push(after);
  });
  return out;
}

const rep = (side: Side | null): Ev => ({ type: "rep", side });
const partial = (side: Side | null): Ev => ({ type: "partial", side });
const uncertain = (side: Side | null): Ev => ({ type: "uncertain", side });
const PER_SET = 5;

for (const [engine, list] of [["experimental", EXPERIMENTAL], ["original", ORIGINAL]] as const) {
  // 20 Dec 2026: the unified engine also has the 11 exercises moved from tap counting (upstream f02d053); the frozen
  // original keeps 25.
  test(`${engine}: the library has its exercises`, () => assert.equal(list.length, engine === "experimental" ? 36 : 25));

  for (const def of list) {
    const target = setTargetOf(def, PER_SET);
    const side: Side | null = def.laterality === "bilateral" ? null : "left";

    if (def.kind === "reps" && def.laterality === "alternating") {
      test(`${engine} ${def.id}: extra reps on a finished side ask for the other side, never sound success`, () => {
        const evs: Ev[] = [partial("left"), uncertain("right")];
        for (let k = 0; k < PER_SET + 2; k++) evs.push(rep("left"));
        for (let k = 0; k < PER_SET; k++) evs.push(rep("right"));
        const r = simulate(def, evs, PER_SET);
        assert.equal(r.success, target);
        assert.equal(r.counts.at(-1), target);
        assert.deepEqual(r.switches, ["right", "right"]);
        // Every success sound moved the counter by one.
        let prev = 0;
        for (const c of r.counts) {
          assert.ok(c - prev === 0 || c - prev === 1);
          prev = c;
        }
        // Saved reps = accepted reps: the 2 extra left reps are left out, the partial is kept as partial.
        const { kept, dropped } = acceptedRepsOf(def, r.reps, PER_SET);
        assert.equal(kept.filter((x) => x.full).length, target);
        assert.equal(dropped.length, 2);
        assert.ok(dropped.every((x) => x.side === "left" && x.endMs >= 2 + PER_SET));
        assert.equal(kept.filter((x) => !x.full).length, 1);
      });
    } else if (def.kind === "reps") {
      test(`${engine} ${def.id}: success sound exactly once per accepted rep; partial and uncertain give none`, () => {
        const evs: Ev[] = [partial(side), uncertain(side)];
        for (let k = 0; k < PER_SET; k++) evs.push(rep(side), partial(side));
        const r = simulate(def, evs, PER_SET);
        assert.equal(r.success, PER_SET);
        assert.equal(r.counts.at(-1), target);
        assert.deepEqual(r.switches, []);
        assert.equal(acceptedRepsOf(def, r.reps, PER_SET).dropped.length, 0);
      });
    } else {
      test(`${engine} ${def.id}: "done" only for a completed hold; a broken hold gives no success`, () => {
        const r = simulate(def, [{ type: "hold-broken", side }, { type: "hold-complete", side }, { type: "hold-broken", side }], 1);
        assert.equal(r.success, 1);
        assert.equal(r.counts.at(-1), 1);
      });
    }

    test(`${engine} ${def.id}: nothing before the start signal gives success feedback or counts`, () => {
      const pre: Ev[] = def.kind === "reps" ? [rep(side), rep(side === null ? null : "right")] : [{ type: "hold-complete", side }];
      const post: Ev[] = def.kind === "reps" ? [rep(side)] : [{ type: "hold-complete", side }];
      const r = simulate(def, [...pre, ...post], PER_SET, pre.length);
      assert.equal(r.success, 1);
      assert.equal(r.counts.at(-1), 1);
    });
  }
}

test("acceptedRepsOf keeps the order of the saved reps and handles reps out of end order", () => {
  const def = { kind: "reps", laterality: "alternating" };
  const reps = [
    { full: true, side: "left" as const, endMs: 30 },
    { full: true, side: "left" as const, endMs: 10 },
    { full: true, side: "right" as const, endMs: 20 },
  ];
  const { kept, dropped } = acceptedRepsOf(def, reps, 1);
  assert.deepEqual(kept, [reps[1], reps[2]]);
  assert.deepEqual(dropped, [reps[0]]);
});
