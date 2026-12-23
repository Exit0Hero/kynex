// Criteria: docs/camera-evidence/2026-12-23_manual-fallback-carryover-criteria.md (frozen before implementation).
import assert from "node:assert/strict";
import { test } from "node:test";
import { carryHasWork, carryPosition, mergeCarry, type CameraCarry } from "./manual-carry.ts";
import type { RunOutput } from "../components/ExerciseRun.tsx";

const rep = (set: number, full: boolean, peak = 40) => ({ set, side: null, startMs: 0, endMs: 900, peak, progress: full ? 1 : 0.6, full, heldMs: 0, faults: [], quality: 90 });
const hold = (set: number, completed: boolean) => ({ set, side: null, startMs: 0, endMs: 10000, seconds: 10, completed, best: 30, faults: [], quality: 80 });
function camera(reps: ReturnType<typeof rep>[], holds: ReturnType<typeof hold>[] = [], extra: Partial<RunOutput> = {}): RunOutput {
  return {
    timelineOriginMs: 123,
    summary: { kind: "reps", data: {} as never },
    result: {
      mode: "camera", status: "stopped", setsDone: 0,
      repsFull: reps.filter((r) => r.full).length, repsPartial: reps.filter((r) => !r.full).length,
      holdsDone: holds.filter((h) => h.completed).length, best: 40, quality: 90, reps, holds, faultCounts: {},
      visibleRatio: 0.95, videoOnPhone: true, durationSeconds: 50,
      track: { fps: 15, joints: [0], frames: 1, data: "AAAA" },
      capture: { engine: "experimental", engineVersion: "v", appBuild: "b", trackingLosses: 0, lostSeconds: 0, cameraFallback: null, uncertainAttempts: 1 },
    },
    video: { blob: new Blob(["x"]), outline: [], mirrored: true, segments: [{ blob: new Blob(["x"]) }, { blob: new Blob(["y"]) }] as never },
    ...extra,
  };
}
const manualOnly: RunOutput = { result: { ...camera([]).result, mode: "manual", repsFull: 3, track: null, capture: { engine: null, engineVersion: null, appBuild: "b", trackingLosses: null, lostSeconds: null, cameraFallback: "err" } }, video: null };
const tapped = (n: number, h = 0, alternating = false) => ({ status: "done" as const, repsTapped: n, holdsTapped: h, setsDone: 1, durationSeconds: 30, cameraFallback: "err", alternating });

test("rule 1: camera reps keep their measurements; tapped reps only in the totals and apart", () => {
  const reps = [rep(1, true), rep(1, true), rep(1, true), rep(1, true), rep(1, false)];
  const carry: CameraCarry = { out: camera(reps), setNo: 1, count: 4 };
  const m = mergeCarry(carry, tapped(3), manualOnly);
  assert.equal(m.result.repsFull, 7);
  assert.equal(m.result.repsPartial, 1);
  assert.deepEqual(m.result.reps, reps);
  assert.equal(m.result.mode, "camera");
  assert.equal(m.result.capture?.engine, "experimental");
  assert.equal(m.result.capture?.cameraFallback, "err");
  assert.equal(m.result.capture?.manualReps, 3);
  assert.equal(m.result.capture?.uncertainAttempts, 1);
  assert.equal(m.summary, null, "the camera-only summary is not shown as the whole exercise");
});

test("rule 2: holds", () => {
  const m = mergeCarry({ out: camera([], [hold(1, true)]), setNo: 2, count: 0 }, tapped(0, 1), manualOnly);
  assert.equal(m.result.holdsDone, 2);
  assert.equal(m.result.holds.length, 1);
  assert.equal(m.result.capture?.manualHolds, 1);
});

test("rule 3: nothing from the camera -> today's manual result", () => {
  const empty = camera([], [], { video: null });
  empty.result.track = null;
  empty.result.videoOnPhone = false;
  assert.equal(carryHasWork(empty), false);
  assert.equal(mergeCarry({ out: empty, setNo: 1, count: 0 }, tapped(3), manualOnly), manualOnly);
});

test("rule 4: tapping resumes at the camera's set and count; a completed set moves on; alternating counts pairs", () => {
  const out = camera([rep(1, true), rep(1, true), rep(2, true), rep(2, false), rep(2, true)]);
  assert.deepEqual(carryPosition(out, 2, 10, false), { setNo: 2, count: 2 });
  assert.deepEqual(carryPosition(out, 1, 2, false), { setNo: 2, count: 0 });
  assert.deepEqual(carryPosition(out, 2, 10, true), { setNo: 2, count: 1 });
  assert.deepEqual(carryPosition(camera([]), 0, 10, false), { setNo: 1, count: 0 });
});

test("rule 5/6: video pieces and track carried; durations add; alternating taps count both sides", () => {
  const out = camera([rep(1, true), rep(1, true)]);
  const m = mergeCarry({ out, setNo: 1, count: 1 }, tapped(4, 0, true), manualOnly);
  assert.equal(m.video, out.video);
  assert.equal(m.result.track, out.result.track);
  assert.equal(m.result.durationSeconds, 80);
  assert.equal(m.result.repsFull, 2 + 8);
  assert.equal(m.result.capture?.manualReps, 8);
  assert.equal(m.timelineOriginMs, 123);
});
