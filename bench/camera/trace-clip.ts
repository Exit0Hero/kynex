// DEVELOPMENT ONLY: print a clip's tracker events and the exercise metric over time, through the same patient path as
// eval-videos.ts (SubjectContinuity -> PoseIntegrity -> PoseSmoother -> ExerciseTracker with placement, framing,
// start foot room, reacquisition reset and peak refinement). For diagnosing a miss.
// usage: node bench/camera/trace-clip.ts <exercise id> <clip.pf.json.gz> [print the metric every Nth frame, default 3]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor, headFramingEligible, type TrackerEvent } from "../../lib/motion-experimental/src/tracker.ts";
// HEAD_FRAMING=1 (23 Dec 2026 investigation): neck exercises use head-and-shoulders framing and anchoring.
const HEAD = process.env.HEAD_FRAMING === "1";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { resetDisplay, type Stamp } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
const [ex, path, nth = "3"] = process.argv.slice(2);
const def = getExercise(ex ?? "");
if (!def || !path) throw new Error("usage: trace-clip.ts <exercise> <clip.pf.json.gz> [nth]");
const j = JSON.parse(gunzipSync(readFileSync(path)).toString()) as { frames: number[][]; extra?: Record<string, number[][]> };
const head = HEAD && headFramingEligible(def);
const subject = new SubjectContinuity({ multiple: "continuity", anchor: head ? "head-shoulders" : "torso" }), integrity = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true } as never);
const tr = new ExerciseTracker(def, { placement: true, resetCycleOnReacquisition: true, framing: head ? "head" : framingFor(def), startFootRoom: process.env.FOOT_ROOM ? Number(process.env.FOOT_ROOM) : START_FOOT_ROOM, peakRefinement: true } as never);
const N = Number(nth), metric = (def as any).metric;
let previous: Stamp | null = null;
const fmt = (e: TrackerEvent) => {
  const x = e as any, r = x.rep ? ` ${x.rep.startMs}-${x.rep.endMs} (${x.rep.endMs - x.rep.startMs} ms) peak ${Math.round(x.rep.peak ?? NaN)}` : "";
  return `EVENT ${e.type}${x.reason ? " " + x.reason : ""}${x.issue ? " " + JSON.stringify(x.issue) : ""}${"ok" in x ? " ok=" + x.ok : ""}${r}`;
};
for (const [fi, a] of j.frames.entries()) {
  if (a.length <= 1) { subject.select([]); tr.miss(); continue; }
  const chosen = subject.select([unpackDiagFrame(a), ...(j.extra?.[fi] ?? []).map((e) => unpackDiagFrame(e))]);
  if (!chosen) { tr.miss(); console.log(`${(a[0]! / 1000).toFixed(2)}s withheld`); continue; }
  let raw = subject.needsReadiness ? { ...chosen, reacquired: true } : chosen;
  if (raw.reacquired) integrity.reset();
  if (resetDisplay(previous, raw, raw.reacquired)) sm.reset();
  previous = { t: raw.t, aspect: raw.aspect };
  raw = integrity.apply(raw);
  const fr = sm.apply(raw);
  for (const e of tr.update(fr)) console.log(`${(fr.t / 1000).toFixed(2)}s ${fmt(e)}`);
  if (fi % N === 0 && metric?.compute) {
    const v = (["left", "right"] as const).map((s) => { try { return metric.compute(fr, s, {}); } catch { return null; } });
    console.log(`${(fr.t / 1000).toFixed(2)}s metric L ${v[0]?.toFixed?.(1) ?? "-"} R ${v[1]?.toFixed?.(1) ?? "-"}`);
  }
}
const res = tr.finish() as any;
console.log("reps", res.reps.map((x: any) => `${x.startMs}-${x.endMs} ${x.full ? "full" : "partial"} peak ${Math.round(x.peak)}`).join(" | "));
