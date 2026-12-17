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
