import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
const E = process.argv[2], OUT = process.argv[3];
const { EXERCISES } = await import(`file:///${E}/src/exercises/index.ts`);
const { PoseSmoother } = await import(`file:///${E}/src/filters.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/src/replay.ts`);
const { ExerciseTracker, framingFor } = await import(`file:///${E}/src/tracker.ts`);
const runs = JSON.parse(gunzipSync(readFileSync("D:/dev/kynex-fixtures/phone-2026-12-11/diag.json.gz")).toString()).runs;
const out: Record<string, any> = {};
const defs = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as any[];
for (const [ri, r] of runs.entries()) {
  const flips = r.events.filter((e:any) => e.kind === "counting").map((e:any) => ({ t: e.t, on: e.value === true }));
  const on = (t:number) => flips.reduce((o:boolean, x:any) => (x.t <= t ? x.on : o), false);
  const sm = new PoseSmoother(); const frames:any[] = [];
  for (const f of r.frames) { if (!f.pf) continue; frames.push(sm.apply(unpackDiagFrame(f.pf))); }
  for (const def of defs) { if (def.id === "calf-raise") continue;
    for (const mode of ["window-app", "all-app", "all-plain"]) {
      const tr = new ExerciseTracker(def, mode.endsWith("app") ? { placement: true, framing: framingFor(def) } : {});
      const hE = createHash("sha256"), hS = createHash("sha256"); let nE = 0, nF = 0;
      for (const fr of frames) { if (mode === "window-app" && !on(fr.t)) continue; nF++;
        for (const e of tr.update(fr)) { nE++; hE.update(JSON.stringify(e) + "\n"); }
        hS.update(JSON.stringify(tr.snapshot()) + "\n"); }
      const res = tr.finish();
      out[`run${ri}|${def.id}|${mode}`] = { frames: nF, events: nE, ev: hE.digest("hex").slice(0, 16), snap: hS.digest("hex").slice(0, 16), fin: createHash("sha256").update(JSON.stringify(res)).digest("hex").slice(0, 16), reps: res.reps.filter((x:any)=>x.full).length, partial: res.reps.filter((x:any)=>!x.full).length, unc: (res.uncertain??[]).map((x:any)=>x.uncertainReason), repEnds: res.reps.map((x:any)=>Math.round(x.endMs)) };
    } }
}
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log("combos", Object.keys(out).length, "defs", defs.length);
