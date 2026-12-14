/** Start-only foot room (12 Dec 2026, owner-approved 0.90). Frozen before the tracker change. Synthetic ankles at 0.93. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { footRoomIssue, framingText, START_FOOT_ROOM } from "../src/framing.ts";
import { LM } from "../src/landmarks.ts";
import { ExerciseTracker, type TrackerEvent } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { run, wave } from "./synthetic.ts";

const move = (f: PoseFrame, dy: number): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, y: p.y + dy })) });
const squats = (ms: number) => run(ms, (t) => ({ kneeFlex: wave(t % 2000, 0, 90, 2000) }), 30);
function feed(id: string, frames: PoseFrame[], room?: number, framing: "full" | "upper" = "full") {
  const tr = new ExerciseTracker(getExercise(id)!, { placement: true, framing, ...(room !== undefined ? { startFootRoom: room } : {}) });
  const events: TrackerEvent[] = [];
  for (const f of frames) events.push(...tr.update(f));
  return { events, result: tr.finish() };
}
const placed = (ev: TrackerEvent[]) => ev.filter((e) => e.type === "placement").map((e) => (e as { ok: boolean }).ok);

test("FR1: feet too near the bottom (0.93 > 0.90): no start, guidance names the room problem", () => {
  const { events, result } = feed("squat", squats(8000), START_FOOT_ROOM);
  assert.deepEqual(placed(events), []);
  assert.equal(result.reps.length, 0);
  const fr = events.find((e) => e.type === "framing") as { issue: { room?: boolean } } | undefined;
  assert.equal(fr?.issue.room, true);
});

test("FR2: feet with room (0.88): starts and counts", () => {
  const { events, result } = feed("squat", squats(10000).map((f) => move(f, -0.05)), START_FOOT_ROOM);
  assert.deepEqual(placed(events), [true]);
  assert.ok(result.reps.filter((r) => r.full).length >= 3);
});

test("FR3: once started, feet moving below 0.90 (but inside the box) never pause the set", () => {
  const frames = squats(12000).map((f) => move(f, f.t < 3000 ? -0.05 : +0.02)); // 0.88 at start, 0.95 later
  const { events, result } = feed("squat", frames, START_FOOT_ROOM);
  assert.deepEqual(placed(events), [true]);
  assert.ok(result.reps.filter((r) => r.full).length >= 3);
});

test("FR4: without the option behaviour is unchanged (0.93 starts)", () => {
  assert.deepEqual(placed(feed("squat", squats(8000)).events), [true]);
});

test("FR5: exercises that do not count with the ankles are never held back", () => {
  const def = getExercise("shoulder-flexion")!;
  const f = move(squats(100)[0]!, 0.05); // ankles 0.98
  assert.equal(footRoomIssue(f, [LM.leftShoulder, LM.leftElbow, LM.leftWrist], START_FOOT_ROOM, def.view), null);
});

test("FR6: guidance asks to step back or lower the phone", () => {
  const text = framingText({ missing: [LM.leftAnkle], edges: ["bottom"], view: "side", room: true });
  assert.match(text.en, /Step back/);
});
