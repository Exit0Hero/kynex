// Scores the picture-based foot check (CRITERIA.md in bench/results/2027-01-02-foot-picture). Uses the frozen engine unchanged: only the ankle line is swapped, in memory, before the first start.
//   node bench/camera/foot-picture/score.ts <dir of .foot.json> [sets]      files: <person>__<version>.foot.json ("sets": squat sets, prints counts instead)
import { readdirSync, readFileSync } from "node:fs"; import { join } from "node:path";
import { resetDisplay } from "../../../artifacts/web/src/lib/camera-continuity.ts"; import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts"; import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts"; import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts"; import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { wholeFoot, type FootOutline } from "./rule.ts";
type Row = { t: number; H: number; pf: number[] | null; feet?: FootOutline[] };
export function run(rows: Row[], rule: "today" | "picture" | "either" | "no line", exercise = "squat") {
  const def = getExercise(exercise)!, subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, ...(rule === "no line" ? {} : { startFootRoom: 0.9 }) });
  let prev: any = null, start: number | null = null, firstRep: number | null = null, whole = 0, n = 0;
  for (const r of rows) {
    let raw = r.pf ? (subject.select([unpackDiagFrame(r.pf)] as never) as any) : null; if (!raw || subject.held) { tr.miss(); continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true }; if (raw.reacquired) bad.reset(); if (resetDisplay(prev, raw, raw.reacquired)) sm.reset(); prev = { t: raw.t, aspect: raw.aspect };
    const ok = [0, 1].every((k) => wholeFoot(r.feet![k]!, r.H, raw.image[27 + k].y)); n++; if (ok) whole++;
    if (rule === "picture") (tr as unknown as { footRoom: number | null }).footRoom = ok ? null : 0; // 0: always "feet too low"
    if (rule === "either") (tr as unknown as { footRoom: number | null }).footRoom = ok ? null : 0.9; // attempt 2
    for (const e of tr.update(sm.apply(bad.apply(raw))) as any[]) { if (e.type === "placement" && e.ok) start ??= (raw.t - rows[0]!.t) / 1000; if (e.type === "rep") firstRep ??= (raw.t - rows[0]!.t) / 1000; }
  }
  const reps = tr.finish().reps; return { start, firstRep, full: reps.filter((r) => r.full).length, short: reps.filter((r) => !r.full).length, whole: n ? Math.round((100 * whole) / n) : 0, lag: 0 };
}
if (process.argv[1]?.replace(/\\/g, "/").endsWith("foot-picture/score.ts")) {
  const dir = process.argv[2]!, files = readdirSync(dir).filter((f) => f.endsWith(".foot.json")).sort(), read = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Row[], s = (x: number | null) => (x === null ? "no" : x.toFixed(1));
  if (process.argv[3] === "sets") { console.log("| Set | Version | Today: start, count | Attempt 1: start, count | Attempt 2: start, count | No line: count |\n|---|---|---|---|---|---|"); for (const f of files) { const [id, v] = f.replace(".foot.json", "").split("__"), R = read(f), a = run(R, "today"), b = run(R, "picture"), e = run(R, "either"), c = run(R, "no line"); console.log(`| ${id} | ${v} | ${s(a.start)}, ${a.full}+${a.short} | ${s(b.start)}, ${b.full}+${b.short} | ${s(e.start)}, ${e.full}+${e.short} | ${c.full}+${c.short} |`); } process.exit(); }
  const K = ["visible-3", "visible-1", "cut-quarter", "cut-half", "cut-ankle", "cut-shin"], ids = [...new Set(files.map((f) => f.split("__")[0]!))], T = new Map<string, number>();
  console.log(`Start time by attempt 2 ("no" = never started; in brackets: share of pictures judged whole)\n\n| Person | ${K.join(" | ")} |\n|${"---|".repeat(K.length + 1)}`);
  for (const id of ids) console.log(`| ${id} | ${K.map((k) => { const R = read(`${id}__${k}.foot.json`), r = run(R, "either"); for (const q of ["today", "picture", "either", "no line"] as const) if (run(R, q).start !== null) T.set(q + k, (T.get(q + k) ?? 0) + 1); return `${s(r.start)} (${r.whole} %)`; }).join(" | ")} |`);
  console.log(`\nStarted, out of ${ids.length}:\n\n| Rule | ${K.join(" | ")} |\n|${"---|".repeat(K.length + 1)}`); for (const q of ["today", "picture", "either", "no line"]) console.log(`| ${({ picture: "attempt 1", either: "attempt 2" } as Record<string, string>)[q] ?? q} | ${K.map((k) => T.get(q + k) ?? 0).join(" | ")} |`);
}
