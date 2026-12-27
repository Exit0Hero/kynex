// Calf raises: where the engine's cm reading loses height (27 Dec 2026, owner item 2: "11–18 % underestimate").
// Replays a phone run through the patient pipeline (as replay-diag.ts) and, for each counted raise, rebuilds the reading
// step by step from the unsmoothed landmarks:
//   engine     = the reported peak (cm)
//   A peak     = engine reference -> highest unsmoothed ankle in the raise, scale at that frame   (engine -> A: peak smoothing)
//   B standing = standing level just before the raise (median unsmoothed ankle, 1 s before the movement) -> same peak
//                (A -> B: reference set above the real standing level)
//   C scale    = B with the scale measured while standing                                         (B -> C: scale change)
//   node bench/camera/audit/calf-gap.ts <diag.json.gz> <run>
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { START_FOOT_ROOM } from "../../../lib/motion-experimental/src/framing.ts";
import { imgToCm, img, nearSide } from "../../../lib/motion-experimental/src/geometry.ts";
import { LM } from "../../../lib/motion-experimental/src/landmarks.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts";
import { ReacquisitionReadiness } from "../../../artifacts/web/src/lib/camera-continuity.ts";

const [file, runArg] = process.argv.slice(2) as [string, string];
const d = JSON.parse(gunzipSync(readFileSync(file)).toString());
const run = d.runs[Number(runArg)];
const def = getExercise("calf-raise")!;
const extra = process.env.OPTS ? JSON.parse(process.env.OPTS) : {};
const tracker = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true, ...extra } as never);
const subject = new SubjectContinuity({ multiple: "continuity" } as never), integrity = new PoseIntegrity();
const smoother = new PoseSmoother({ keepUnsmoothed: true } as never), readiness = new ReacquisitionReadiness(false);
const baseAt: { t: number; side: string; base: number }[] = [];
const P = ExerciseTracker.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
const origClose = P.closeRep!;
P.closeRep = function (this: { baseline: Map<string, number> }, m: { side: string }, t: number, ...rest: unknown[]) {
  baseAt.push({ t, side: m.side, base: this.baseline.get(m.side) ?? NaN });
  return origClose.call(this, m, t, ...rest);
};
const raw: { t: number; f: PoseFrame }[] = [];
for (const fr of run.frames as { start: number; pf?: number[] | null }[]) {
  const f0 = fr.pf ? unpackDiagFrame(fr.pf) : null;
  if (f0) raw.push({ t: f0.t, f: f0 });
  const sel = subject.select(f0 ? [f0] : []);
  if (!sel) { tracker.miss(); continue; }
  if (subject.needsReadiness) readiness.require();
  if (readiness.pending) { integrity.reset(); smoother.reset(); }
  tracker.update(readiness.deliver(smoother.apply(integrity.apply(sel))) as PoseFrame);
}
const res = tracker.finish();
const med = (a: number[]) => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]!; };
const t0 = raw[0]!.t;
const rows: number[][] = [];
for (const r of res.reps) {
  if (!r.full) continue;
  const side = (r.side ?? "") as string;
  const b = baseAt.find((x) => Math.abs(x.t - r.endMs) < 1500 && (side === "" || x.side === side)) ?? baseAt.find((x) => Math.abs(x.t - r.endMs) < 1500);
  const inR0 = raw.filter((x) => x.t >= r.startMs && x.t <= r.endMs);
  if (!inR0.length) continue;
  // The metric reads the near side of each frame (sideFor -> nearSide for a side-view exercise).
  const s = nearSide(inR0[inR0.length >> 1]!.f);
  const A = LM[`${s}Ankle`];
  const inR = raw.filter((x) => x.t >= r.startMs && x.t <= r.endMs);
  const pre = raw.filter((x) => x.t >= r.startMs - 1000 && x.t < r.startMs);
  if (!inR.length || !pre.length || !b) continue;
  const pk = inR.reduce((p, q) => (img(q.f, A).y < img(p.f, A).y ? q : p));
  const stand = med(pre.map((x) => img(x.f, A).y));
  const preScale = med(pre.map((x) => imgToCm(x.f, 1)));
  const a = imgToCm(pk.f, b.base - img(pk.f, A).y);
  const bb = imgToCm(pk.f, stand - img(pk.f, A).y);
  const c = (stand - img(pk.f, A).y) * preScale;
  rows.push([r.peak, a, bb, c]);
  if (process.env.EACH) console.log(`${((r.startMs - t0) / 1000).toFixed(1)}s engine ${r.peak.toFixed(2)} | A ${a.toFixed(2)} | B ${bb.toFixed(2)} | C ${c.toFixed(2)} | reference ${((b.base - stand) * preScale).toFixed(2)} cm above standing`);
}
const mean = (k: number) => rows.reduce((p, q) => p + q[k]!, 0) / rows.length;
const [e, a, b, c] = [0, 1, 2, 3].map(mean) as [number, number, number, number];
console.log(`${rows.length} counted raises, means: engine ${e.toFixed(2)} cm | A unsmoothed peak ${a.toFixed(2)} (${((e / a - 1) * 100).toFixed(1)} %) | B from standing level ${b.toFixed(2)} (${((a / b - 1) * 100).toFixed(1)} %) | C standing scale ${c.toFixed(2)} (${((b / c - 1) * 100).toFixed(1)} %) | engine vs C ${((e / c - 1) * 100).toFixed(1)} %`);
