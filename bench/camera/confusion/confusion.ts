// Which exercises count a movement that is not theirs? Runs every recorded movement through every camera exercise.
//   node confusion.ts <prehab folder | -> <list.tsv | -> [exercise,exercise] [option=false ...]      list: movement <tab> name <tab> file.foot.json
// Prints one JSON line per movement and person: { movement, who, counts: { exercise: [counted, shallow, uncertain] } }. Settings: as test accounts have them.
import { existsSync, readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import { resetDisplay } from "../../../artifacts/web/src/lib/camera-continuity.ts"; import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts"; import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { EXERCISES } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts"; import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts"; import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts"; import { prehab, ROUTINE } from "./prehab.ts";
const [dir, list, only, ...opts] = process.argv.slice(2), extra = Object.fromEntries(opts.map((o) => { const [k, v] = o.split("="); return [k, v !== "false"]; }));
/** Any of our saved recordings: plain lists, phone test files (last run) and extracted clips. */
export function framesOf(f: string): (PoseFrame | null)[] {
  const b = readFileSync(f), j = JSON.parse((f.endsWith(".gz") ? gunzipSync(b) : b).toString()) as any, rows = Array.isArray(j) ? j : j.runs ? j.runs[j.runs.length - 1].frames : (j.run ?? j).frames;
  return rows.map((a: any) => (Array.isArray(a) ? (a.length > 1 ? a : null) : a.pf ?? null)).map((pf: number[] | null) => (pf ? unpackDiagFrame(pf) : null));
}
/** The app's own steps before the counter, once per recording: null = this picture is not used. */
export function prepare(raws: (PoseFrame | null)[]): (PoseFrame | null)[] {
  const subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true }); let prev: any = null;
  return raws.map((r) => { let raw = r ? (subject.select([r] as never) as any) : null; if (!raw || subject.held) return null;
    if (subject.needsReadiness) raw = { ...raw, reacquired: true }; if (raw.reacquired) bad.reset(); if (resetDisplay(prev, raw, raw.reacquired)) sm.reset(); prev = { t: raw.t, aspect: raw.aspect }; return sm.apply(bad.apply(raw)) as PoseFrame; });
}
export function count(frames: (PoseFrame | null)[], def: (typeof EXERCISES)[number], more: object = {}) {
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, lungeAnyView: true, marchOneLeg: true, wholeRepIdentity: true, ...more } as never); let unsure = 0;
  for (const f of frames) { if (!f) { tr.miss(); continue; } for (const e of tr.update(f) as any[]) if (e.type === "uncertain") unsure++; }
  const s = tr.finish(); return { full: s.reps.filter((r) => r.full), shallow: s.reps.filter((r) => !r.full), unsure, hold: (s.holds as { seconds: number }[]).reduce((a, h) => a + h.seconds, 0) };
}
if (process.argv[1]?.endsWith("confusion.ts")) {
  const defs = EXERCISES.filter((e) => e.kind === "reps" && (!only || only === "all" || only.split(",").includes(e.id))), show = (movement: string, who: string, fr: (PoseFrame | null)[]) => { const p = prepare(fr), counts: Record<string, number[]> = {}; for (const d of defs) { const c = count(p, d, extra); if (c.full.length + c.shallow.length + c.unsure) counts[d.id] = [c.full.length, c.shallow.length, c.unsure]; } console.log(JSON.stringify({ movement, who, counts })); };
  if (dir && dir !== "-") for (const [s, moves] of Object.entries(ROUTINE)) { const who = process.env.WHO; if (who && !who.split(",").includes(s)) continue; if (existsSync(`${dir}/${s}`)) for (const [m, [a, b]] of Object.entries(moves)) show(m, s, prehab(`${dir}/${s}`, a, b)); }
  if (list && list !== "-") for (const l of readFileSync(list, "utf8").trim().split(/\r?\n/)) { const [m, who, f] = l.split("\t") as [string, string, string]; if (existsSync(f)) show(m, who, framesOf(f)); }
}
