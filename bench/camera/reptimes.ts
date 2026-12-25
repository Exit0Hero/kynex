// DEVELOPMENT ONLY: list the reps a clip produces (start, end, full, peak) with the patient defaults.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
const [ex, p] = process.argv.slice(2);
const def: any = getExercise(ex!);
const sm = new PoseSmoother({ keepUnsmoothed: true });
const tr: any = new ExerciseTracker(def, { placement: true, framing: framingFor(def), peakRefinement: true } as never);
const frames = JSON.parse(gunzipSync(readFileSync(p!)).toString()).frames;
for (const a of frames) if (a.length > 1) tr.update(sm.apply(unpackDiagFrame(a)));
const r = tr.finish();
console.log(r.reps.map((x: any) => `${x.startMs}-${x.endMs} ${x.full ? "full" : "partial"} peak ${Math.round(x.peak)}`).join("\n"));
console.log("uncertain", JSON.stringify(r.uncertain ?? []).slice(0, 300));
