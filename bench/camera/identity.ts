// Replay identity check on the committed development landmarks (bench/camera/inputs/*.pf.json.gz).
//
// Same method as docs/dev-notes/2026-12-13/scripts/analysis/ident2.mts (the 288-replay check), which reads a private
// phone recording that is not in git. This variant needs no private data, so any machine (and CI) can run it:
// every input x every exercise x two modes ("app" = placement + framing as in ExerciseRun, "plain" = no options).
// Each combination records hashes of the event stream, every snapshot and the final result.
// Run it on the base and on a change, then compare: identical hashes = no behaviour change on these inputs.
//
//   node bench/camera/identity.ts <engine dir, e.g. lib/motion-experimental> <out.json> [compare-with.json]
//
// The inputs are Google tfjs-models sample clips (development only, no ground truth). Identity is evidence that a
// change is inert on these clips, not that it is correct.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const [engineArg, outArg, compareArg] = process.argv.slice(2);
if (!engineArg || !outArg) {
  console.error("usage: node bench/camera/identity.ts <engine dir> <out.json> [compare-with.json]");
  process.exit(2);
}
const E = resolve(engineArg);
const load = (p: string) => import(pathToFileURL(join(E, "src", p)).href);
const { EXERCISES } = await load("exercises/index.ts");
const { PoseSmoother } = await load("filters.ts");
// The landmark decoder is a file-format helper, not engine behaviour; the original engine has none, so fall back to the
// experimental package's (as bench/camera/replay.ts does).
const { unpackDiagFrame } = await load("replay.ts").catch(() => import("../../lib/motion-experimental/src/replay.ts"));
const { ExerciseTracker, framingFor } = await load("tracker.ts");

const inputsDir = join(import.meta.dirname, "inputs");
const inputs = readdirSync(inputsDir).filter((f) => f.endsWith(".pf.json.gz")).sort();
const defs = (Array.isArray(EXERCISES) ? EXERCISES : Object.values(EXERCISES)) as any[];
const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const out: Record<string, unknown> = {};

for (const file of inputs) {
  const j = JSON.parse(gunzipSync(readFileSync(join(inputsDir, file))).toString());
  const fps = j.fps || 15;
  const sm = new PoseSmoother();
  const frames: any[] = [];
  j.frames.forEach((a: number[], i: number) => {
    if (a.length <= 1) return;
    const f = unpackDiagFrame(a);
    // Inputs may carry no timestamps; space frames at the clip's frame rate.
    if (!Number.isFinite(f.t) || (i > 0 && f.t === 0)) f.t = Math.round((i * 1000) / fps);
    frames.push(sm.apply(f));
  });
  for (const def of defs) {
    for (const mode of ["app", "plain"]) {
      const tr = new ExerciseTracker(def, mode === "app" ? { placement: true, framing: framingFor(def) } : {});
      const hE = createHash("sha256"), hS = createHash("sha256");
      let nE = 0;
      for (const fr of frames) {
        for (const e of tr.update(fr)) { nE++; hE.update(JSON.stringify(e) + "\n"); }
        hS.update(JSON.stringify(tr.snapshot()) + "\n");
      }
      const res = tr.finish();
      out[`${file.replace(".pf.json.gz", "")}|${def.id}|${mode}`] = {
        frames: frames.length, events: nE,
        ev: hE.digest("hex").slice(0, 16), snap: hS.digest("hex").slice(0, 16), fin: h(JSON.stringify(res)),
        full: res.reps.filter((x: any) => x.full).length, partial: res.reps.filter((x: any) => !x.full).length,
        uncertain: (res.uncertain ?? []).length,
      };
    }
  }
}
writeFileSync(outArg, JSON.stringify(out, null, 1));
const keys = Object.keys(out);
console.log(`replays ${keys.length} (inputs ${inputs.length} x exercises ${defs.length} x modes 2)`);
if (compareArg) {
  const base = JSON.parse(readFileSync(compareArg, "utf8")) as Record<string, any>;
  const all = new Set([...Object.keys(base), ...keys]);
  const changed: string[] = [];
  for (const k of all) {
    const a = base[k], b = (out as any)[k];
    if (!a || !b || a.ev !== b.ev || a.snap !== b.snap || a.fin !== b.fin) changed.push(k);
  }
  console.log(`identical ${all.size - changed.length} / ${all.size}; changed ${changed.length}`);
  for (const k of changed) {
    const a = base[k], b = (out as any)[k];
    console.log(`  ${k}: full ${a?.full}->${b?.full}, partial ${a?.partial}->${b?.partial}, uncertain ${a?.uncertain}->${b?.uncertain}, events ${a?.events}->${b?.events}`);
  }
  if (changed.length) process.exitCode = 1;
}
