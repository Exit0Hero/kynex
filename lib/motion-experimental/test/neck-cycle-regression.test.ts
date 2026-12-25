// SIMULATED tracker-level regression for the already accepted neck checks. No model or clinical accuracy claim.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker, framingFor } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, wave } from "./synthetic.ts";

type Motion = "turns" | "depth-only" | "circle";
function clip(motion: Motion, head: boolean): PoseFrame[] {
  const frames: PoseFrame[] = [];
  for (let t = 0; t <= 11600; t += 1000 / 30) {
    const active = Math.max(0, t - 3000);
    const a = active > 8000 ? 0 : (Math.floor(active / 2000) % 2 ? -1 : 1) * wave(active, 0, 70, 2000);
    const f = makeFrame(t, { headYaw: a });
    if (motion === "depth-only") {
      const neutral = makeFrame(t);
      for (const i of [0, 7, 8]) f.image[i] = { ...neutral.image[i]! };
    }
    if (motion === "circle") {
      // While the ears report a turn and the nose moves past the ear, the head
      // dips and rises as it does during a circular movement.
      const drop = active > 8000 ? 0 : 0.16 * Math.sin(Math.PI * (active % 2000) / 2000) ** 4;
      for (const i of [0, 7, 8]) f.image[i] = { ...f.image[i]!, y: f.image[i]!.y + drop };
    }
    if (head) {
      // Same upper-body coordinates with essential lower body outside the
      // camera. Crop to head/shoulders by a uniform scale/translation.
      f.image = f.image.map((p) => ({ ...p, x: (p.x - .5) * 3 + .5, y: (p.y - .2) * 3 + .2 }));
    }
    frames.push(f);
  }
  return frames;
}

function replay(motion: Motion, head: boolean) {
  const def = getExercise("neck-rotation")!;
  const tracker = new ExerciseTracker(def, { placement: true, framing: head ? "head" : framingFor(def), peakRefinement: true });
  for (const f of clip(motion, head)) tracker.update(f);
  return tracker.finish();
}

for (const head of [false, true]) {
  const name = head ? "head-and-shoulders" : "reviewed torso";
  test(name + ": four complete turns retain correct left/right counting", () => {
    const r = replay("turns", head);
    assert.equal(r.reps.filter(p => p.full && p.side === "left").length, 2, JSON.stringify(r.reps));
    assert.equal(r.reps.filter(p => p.full && p.side === "right").length, 2);
    assert.equal(r.uncertain.length, 0);
  });

  for (const motion of ["depth-only", "circle"] as const) {
    test(name + ": " + motion + " is not counted even after valid neutral calibration", () => {
      const r = replay(motion, head);
      assert.equal(r.reps.length, 0);
      assert.equal(r.uncertain.length, 4, "movements were observed but rejected, not just blocked by placement");
      const reason = motion === "circle" ? /head height/ : /head turn seen/;
      assert.ok(r.uncertain.every(p => reason.test(p.uncertainReason ?? "")), JSON.stringify(r.uncertain));
    });
  }
}

test("chest-up turns refuse placement in the reviewed torso mode", () => {
  const def = getExercise("neck-rotation")!;
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), peakRefinement: true });
  for (const f of clip("turns", true)) tr.update(f);
  assert.equal(tr.finish().reps.length, 0);
  assert.equal(tr.snapshot().placed, false);
});
