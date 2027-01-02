// What do the start and camera-angle rules cost in saved phone sessions? 2 Jan 2027, diagnosis only; changes no setting.
//   node bench/camera/start-cost.ts <config.json>     (same config as movement-audit.ts; also takes "extra": [{ id, file, run, exercise }])
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { resetDisplay } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import { cycles, rawSignal } from "./movement-audit.ts";

const MIN: Record<string, number> = { squat: 0.2, "forward-lunge": 0.2, "calf-raise": 0.04, "shoulder-flexion": 0.5, "shoulder-abduction": 0.5 };
const cfg = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { phone: { file: string; run: number; exercise: string }[]; extra?: { file: string; run: number; exercise: string }[] };
console.log("| Session | Exercise | Length s | Started at s | Waiting: feet too low only s | body part missing s | other s | Wrong angle s | No person s | Movements in the points while not started or wrong angle |\n|---|---|---|---|---|---|---|---|---|---|");
const sum = [0, 0, 0, 0, 0, 0]; let n = 0, lost = 0; const starts: number[] = [];
for (const p of [...cfg.phone, ...(cfg.extra ?? [])]) {
  const raws = JSON.parse(gunzipSync(readFileSync(p.file)).toString()).runs[p.run].frames as { start: number; pf?: number[] | null }[], def = getExercise(p.exercise);
  if (!def || !raws?.length) { console.log(`| ${p.file.split("/").at(-1)} run ${p.run} | ${p.exercise} | not readable |`); continue; }
  const subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, startFootRoom: 0.9 });
  let prev: { t: number; aspect?: number } | null = null, at: number | null = null, last = raws[0]!.start; const t0 = last, s = [0, 0, 0, 0, 0], blocked: any[] = [], good: any[] = [];
  for (const f of raws) {
    const dt = Math.min(500, f.start - last) / 1000; last = f.start;
    let raw = f.pf ? subject.select([unpackDiagFrame(f.pf)] as never) as any : null;
    if (!raw || subject.held) { tr.miss(); s[4]! += dt; continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true };
    if (raw.reacquired) bad.reset();
    if (resetDisplay(prev as never, raw, raw.reacquired)) sm.reset();
    prev = { t: raw.t, aspect: raw.aspect };
    for (const e of tr.update(sm.apply(bad.apply(raw))) as any[]) if (e.type === "placement" && e.ok) at ??= (f.start - t0) / 1000;
    const snap = tr.snapshot() as any, st = snap.status;
    if (st === "placing") { const i = snap.framing; s[i?.room ? 0 : i ? 1 : 2]! += dt; blocked.push(raw); } else if (st === "wrong-view") { s[3]! += dt; blocked.push(raw); } else good.push(raw);
  }
  // movements are judged on the whole session's own range, then those whose middle falls in refused time are counted
  const all = [...blocked, ...good].sort((a, b) => a.t - b.t), times = new Set(blocked.map((b) => b.t)), c = cycles(rawSignal(p.exercise, all), MIN[p.exercise] ?? 0.2);
  const inBlocked = c.at.filter((t) => { const near = all.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)); return times.has(near.t); }).length;
  n++; lost += inBlocked; if (at !== null) starts.push(at); s.forEach((x, i) => (sum[i]! += x)); sum[5]! += (last - t0) / 1000;
  console.log(`| ${p.file.split("/").at(-1)!.replace(/\.json\.gz$/, "").replace("kynex-camera-diag-", "")} run ${p.run} | ${p.exercise} | ${((last - t0) / 1000).toFixed(0)} | ${at === null ? "never" : at.toFixed(1)} | ${s.map((x) => x.toFixed(1)).join(" | ")} | ${inBlocked} of ${c.count} |`);
}
starts.sort((a, b) => a - b);
console.log(`\n${n} sessions, ${starts.length} started; start time middle ${starts[starts.length >> 1]?.toFixed(1)} s, longest ${starts.at(-1)?.toFixed(1)} s. Seconds of ${sum[5]!.toFixed(0)}: feet too low ${sum[0]!.toFixed(0)}, part missing ${sum[1]!.toFixed(0)}, other ${sum[2]!.toFixed(0)}, wrong angle ${sum[3]!.toFixed(0)}, no person ${sum[4]!.toFixed(0)}. Movements in refused time: ${lost}.`);
