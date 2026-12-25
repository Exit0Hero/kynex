// DEVELOPMENT ONLY: per clip, how long the engine's orientation gate rejected the view, and the depth vs image cues.
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import { viewOf } from "../../lib/motion-experimental/src/view.ts";
import { bodyTurn } from "../../lib/motion-experimental/src/geometry.ts";
const [dir, mapPath] = process.argv.slice(2);
const map = new Map(readFileSync(mapPath!, "utf8").trim().split("\n").map((l) => l.split("\t")).map((c) => [c[0]!, c[1]!]));
for (const f of readdirSync(dir!).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
  const id = f.replace(".pf.json.gz", ""), ex = map.get(id); if (!ex) continue;
  const def: any = getExercise(ex); if (!def) continue;
  const sm = new PoseSmoother({ keepUnsmoothed: true });
  const tr: any = new ExerciseTracker(def, { placement: true, framing: framingFor(def), peakRefinement: true } as never);
  let n = 0, wrong = 0, dis = 0; const turns: number[] = [], widths: number[] = [];
  for (const a of JSON.parse(gunzipSync(readFileSync(join(dir!, f))).toString()).frames) {
    if (a.length <= 1) continue; const fr = sm.apply(unpackDiagFrame(a)); tr.update(fr); n++;
    if (tr.wrongView) wrong++;
    const t = bodyTurn(fr), v = viewOf(fr); if (t !== null) turns.push(t);
    if (v.widthRatio !== null) widths.push(Math.acos(Math.max(0, Math.min(1, v.widthRatio / 0.8))) * 57.3);
  }
  const med = (x: number[]) => x.length ? Math.round(x.sort((a, b) => a - b)[x.length >> 1]!) : "-";
  if (wrong) console.log(`${id}\t${ex}\twant ${def.view}\twrongView ${Math.round(100 * wrong / n)}%\tdepth turn med ${med(turns)}\timage turn med ${med(widths)}`);
}
