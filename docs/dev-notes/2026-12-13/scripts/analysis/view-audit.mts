// Audit: reps/partials completed within 150 ms of a view-OK event that ended a wrong-view period (rep finished across an
// unobserved gap). Sources: cached internet videos (their exercise) + the 11 Dec phone fixture (all 25 exercises).
import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
const E = "D:/dev/kynex-wt/integrated/lib/motion-experimental/src";
const { EXERCISES } = await import(`file:///${E}/exercises/index.ts`); const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`); const { ExerciseTracker, framingFor } = await import(`file:///${E}/tracker.ts`);
const defs = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as any[];
function run(def: any, frames: number[][]) {
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def) }); const sm = new PoseSmoother();
  let viewOkT = -1e9, wrongSeen = false, reps = 0, across = 0, viewFlips = 0, turns: number[] = [];
  for (const pf of frames) { if (pf.length < 3) continue;
    for (const e of tr.update(sm.apply(unpackDiagFrame(pf)))) {
      if (e.type === "view") { viewFlips++; if ((e as any).ok && wrongSeen) viewOkT = pf[0]!; if (!(e as any).ok) wrongSeen = true; }
      if (e.type === "rep" || e.type === "partial") { reps++; if (pf[0]! - viewOkT <= 150) across++; }
    }
    const t = (tr as any).turn; if (typeof t === "number") turns.push(t);
  }
  const s = turns.sort((a, b) => a - b); const spread = s.length ? s[Math.floor(0.9 * (s.length - 1))]! - s[Math.floor(0.1 * (s.length - 1))]! : 0;
  return { reps, across, viewFlips, spread: Math.round(spread) };
}
const agg: Record<string, { reps: number; across: number; flips: number; maxSpread: number; runs: number }> = {};
const add = (id: string, r: ReturnType<typeof run>) => { const a = (agg[id] ??= { reps: 0, across: 0, flips: 0, maxSpread: 0, runs: 0 }); a.reps += r.reps; a.across += r.across; a.flips += r.viewFlips; a.maxSpread = Math.max(a.maxSpread, r.spread); a.runs++; };
const IDS = ["squat","forward-lunge","calf-raise","single-leg-stance","glute-bridge","neck-rotation","neck-side-bend","chin-tuck","shoulder-flexion","shoulder-abduction","elbow-flexion","shoulder-shrug","forward-bend","side-bend","trunk-rotation"];
const PD = "D:/dev/kynex-fixtures/phone-2026-12-12-physical/"; const { readdirSync } = await import("node:fs");
const files = readdirSync(PD).filter((f) => f.startsWith("session-")).sort((a, b) => Number(a.match(/run(\d+)/)![1]) - Number(b.match(/run(\d+)/)![1]));
files.forEach((f, i) => { const def = defs.find((x) => x.id === IDS[i]); const fr = JSON.parse(readFileSync(PD + f, "utf8")).run.frames.filter((x: any) => x.pf).map((x: any) => x.pf); if (def) add(def.id, run(def, fr)); });
const ix = JSON.parse(readFileSync("D:/dev/kynex-datasets/index.json", "utf8"));
for (const v of Object.values<any>(ix.videos)) { try { const d = JSON.parse(gunzipSync(readFileSync(`D:/dev/kynex-datasets/cache/pf/${v.sha}.pf.json.gz`)).toString()); const def = defs.find((x) => x.id === v.exercise); if (def) add(def.id + "*", run(def, d.frames)); } catch {} }
console.log("exercise | view | runs | reps+partials | completed at view return | view flips | max body-turn spread p10-p90");
for (const [id, a] of Object.entries(agg)) if (true) console.log([id, defs.find((x) => x.id === id.replace("*", ""))?.view, a.runs, a.reps, a.across, a.flips, a.maxSpread].join(" | "));
