// Can the foot check change any other exercise? The new rule starts no earlier than "no ankle line" and no later than today, so where those two agree it cannot matter.
//   node other-exercises.ts runs <phone diag .json.gz...>      earlier phone sessions (body points only)
//   node other-exercises.ts read <exercise> <dir of .foot.json> recordings read with the outline
import { readdirSync, readFileSync } from "node:fs"; import { join } from "node:path"; import { gunzipSync } from "node:zlib";
import { EXERCISES } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { countingPoints } from "../../../lib/motion-experimental/src/framing.ts"; import { framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { run } from "./score.ts";
const [mode, ...args] = process.argv.slice(2), s = (x: number | null) => (x === null ? "no" : x.toFixed(1)), show = (r: ReturnType<typeof run>) => `${s(r.start)}, ${r.full}+${r.short}`;
const ankle = EXERCISES.filter((d) => !d.metric.baselineOf && countingPoints(d, framingFor(d)).some((i) => i === 27 || i === 28));
console.log(`Exercises that use the ankle line: ${ankle.map((d) => d.id).join(", ")}\n`);
if (mode === "runs") {
  console.log("| Session | Exercise | Today: start, count | No ankle line: start, count | Same |\n|---|---|---|---|---|");
  for (const f of args) { const j = JSON.parse(gunzipSync(readFileSync(f)).toString()); for (const [i, r] of (j.runs ?? [j.run ?? j]).entries()) {
    const id = r.exerciseId ?? r.exercise ?? r.label ?? j.label; if (!ankle.some((d) => d.id === id) || !r.frames?.length) continue;
    const rows = r.frames.map((a: { start: number; pf?: number[] | null }) => ({ t: a.start, H: 720, pf: a.pf ?? null, feet: [{ rows: [], shin: 0.2 }, { rows: [], shin: 0.2 }] })), a = run(rows, "today", id), b = run(rows, "no line", id);
    console.log(`| ${f.split(/[\\/]/).at(-2)}/${i + 1} | ${id} | ${show(a)} | ${show(b)} | ${show(a) === show(b) ? "yes" : a.full === b.full && a.short === b.short ? "count same" : "**no**"} |`); } }
} else {
  const [ex, dir] = args as [string, string]; console.log("| Recording | Today: start, count | New rule: start, count | No ankle line: start, count |\n|---|---|---|---|");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".foot.json")).sort()) { const R = JSON.parse(readFileSync(join(dir, f), "utf8")); console.log(`| ${f.replace(".foot.json", "")} | ${show(run(R, "today", ex))} | ${show(run(R, "either", ex))} | ${show(run(R, "no line", ex))} |`); }
}
