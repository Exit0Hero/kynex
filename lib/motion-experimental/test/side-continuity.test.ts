import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker, getExercise, SIDE_SWITCH_MS } from "../src/index.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const LEFT = [11, 23, 25, 27, 13], RIGHT = [12, 24, 26, 28, 14];
function withVis(f: PoseFrame, l: number, r: number): PoseFrame {
  const image = f.image.map((p, i) => (LEFT.includes(i) ? { ...p, visibility: l } : RIGHT.includes(i) ? { ...p, visibility: r } : p));
  return { ...f, image };
}
// Right knee reads a very different angle from the left: which leg is measured is visible in the metric.
function frame(t: number, l: number, r: number, flex = 80): PoseFrame {
  const f = withVis(makeFrame(t, { kneeFlex: flex, turn: 60 }), l, r);
  const world = [...f.world];
  world[28] = { ...world[28]!, y: world[28]!.y + 0.2 }; // distort the right ankle (world) -> different right knee angle
  return { ...f, world };
}
const def = getExercise("sit-to-stand")!;
const measured = (tr: ExerciseTracker, f: PoseFrame) => { tr.update(f); return (tr as unknown as { sideFor(m: unknown, f: PoseFrame): string }).sideFor((tr as unknown as { machines: unknown[] }).machines[0], f); };

test("flickering near/far visibility: without continuity the measured side flips every frame; with it, it stays", () => {
  const off = new ExerciseTracker(def), on = new ExerciseTracker(def, { sideContinuity: true });
  const a: string[] = [], b: string[] = [];
  for (let k = 0; k < 40; k++) {
    const f = frame(k * 33, k % 2 ? 0.86 : 0.84, k % 2 ? 0.84 : 0.86);
    a.push(measured(off, f)); b.push(measured(on, f));
  }
  assert.ok(new Set(a).size === 2, "control flips");
  assert.equal(new Set(b).size, 1, "continuity holds one side");
});

test("a clear, persistent change switches the side after SIDE_SWITCH_MS, outside a rep", () => {
  const tr = new ExerciseTracker(def, { sideContinuity: true });
  for (let k = 0; k < 10; k++) assert.equal(measured(tr, frame(k * 33, 0.95, 0.6)), "left");
  let side = "left", t = 330;
  for (; t <= 330 + SIDE_SWITCH_MS + 100; t += 33) side = measured(tr, frame(t, 0.6, 0.95));
  assert.equal(side, "right");
  assert.equal(tr.sideSwitches, 1);
});

test("never switches during a rep", () => {
  const tr = new ExerciseTracker(def, { sideContinuity: true });
  let t = 0;
  for (; t < 1500; t += 33) measured(tr, frame(t, 0.95, 0.6, 80));
  // Stand up (rep active) while the right side becomes clearly more visible for longer than SIDE_SWITCH_MS.
  const sides: string[] = [];
  for (let k = 0; k < 30; k++, t += 33) {
    const flex = 80 - 70 * Math.min(1, k / 15);
    sides.push(measured(tr, frame(t, 0.6, 0.95, flex)));
  }
  const m = (tr as unknown as { machines: { phase: string }[] }).machines[0]!;
  assert.equal(m.phase, "active", "still in the rep");
  assert.ok(sides.every((s) => s === "left"), sides.join(","));
});

test("off by default: unchanged near-side behaviour", () => {
  const tr = new ExerciseTracker(def);
  assert.equal(measured(tr, frame(0, 0.6, 0.95)), "right");
  assert.equal(measured(tr, frame(33, 0.95, 0.6)), "left");
});
