// What happened to each movement? Prints every engine event, and the measured value each half second.  node trace.ts <file.foot.json> <exercise> [option ...]
import { readFileSync } from "node:fs";
import { resetDisplay } from "../../../artifacts/web/src/lib/camera-continuity.ts"; import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts"; import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts"; import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts"; import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
const [file, ex, ...on] = process.argv.slice(2) as [string, string, ...string[]], def = getExercise(ex)!, subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, ...Object.fromEntries(on.map((k) => [k, true])) }); let prev: any = null, next = 0;
for (const r of JSON.parse(readFileSync(file, "utf8"))) {
  let raw = r.pf ? (subject.select([unpackDiagFrame(r.pf)] as never) as any) : null; if (!raw || subject.held) { tr.miss(); continue; }
  if (subject.needsReadiness) raw = { ...raw, reacquired: true }; if (raw.reacquired) bad.reset(); if (resetDisplay(prev, raw, raw.reacquired)) sm.reset(); prev = { t: raw.t, aspect: raw.aspect };
  const f = sm.apply(bad.apply(raw)) as any, t = (raw.t / 1000).toFixed(1); for (const e of tr.update(f) as any[]) { const { type, ...x } = e; if (type !== "progress") console.log(t, type, JSON.stringify(x).slice(0, 260)); }
  const k = tr as any; if (raw.t >= next) { next = raw.t + 500; console.log(t, `  knee/hip ${["left", "right"].map((s) => def.metric.compute(f, s as never)?.toFixed(0)).join("/")} view ${k.turn?.angle?.toFixed?.(0) ?? JSON.stringify(k.turn)?.slice(0, 120)} wrongView ${k.wrongView} ${k.machines.map((m: any) => `${m.side ?? ""}:${m.phase} p${m.p?.toFixed?.(2)} peak${m.peakP?.toFixed?.(2)}`).join(" ")} vis ${[25, 26, 27, 28].map((i) => f.image[i].visibility.toFixed(1)).join(",")}`); }
}
console.log(JSON.stringify(tr.finish()).slice(0, 2500));
