// Sprint 2 Day 1: baseline of "measurements contaminated by another person" on the identity composites
// (development data only, bench/sprint-2/SPLITS.md). Engine of the tree under test, as the app runs it:
// "patients" = one-person model + identity guard (V=-4); "whole-rep on" = the same with wholeRepIdentity (test accounts).
// Usage: node bench/sprint-2/contamination-baseline.ts [--json out.json]
process.env.NO_MAIN = "1"; process.env.EXERCISE ??= "squat"; // as the Sprint 1 composite runs
const { replay } = await import("../camera/adaptive-replay.ts");
const { readdirSync, readFileSync, writeFileSync } = await import("node:fs");
const { gunzipSync } = await import("node:zlib");
const DATA = process.env.KYNEX_DATA ?? "C:/Users/kanch/kynex-lab/data";
const SETS = ["identity-2026-12-25/walker", "identity-2026-12-25/same-ex", "hybrid-2026-12-25/A-ke60", "hybrid-2026-12-25/B-ke60", "hybrid-2026-12-25/A-ke61", "hybrid-2026-12-25/A-ke62"];
type T = { reps: number; contamReps: number; contamFaults: number; contamTotal: number; wrongMeasuredFrames: number; discarded: number };
const zero = (): T => ({ reps: 0, contamReps: 0, contamFaults: 0, contamTotal: 0, wrongMeasuredFrames: 0, discarded: 0 });
const out: Record<string, Record<string, T>> = {};
const byScenario: Record<string, Record<string, T>> = {};
for (const s of SETS) for (const f of readdirSync(`${DATA}/${s}`).filter((x: string) => x.endsWith(".adaptive.json.gz")).sort()) {
  const doc = JSON.parse(gunzipSync(readFileSync(`${DATA}/${s}/${f}`)).toString());
  for (const mode of ["patients", "whole-rep on"] as const) {
    if (mode === "whole-rep on") process.env.WR = "2"; else delete process.env.WR;
    const r = replay(doc, -4); delete process.env.WR;
    for (const [key, tbl] of [[s, out], [doc.scenario as string, byScenario], ["ALL", out]] as const) {
      const t = ((tbl[key] ??= {})[mode] ??= zero());
      t.reps += r.reps; t.contamReps += r.contam!.reps; t.contamFaults += r.contam!.faults; t.contamTotal += r.contam!.total;
      t.wrongMeasuredFrames += r.wrongAngles ?? 0; t.discarded += r.discardedReps ?? 0;
    }
  }
}
const line = (k: string, m: Record<string, T>) => `| ${k} | ${["patients", "whole-rep on"].map((x) => { const t = m[x]!; return `${t.contamTotal} (${t.contamReps} reps + ${t.contamFaults} faults) of ${t.reps} reps; ${t.wrongMeasuredFrames} frames; ${t.discarded} discarded`; }).join(" | ")} |`;
console.log("| Set or scenario | Patients: contaminated (reps + faults) of counted reps; other-person frames measured; reps discarded | Whole-rep check on: same |");
console.log("|---|---|---|");
for (const k of [...SETS, "ALL"]) console.log(line(k, out[k]!));
for (const k of Object.keys(byScenario).sort()) console.log(line(`scenario: ${k}`, byScenario[k]!));
const j = process.argv.indexOf("--json"); if (j > 0) writeFileSync(process.argv[j + 1]!, JSON.stringify({ sets: out, scenarios: byScenario }, null, 1));
