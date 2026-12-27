// Temporal accuracy (27 Dec 2026): replays one phone run resampled to other frame rates, with timestamp jitter and
// dropped frames, through the patient pipeline (as replay-diag.ts), and reports each movement's measured hold time and
// decision per frame rate. Resampling interpolates the recorded landmarks linearly between recorded frames: it shows
// what sampling alone does to the same movement path; it cannot add detail the 20 fps recording did not have.
// Reference ("dense") = the same path sampled at 240 fps.
//   node bench/camera/audit/fps-sim.ts <diag.json.gz> <run> <exercise> [trials] [jitter ms] [drop share]
//   OPTS='{"holdInterpolation":true}' adds tracker options (evaluation of candidate fixes).
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { START_FOOT_ROOM } from "../../../lib/motion-experimental/src/framing.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts";
import { ReacquisitionReadiness } from "../../../artifacts/web/src/lib/camera-continuity.ts";

const [file, runArg, exercise, trialsArg = "10", jitterArg = "0", dropArg = "0"] = process.argv.slice(2) as string[];
const d = JSON.parse(gunzipSync(readFileSync(file!)).toString());
const run = d.runs.filter((r: { frames: unknown[] }) => r.frames.length)[Number(runArg)];
const def = getExercise(exercise!)!;
const extra = process.env.OPTS ? JSON.parse(process.env.OPTS) : {};
type Rec = { t: number; f: PoseFrame | null };
const rec: Rec[] = run.frames.map((fr: { start: number; pf?: number[] | null }) => ({ t: fr.start, f: fr.pf ? unpackDiagFrame(fr.pf) : null }));
const lerp = (a: number, b: number, w: number) => a + (b - a) * w;
function at(t: number): PoseFrame | null {
  let lo = 0, hi = rec.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rec[m]!.t <= t) lo = m; else hi = m; }
  const A = rec[lo]!, B = rec[hi]!;
  if (!A.f || !B.f || B.t - A.t > 200) return (t - A.t < B.t - t ? A.f : B.f) ? { ...((t - A.t < B.t - t ? A.f : B.f) as PoseFrame), t } : null;
  const w = B.t === A.t ? 0 : (t - A.t) / (B.t - A.t);
  const mix = (P: PoseFrame["image"], Q: PoseFrame["image"]) => P.map((p, k) => ({ ...p, x: lerp(p.x, Q[k]!.x, w), y: lerp(p.y, Q[k]!.y, w), z: lerp(p.z ?? 0, Q[k]!.z ?? 0, w), visibility: lerp(p.visibility ?? 0, Q[k]!.visibility ?? 0, w) }));
  return { ...A.f, t, image: mix(A.f.image, B.f.image), ...(A.f.world && B.f.world ? { world: mix(A.f.world, B.f.world) } : {}) };
}
let seed = 12345;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
type Move = { start: number; outcome: string; heldMs: number; progress: number };
function simulate(fps: number, phase: number, jitter: number, drop: number): Move[] {
  const tracker = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true, ...extra } as never);
  const subject = new SubjectContinuity({ multiple: "continuity" } as never), integrity = new PoseIntegrity();
  const smoother = new PoseSmoother({ keepUnsmoothed: true } as never), readiness = new ReacquisitionReadiness(false);
  const t0 = rec[0]!.t, t1 = rec.at(-1)!.t, step = 1000 / fps;
  let lastT = -Infinity;
  for (let k = 0; t0 + phase * step + k * step <= t1; k++) {
    if (drop && rand() < drop) continue;
    const tTrue = t0 + phase * step + k * step;
    const tStamp = Math.max(lastT + 1, tTrue + (jitter ? gauss() * jitter : 0)); lastT = tStamp;
    const raw = at(tTrue);
    const f0 = raw ? { ...raw, t: tStamp } : null;
    const sel = subject.select(f0 ? [f0] : []);
    if (!sel) { tracker.miss(); continue; }
    if (subject.needsReadiness) readiness.require();
    if (readiness.pending) { integrity.reset(); smoother.reset(); }
    tracker.update(readiness.deliver(smoother.apply(integrity.apply(sel))) as PoseFrame);
  }
  const r = tracker.finish();
  return [...r.reps.map((x) => ({ start: (x.startMs - t0) / 1000, outcome: x.full ? "counted" : x.progress >= (def.reps?.full ?? 0.85) ? "not held" : "short", heldMs: x.heldMs, progress: x.progress })),
    ...r.uncertain.map((x) => ({ start: (x.startMs - t0) / 1000, outcome: "unconfirmed", heldMs: x.heldMs, progress: x.progress }))].sort((a, b) => a.start - b.start);
}
const trials = Number(trialsArg), jitter = Number(jitterArg), drop = Number(dropArg);
const ref = simulate(240, 0, 0, 0);
console.log(`reference 240 fps: ${ref.map((m) => `${m.start.toFixed(1)}s ${m.outcome} held ${Math.round(m.heldMs)}`).join(" | ")}`);
console.log(`hold needed ${def.reps?.holdMs} ms; trials per rate ${trials}; jitter ${jitter} ms; dropped ${drop * 100} %`);
for (const fps of [10, 15, 20, 24, 30, 60]) {
  const per = ref.map(() => ({ err: [] as number[], dec: {} as Record<string, number>, missing: 0 }));
  let extraMoves = 0;
  for (let k = 0; k < trials; k++) {
    const got = simulate(fps, k / trials, jitter, drop);
    const used = new Set<number>();
    ref.forEach((m, i) => {
      const j = got.findIndex((g, gi) => !used.has(gi) && Math.abs(g.start - m.start) < 0.8);
      if (j < 0) { per[i]!.missing++; return; }
      used.add(j);
      per[i]!.err.push(got[j]!.heldMs - m.heldMs);
      per[i]!.dec[got[j]!.outcome] = (per[i]!.dec[got[j]!.outcome] ?? 0) + 1;
    });
    extraMoves += got.length - used.size;
    if (process.env.SHOW_EXTRA && k === 0) for (const [gi, g] of got.entries()) if (!used.has(gi)) console.log(`  ${fps} fps extra: ${g.start.toFixed(1)}s ${g.outcome} ${Math.round(g.progress * 100)} %`);
  }
  const allErr = per.flatMap((p) => p.err);
  const mean = allErr.reduce((a, b) => a + b, 0) / allErr.length, mae = allErr.reduce((a, b) => a + Math.abs(b), 0) / allErr.length;
  const flips = per.filter((p, i) => (p.dec[ref[i]!.outcome] ?? 0) !== trials).length;
  console.log(`${String(fps).padStart(2)} fps: hold error mean ${mean.toFixed(0)} ms, mean |error| ${mae.toFixed(0)} ms; movements whose decision differs from the reference in any trial: ${flips}/${ref.length}; ` +
    per.map((p, i) => `${ref[i]!.start.toFixed(1)}s ${Object.entries(p.dec).map(([k, v]) => `${k} ${v}`).join("/")}${p.missing ? ` missing ${p.missing}` : ""}`).join(" | ") + (extraMoves ? ` | extra movements ${extraMoves}` : ""));
}
