// Counts today and with one option.  node compare.ts <exercise> <option> <file.foot.json ...>   prints: clip, today counted/partial/uncertain, then the same with the option, then end times
import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import { resetDisplay } from "../../../artifacts/web/src/lib/camera-continuity.ts"; import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts"; import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts"; import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts"; import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
const [ex, opt, ...files] = process.argv.slice(2) as string[], def = getExercise(ex!)!;
function run(rows: any[], extra: object) {
  const subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true }); let prev: any = null; const why: string[] = [];
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, startFootRoom: 0.9, ...(process.env.FEET ? { startFootRoom: undefined } : {}), ...extra });
  for (const r of rows) {
    let raw = r.pf ? (subject.select([unpackDiagFrame(r.pf)] as never) as any) : null; if (!raw || subject.held) { tr.miss(); continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true }; if (raw.reacquired) bad.reset(); if (resetDisplay(prev, raw, raw.reacquired)) sm.reset(); prev = { t: raw.t, aspect: raw.aspect };
    for (const e of tr.update(sm.apply(bad.apply(raw)) as any) as any[]) if (e.type === "uncertain") why.push(`${(e.rep.startMs / 1000).toFixed(1)} ${e.reason}`);
  }
  const s = tr.finish(); return { full: s.reps.filter((r) => r.full), part: s.reps.filter((r) => !r.full).length, why };
}
for (const f of files) {
  const b0 = readFileSync(f), j = JSON.parse((f.endsWith(".gz") ? gunzipSync(b0) : b0).toString()), runs = j.runs ?? (j.run ? [j.run] : null), rows = Array.isArray(j) ? j : runs ? runs[Number(process.env.RUN ?? runs.length - 1)].frames.map((a: any) => ({ pf: a.pf ?? null })) : j.frames.map((a: any) => Array.isArray(a) ? { pf: a.length > 1 ? a : null } : a), a = run(rows, {}), b = run(rows, { [opt!]: true });
  console.log(`${f.split(/[\\/]/).pop()!.replace(/\..*/, "")}\ttoday ${a.full.length}/${a.part}/${a.why.length}\tnew ${b.full.length}/${b.part}/${b.why.length}\t${b.full.map((r) => (r.startMs / 1000).toFixed(1) + (r.side?.[0] ?? "")).join(" ")}${process.env.WHY ? "\n   " + b.why.join("; ") : ""}`);
}
