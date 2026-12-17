/**
 * Squat, lunge and calf raise fixes taken (function only) from the external developer's camera remediation (FIX-10, FIX-12,
 * FIX-15). SIMULATED: synthetic poses; they test engine logic, not accuracy on real people.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { lunge } from "./side-synthetic.ts";
import { run } from "./synthetic.ts";

const hide = (frames: PoseFrame[], ids: number[]): PoseFrame[] =>
  frames.map((f) => ({
    ...f,
    image: f.image.map((p, i) => (ids.includes(i) ? { ...p, visibility: 0.02 } : p)),
    world: f.world.map((p, i) => (ids.includes(i) ? { ...p, visibility: 0.02 } : p)),
  }));

/** A calf raise: the ankles rise and, as in a real one, the whole body above them rises with them. */
function calfFrames(withBody: boolean): PoseFrame[] {
  const rise = (t: number) => (t < 1600 ? 0 : 0.045 * (0.5 - 0.5 * Math.cos((((t - 1600) % 3000) / 3000) * 2 * Math.PI)));
  const base = run(1600 + 12000, (t) => ({ turn: 90, liftL: rise(t), liftR: rise(t) }));
  if (!withBody) return base;
  return base.map((f) => {
    const lift = f.world[27]!.y - base[0]!.world[27]!.y;
    return { ...f, image: f.image.map((p, i) => (i < 27 ? { ...p, y: p.y + lift / 2.4 } : p)), world: f.world.map((p, i) => (i < 27 ? { ...p, y: p.y + lift } : p)) };
  });
}
function count(id: string, frames: PoseFrame[]) {
  const tr = new ExerciseTracker(getExercise(id)!);
  for (const f of frames) tr.update(f);
  return tr.finish();
}

test("FIX-12: a calf raise counts when the heel and toe points are not seen (slippers, socks)", () => {
  const seen = count("calf-raise", calfFrames(true));
  assert.ok(seen.reps.filter((r) => r.full).length >= 3, `all points seen: ${seen.reps.length}`);
  const slippers = count("calf-raise", hide(calfFrames(true), [29, 30, 31, 32]));
  assert.ok(slippers.reps.filter((r) => r.full).length >= 3, `heel and toe not seen: ${slippers.reps.length}`);
  const farFoot = count("calf-raise", hide(calfFrames(true), [30, 32]));
  assert.ok(farFoot.reps.filter((r) => r.full).length >= 3, `far foot not seen: ${farFoot.reps.length}`);
});

test("FIX-12: an ankle point that rises while the knee does not is not counted as a calf raise", () => {
  const res = count("calf-raise", calfFrames(false));
  assert.equal(res.reps.filter((r) => r.full).length, 0, "no rep from the ankle alone");
  assert.ok((res.uncertain?.length ?? 0) >= 2 && res.uncertain!.every((u) => /knee rising/.test(u.uncertainReason ?? "")));
});

test("FIX-15: a side-on lunge counts with the far leg out of sight, and a rep names the leg that led", () => {
  const SEQ = ["right", "right", "right"] as const;
  const frames: PoseFrame[] = [];
  for (let t = 0; t <= 1500 + 3000 * SEQ.length; t += 1000 / 30) {
    const ramp = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
    const u = t < 1500 ? 0 : (t - 1500) % 3000;
    const lift = t < 1500 ? 0 : u < 1000 ? ramp(u / 1000) : u < 1000 ? 1 : ramp((2000 - u) / 1000);
    frames.push(lunge(t, "right", lift * 0.6));
  }
  const res = count("forward-lunge", hide(frames, [23, 25, 27, 29, 31])); // the left leg is not seen
  assert.ok(res.reps.filter((r) => r.full).length >= 2, `reps ${res.reps.length}`);
  assert.ok(res.reps.every((r) => r.side === "right"), JSON.stringify(res.reps.map((r) => r.side)));
});

/* FIX-13: the single-leg balance hold keeps going while the raised foot jitters low (3-6 cm), instead of restarting. */
const jitterFoot = (t: number) => ({ liftR: t < 500 ? 0 : 0.04 + 0.014 * Math.sin((t / 1400) * 2 * Math.PI) });

test("FIX-13: a raised foot that dips below the start height for a moment does not reset the balance hold", () => {
  const run32 = run(32000, jitterFoot);
  const tr = new ExerciseTracker(getExercise("single-leg-stance")!, { side: "right" });
  const events: string[] = [];
  for (const f of run32) for (const e of tr.update(f)) events.push(e.type);
  assert.ok(events.includes("hold-complete"), `events ${[...new Set(events)].join(",")}`);
  assert.ok(!events.includes("hold-broken"), "no restart from the jitter");
});

test("FIX-13: a foot really put down (below 1.5 cm for 800 ms) pauses the timer; it is not reset (no resets, ever)", () => {
  const down = (t: number) => ({ liftR: t < 500 ? 0 : t < 10000 ? 0.06 : 0 });
  const tr = new ExerciseTracker(getExercise("single-leg-stance")!, { side: "right" });
  const events: { type: string; seconds?: number }[] = [];
  for (const f of run(14000, down)) for (const e of tr.update(f)) events.push(e as { type: string; seconds?: number });
  assert.ok(!events.some((e) => e.type === "hold-broken"), "nothing is reported as restarted");
  const held = tr.snapshot().holdSeconds;
  assert.ok(held >= 8 && held <= 10.5, `the time already held is kept while the foot is down: ${held} s`);
});

test("FIX-13: without the hysteresis (release = threshold, 400 ms) the same jitter never completes a hold (control)", () => {
  const tr = new ExerciseTracker(getExercise("single-leg-stance")!, { side: "right", overrides: { hold: { release: 4, releaseMs: 400 } } });
  const events: string[] = [];
  for (const f of run(32000, jitterFoot)) for (const e of tr.update(f)) events.push(e.type);
  assert.ok(!events.includes("hold-complete"), "the old rule never gets a hold going: it restarts on every dip");
});
