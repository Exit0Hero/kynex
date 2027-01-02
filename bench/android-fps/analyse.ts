// Scores the one camera-rate experiment against bench/results/2027-01-02-android-30fps/CRITERIA.md. Changes nothing in the app or engine.
//   node bench/android-fps/analyse.ts <counts.tsv | -> <file.json.gz>...
// counts.tsv, one line per set, written before the app's count is seen:  light <tab> part (1-4) <tab> squat|calf-raise <tab> count
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";

interface F { start: number; sensor: number; prepMs: number; modelMs: number; lateMs: number; light: number; pf: number[] | null }
export interface RunData { setting: string; script: string; frames: F[]; sensor: number[][]; heat: number[][]; cues: [number, string][] }
export const q = (a: number[], p: number): number => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };

export function count(exercise: string, frames: F[]): { full: number; other: number } {
  const def = getExercise(exercise)!, subject = new SubjectContinuity({ multiple: "continuity" }), good = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, startFootRoom: 0.9 });
  for (const f of frames) {
    let raw = f.pf ? (subject.select([unpackDiagFrame(f.pf)] as never) as any) : null;
    if (!raw || subject.held) { tr.miss(); continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true };
    if (raw.reacquired) { good.reset(); sm.reset(); }
    tr.update(sm.apply(good.apply(raw)));
  }
  const reps = tr.finish().reps;
  return { full: reps.filter((r) => r.full).length, other: reps.filter((r) => !r.full).length };
}

export function part(r: RunData) {
  const at = (name: string, nth = 0) => r.cues.filter((c) => c[1] === name)[nth]?.[0] ?? NaN;
  const end = (t: number) => r.cues.find((c) => c[0] > t)?.[0] ?? r.frames.at(-1)?.start ?? t;
  const between = (a: number, b: number) => r.frames.filter((f) => f.start >= a && f.start < b);
  const sec = (r.frames.at(-1)!.start - r.frames[0]!.start) / 1000, sen = r.sensor.map((s) => s[0]!);
  const still = between(at("still") + 3000, end(at("still"))).filter((f) => f.pf).map((f) => unpackDiagFrame(f.pf!).image);
  const ids = [23, 24, 25, 26, 27, 28], shake: number[] = [];
  // spread of each leg point around its own middle, so a different picture rate does not change the measure by itself
  for (const k of ids) for (const ax of ["x", "y"] as const) { const v = still.map((p) => p[k]![ax]), m = q(v, 0.5); shake.push(q(v.map((x) => Math.abs(x - m)), 0.5)); }
  const late = r.frames.map((f) => (f.lateMs >= 0 ? f.lateMs : f.prepMs + f.modelMs));
  return { sec, newPerS: sen.length > 1 ? ((sen.length - 1) * 1000) / (sen.at(-1)! - sen[0]!) : NaN, resultsPerS: r.frames.length / sec, late95: q(late, 0.95), late50: q(late, 0.5), lostPct: (100 * r.frames.filter((f) => !f.pf).length) / r.frames.length,
    shake: 1000 * (shake.reduce((a, b) => a + b, 0) / shake.length), exposure: [q(r.sensor.map((s) => s[1]!), 0.05), q(r.sensor.map((s) => s[1]!), 0.5), q(r.sensor.map((s) => s[1]!), 0.95)], light: q(r.frames.map((f) => f.light), 0.5),
    // the preparation time before each exercise is included, as the patient would be standing in place then
    squat: Number.isFinite(at("squat")) ? count("squat", between(at("squat") - 8000, end(at("squat")))) : null, calf: Number.isFinite(at("calf-raise")) ? count("calf-raise", between(at("calf-raise") - 5000, end(at("calf-raise")))) : null };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("android-fps/analyse.ts")) {
  const truth = new Map<string, number>();
  if (process.argv[2] !== "-") for (const l of readFileSync(process.argv[2]!, "utf8").split(/\r?\n/)) { const [a, b, c, n] = l.split("\t"); if (n && /^\d+$/.test(n.trim())) truth.set(`${a}|${b}|${c}`, +n); }
  for (const file of process.argv.slice(3)) {
    const d = JSON.parse(gunzipSync(readFileSync(file)).toString()) as { model: string; test: string; ranges: string; fixed30: boolean; realtimeClock: boolean; runs: RunData[] };
    const light = d.test.replace("movement-", "");
    console.log(`\n## ${d.test}, ${d.model}. Rates offered: ${d.ranges}. Fixed 30: ${d.fixed30 ? "yes" : "NO: experiment ends"}. ${d.realtimeClock ? "Delay measured from the camera's clock." : "Camera clock not comparable: delay starts when the picture reaches the app."}`);
    console.log("| Part | Setting | New pictures/s | Results/s | Delay middle / slowest 5 % ms | Body not found % | Shake | Exposure 5/50/95 % ms | Brightness | Squats app / person | Heel raises app / person |\n|---|---|---|---|---|---|---|---|---|---|---|");
    d.runs.forEach((r, i) => {
      if (!r.frames.length) { console.log(`| ${i + 1} | ${r.setting} | no pictures |`); return; }
      const p = part(r), show = (c: { full: number; other: number } | null, ex: string) => (c ? `${c.full}${c.other ? ` (+${c.other} not full)` : ""} / ${truth.get(`${light}|${i + 1}|${ex}`) ?? "not given"}` : "-");
      console.log(`| ${i + 1} | ${r.setting} | ${p.newPerS.toFixed(1)} | ${p.resultsPerS.toFixed(1)} | ${p.late50.toFixed(0)} / ${p.late95.toFixed(0)} | ${p.lostPct.toFixed(1)} | ${p.shake.toFixed(2)} | ${p.exposure.map((x) => x.toFixed(1)).join(" / ")} | ${p.light.toFixed(0)} | ${show(p.squat, "squat")} | ${show(p.calf, "calf-raise")} |`);
      if (d.test.startsWith("heat")) { const h = r.heat, lastMin = r.sensor.filter((s) => s[0]! > r.sensor.at(-1)![0]! - 60000); console.log(`\nBattery ${h[0]![1]} to ${h.at(-1)![1]} °C; highest Android heat level ${Math.max(...h.map((x) => x[2]!))}; battery level ${h[0]![3]} to ${h.at(-1)![3]} %; plugged in: ${h.some((x) => x[4]! > 0) ? "YES, not valid" : "no"}; last minute ${(lastMin.length / 60).toFixed(1)} pictures/s`); }
    });
  }
}
