/**
 * Phase 3 (item 8, CAMERA_ROADMAP.md): offline replay of saved model output through the experimental engine, wired as
 * the app wires it: model frame -> PoseSmoother -> ExerciseTracker (placement on, framing per exercise). Frames without
 * a pose are skipped (the app never gives the tracker an empty frame).
 *
 * Two inputs are read:
 * - kynex-replay-v1 landmark logs (research pose runner): `{ format, aspect, frames: [{ t, poses: [{ i, w }] }] }`;
 * - MR5 diagnostic frames (`pf`, packed by artifacts/web/src/lib/camera-diag.ts).
 * Replay output is engine behaviour on a recording. It is not accuracy: no ground truth is involved.
 */
import { PoseSmoother } from "./filters.ts";
import { ExerciseTracker, framingFor, type SessionResult, type TrackerEvent, type TrackerOptions } from "./tracker.ts";
import type { ExerciseDefinition, Point3 as Landmark, PoseFrame } from "./types.ts";

export interface ReplayLogV1 {
  format: "kynex-replay-v1";
  aspect?: number;
  frames: { t: number; poses: { i: number[][]; w: number[][] }[] }[];
}

/** One frame per log frame; null where the model found no person. The first pose is used (numPoses 1). */
export function framesFromReplayLog(log: ReplayLogV1): (PoseFrame | null)[] {
  if (log.format !== "kynex-replay-v1") throw new Error("not a kynex-replay-v1 log");
  const aspect = log.aspect ?? 4 / 3;
  return log.frames.map((fr) => {
    const p = fr.poses[0];
    if (!p) return null;
    const image: Landmark[] = p.i.map(([x, y, z, v, pr]) => ({ x: x!, y: y!, z: z ?? 0, visibility: v ?? 1, ...(pr !== undefined ? { presence: pr } : {}) }));
    const world: Landmark[] = p.w.map(([x, y, z], k) => ({ x: x!, y: y!, z: z!, visibility: image[k]?.visibility ?? 1 }));
    return { t: fr.t, aspect, image, world };
  });
}

/** MR5 packed frame: [t, aspect, 33 x (x, y, z, visibility, presence | -1), 33 x (x, y, z, visibility)]. */
export function unpackDiagFrame(a: number[]): PoseFrame {
  const image: Landmark[] = [];
  const world: Landmark[] = [];
  let i = 2;
  for (let k = 0; k < 33; k++, i += 5) {
    const pr = a[i + 4]!;
    image.push({ x: a[i]!, y: a[i + 1]!, z: a[i + 2]!, visibility: a[i + 3]!, ...(pr >= 0 ? { presence: pr } : {}) });
  }
  for (let k = 0; k < 33; k++, i += 4) world.push({ x: a[i]!, y: a[i + 1]!, z: a[i + 2]!, visibility: a[i + 3]! });
  return { t: a[0]!, aspect: a[1]!, image, world };
}

export interface ReplayResult {
  events: (TrackerEvent & { at: number })[];
  result: SessionResult;
  /** Frames given to the tracker. */
  fed: number;
  /** Phase 4 UN: stationary segments the tracker found. */
  stationary: ReturnType<ExerciseTracker["stationarySegments"]>;
}

/** Replays frames (null = no pose) as the app does. `smooth: false` feeds raw model output (diagnosis only). */
export function replay(
  def: ExerciseDefinition,
  frames: Iterable<PoseFrame | null>,
  opts: { tracker?: TrackerOptions; smooth?: boolean } = {},
): ReplayResult {
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), ...opts.tracker });
  const sm = new PoseSmoother();
  const events: (TrackerEvent & { at: number })[] = [];
  let fed = 0;
  for (const raw of frames) {
    if (!raw) continue;
    const f = opts.smooth === false ? raw : sm.apply(raw);
    fed++;
    for (const e of tr.update(f)) events.push({ ...e, at: f.t });
  }
  return { events, result: tr.finish(), fed, stationary: tr.stationarySegments() };
}
