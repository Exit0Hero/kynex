// Sprint 2 Days 2-3: identity scorecard (bench/sprint-2/IDENTITY-SCORECARD.md, frozen before any candidate was scored).
// Scores a candidate (an environment switch, e.g. ANCHOR=1) against the same chain with the candidate off, both on top
// of the whole-rep check (WR=2), on DEVELOPMENT data only: the identity composites and the 65 real clips minus the 8
// locked held-out clips (SPLITS.md). Rows 9-11 (stability, latency, switch off) come from the frozen regression and
// the existing benches.
//   node bench/sprint-2/identity-scorecard.ts <CANDIDATE_ENV=1> [--out dir]
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
process.env.NO_MAIN = "1"; process.env.EXERCISE ??= "squat";
const { replay } = await import("../camera/adaptive-replay.ts");

const candArgs = process.argv.slice(2).filter((a) => a.includes("=") && !a.startsWith("--"));
if (!candArgs.length) { console.error("usage: identity-scorecard.ts NAME=VALUE [NAME=VALUE...] [--out dir]"); process.exit(2); }
const cand = candArgs.map((a) => a.split("=") as [string, string]); const candArg = candArgs.join(" "); const candKey = cand[0]![0];
const setCand = (env: Record<string, string | undefined>, on: boolean) => { for (const [k, v] of cand) { if (on) env[k] = v; else delete env[k]; } };
const oi = process.argv.indexOf("--out"); const OUT = oi > 0 ? process.argv[oi + 1]! : `bench/out/scorecard-${candKey}`;
mkdirSync(OUT, { recursive: true });
const DATA = process.env.KYNEX_DATA ?? "C:/Users/kanch/kynex-lab/data";
const SETS = ["identity-2026-12-25/walker", "identity-2026-12-25/same-ex", "hybrid-2026-12-25/A-ke60", "hybrid-2026-12-25/B-ke60", "hybrid-2026-12-25/A-ke61", "hybrid-2026-12-25/A-ke62"];
// The Sprint 1 baseline clip list (65 clips, split column with the 8 locked held-out clips), not data/map-all.tsv.
const MAP = process.env.KYNEX_MAP ?? "C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50/ref/map-all.tsv";
const NO_TAKEOVER = new Set(["alone", "background", "reflection", "disappear"]);

type C = { wrongFrames: number; contamReps: number; contamFaults: number; noTakeoverReps: number; patientPresent: number; patientMeasured: number; reps: number; held: number };
function composites(on: boolean): C {
  const t: C = { wrongFrames: 0, contamReps: 0, contamFaults: 0, noTakeoverReps: 0, patientPresent: 0, patientMeasured: 0, reps: 0, held: 0 };
  for (const s of SETS) for (const f of readdirSync(`${DATA}/${s}`).filter((x) => x.endsWith(".adaptive.json.gz")).sort()) {
    const doc = JSON.parse(gunzipSync(readFileSync(`${DATA}/${s}/${f}`)).toString());
    process.env.WR = "2"; setCand(process.env, on);
    const r = replay(doc, -4); delete process.env.WR; setCand(process.env, false);
    if (doc.scenario !== "substitution") t.wrongFrames += r.wrongAngles ?? 0;
    t.contamReps += r.contam!.reps; t.contamFaults += r.contam!.faults; t.reps += r.reps;
    if (NO_TAKEOVER.has(doc.scenario)) t.noTakeoverReps += r.reps;
    t.patientPresent += r.patientFrames ?? 0; t.patientMeasured += r.patientMeasured ?? 0; t.held += r.anchorHeld ?? 0;
  }
  return t;
}

type Clip = { id: string; split: string; full: number; label: number | null; countErr: number | null; kind: string; measuredFrames: number; frames: number; discarded: number; anchorHeld?: number; personPct: number };
function clips(on: boolean): Clip[] {
  const env = { ...process.env, WR: "2", SCORECARD: "1" } as Record<string, string>;
  setCand(env, on);
  const md = `${OUT}/clips-${on ? "on" : "off"}.md`;
  // Held-out clips are never processed here (not just filtered afterwards): a development-only copy of the list.
  const devMap = `${OUT}/map-development.tsv`;
  const rows = readFileSync(MAP, "utf8").split("\n").filter((l) => l.trim());
  if (!rows.some((l) => l.split("\t")[2] === "heldout")) throw new Error("clip list has no held-out split: wrong map");
  writeFileSync(devMap, rows.filter((l) => l.split("\t")[2] !== "heldout").join("\n") + "\n");
  execFileSync("node", ["bench/camera/eval-videos.ts", `${DATA}/poses-gpu-full`, devMap, md, "bench/results/2026-12-20-drive-dataset/labels.tsv"], { env, stdio: ["ignore", "ignore", "inherit"] });
  const all = JSON.parse(readFileSync(md.replace(/\.md$/, ".json"), "utf8")) as Clip[];
  if (all.some((c) => c.split === "heldout")) throw new Error("a held-out clip was processed");
  return all;
}
function clipStats(cs: Clip[]) {
  const lab = cs.filter((c) => c.label !== null);
  const person = cs.reduce((s, c) => s + Math.round((c.personPct / 100) * c.frames), 0);
  return {
    labelled: lab.length, exact: lab.filter((c) => c.countErr === 0).length, totalErr: lab.reduce((s, c) => s + Math.abs(c.countErr!), 0),
    falseReps: cs.filter((c) => c.kind === "neg" || c.label === 0).reduce((s, c) => s + (c.label === 0 || c.kind === "neg" ? c.full : 0), 0),
    counted: cs.reduce((s, c) => s + c.full, 0), discarded: cs.reduce((s, c) => s + c.discarded, 0),
    measured: cs.reduce((s, c) => s + c.measuredFrames, 0), person, held: cs.reduce((s, c) => s + (c.anchorHeld ?? 0), 0),
  };
}

const off = composites(false), on = composites(true);
const cOff = clipStats(clips(false)), cOn = clipStats(clips(true));
const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);
const covOff = pct(off.patientMeasured, off.patientPresent), covOn = pct(on.patientMeasured, on.patientPresent);
const rcOff = pct(cOff.measured, cOff.person), rcOn = pct(cOn.measured, cOn.person);
const rows: [string, string, string, boolean][] = [
  ["1 Other-person frames measured (composites, no substitution)", `${off.wrongFrames}`, `${on.wrongFrames}`, on.wrongFrames <= 98],
  ["2 Contaminated reps (composites)", `${off.contamReps}`, `${on.contamReps}`, on.contamReps === 0],
  ["3 False coaching warnings (composites)", `${off.contamFaults}`, `${on.contamFaults}`, on.contamFaults === 0],
  ["4 Real clips: reps discarded / counted; patient frames newly held", `${cOff.discarded} / ${cOff.counted}`, `${cOn.discarded} / ${cOn.counted}; held ${cOn.held} of ${cOn.person} (${pct(cOn.held, cOn.person).toFixed(2)} %)`, pct(cOn.discarded, cOn.counted) <= 2 && pct(cOn.held, cOn.person) <= 2],
  ["5 Reps in composites without a takeover", `${off.noTakeoverReps}`, `${on.noTakeoverReps}`, on.noTakeoverReps >= off.noTakeoverReps],
  ["6 Coverage, composites (patient frames measured / present)", `${covOff.toFixed(1)} %`, `${covOn.toFixed(1)} %`, covOff - covOn <= 5],
  ["7 Coverage, real clips (frames measured / with a pose)", `${rcOff.toFixed(1)} %`, `${rcOn.toFixed(1)} %`, rcOff - rcOn <= 2],
  ["8 Counting, development clips: exact / total error / false reps", `${cOff.exact} of ${cOff.labelled} / ${cOff.totalErr} / ${cOff.falseReps}`, `${cOn.exact} of ${cOn.labelled} / ${cOn.totalErr} / ${cOn.falseReps}`, cOn.exact >= cOff.exact && cOn.totalErr <= cOff.totalErr && cOn.falseReps <= cOff.falseReps],
];
const md = [`# Identity scorecard: ${candArg} (development data only; held-out excluded)`, "", `Run ${new Date().toISOString()}. Both columns use the whole-rep check (WR=2); the candidate column adds ${candArg}.`, "",
  "| Row | Candidate off | Candidate on | Pass |", "|---|---|---|---|", ...rows.map(([a, b, c, p]) => `| ${a} | ${b} | ${c} | ${p ? "pass" : "**FAIL**"} |`), "",
  `Rows 1-8 ${rows.every((r) => r[3]) ? "all pass" : "do NOT all pass"}. Rows 9-11 (stability, latency, switch off) are checked separately.`];
writeFileSync(`${OUT}/SCORECARD.md`, md.join("\n") + "\n");
console.log(md.join("\n"));
