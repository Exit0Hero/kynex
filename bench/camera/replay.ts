// DEVELOPMENT ONLY: replays extracted landmarks (bench/camera/inputs/*.pf.json.gz) through the original or experimental
// motion engine the way the exercise screen does (PoseSmoother, then ExerciseTracker with the placement gate), and
// reports what was counted. RECORDED VIDEO tier, no ground truth beyond what is visible in the clip.
//   node bench/camera/replay.ts <input> <exercise> [original|experimental] [k=v options as JSON]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as original from "../../lib/motion/src/index.ts";
import * as experimental from "../../lib/motion-experimental/src/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

export function loadInput(path: string): { fps: number; frames: (PoseFrame | null)[] } {
  const j = JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as { fps: number; frames: number[][] };
  return { fps: j.fps, frames: j.frames.map((a) => (a.length > 1 ? unpackDiagFrame(a) : null)) };
}

export interface ReplayResult {
  engine: string; exercise: string; frames: number; counted: number; partial: number; reps: { full: boolean; faults: string[]; classification?: string; progress: number }[];
  events: Record<string, number>; status: Record<string, number>;
}

export function replay(path: string, exercise: string, engine: "original" | "experimental" = "experimental", options: Record<string, unknown> = {}): ReplayResult {
  const m = (engine === "experimental" ? experimental : original) as unknown as typeof experimental;
  const def = m.getExercise(exercise);
  if (!def) throw new Error(`no exercise ${exercise}`);
  const { frames } = loadInput(path);
  const smoother = new m.PoseSmoother();
  const tracker = new m.ExerciseTracker(def, { placement: true, framing: m.framingFor(def), ...options } as never);
  const events: Record<string, number> = {}, status: Record<string, number> = {};
  for (const f of frames) {
    if (!f) continue;
    const s = smoother.apply(f);
    if (!s) continue;
    for (const e of tracker.update(s)) events[e.type] = (events[e.type] ?? 0) + 1;
    const st = tracker.snapshot().status;
    status[st] = (status[st] ?? 0) + 1;
  }
  const r = tracker.finish();
  const reps = r.reps.map((x) => ({ full: x.full, faults: x.faults, progress: Math.round(x.progress * 100) / 100, ...((x as { classification?: string }).classification ? { classification: (x as { classification?: string }).classification } : {}) }));
  return { engine, exercise, frames: frames.length, counted: reps.filter((x) => x.full).length, partial: reps.filter((x) => !x.full).length, reps, events, status };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("replay.ts")) {
  const [input, exercise, engine, opts] = process.argv.slice(2);
  if (input && exercise) console.log(JSON.stringify(replay(input, exercise, (engine as "original" | "experimental") ?? "experimental", opts ? JSON.parse(opts) : {})));
}
