import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { EXERCISES } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
const defs = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as any[];
let changed = 0, total = 0;
for (const clip of ["squats", "bob", "dance", "still"]) {
  const j = JSON.parse(gunzipSync(readFileSync(`${import.meta.dirname}/../../camera/inputs/${clip}.pf.json.gz`)).toString());
  const fps = j.fps || 15;
  for (const def of defs) {
    const res: string[] = [];
    for (const on of [false, true]) {
      const sm = new PoseSmoother({ keepUnsmoothed: on } as any);
      const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), ...(on ? { peakRefinement: true } : {}) });
      j.frames.forEach((a: number[], i: number) => { if (a.length <= 1) return; const f = unpackDiagFrame(a); if (!Number.isFinite(f.t) || (i > 0 && f.t === 0)) f.t = Math.round(i * 1000 / fps); tr.update(sm.apply(f)); });
      const r = tr.finish() as any; const reps = r.reps ?? [];
      res.push(`full ${reps.filter((x: any) => x.full).length} part ${reps.filter((x: any) => !x.full).length} unc ${(r.uncertain ?? []).length} peaks ${reps.map((x: any) => Math.round(x.peak)).join("/")}`);
    }
    total++; const tot = (x: string) => x.match(/full (\d+) part (\d+) unc (\d+)/)!.slice(1).reduce((a, b) => a + +b, 0); if (tot(res[0]) !== tot(res[1])) console.log("TOTAL CHANGED", clip, def.id);
    if (res[0] !== res[1].replace(/peaks.*/, res[0].match(/peaks.*/)![0]) || res[0] !== res[1]) { changed++; console.log(clip, def.id, "\n  off:", res[0], "\n  on: ", res[1]); }
  }
}
console.log("combos", total, "changed", changed);
