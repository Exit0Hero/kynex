// Simplification comparison, 31 Dec 2026 (RECORDED VIDEO + recorded phone sessions). Rules: bench/results/2026-12-31-simplification/CRITERIA.md.
// Same landmarks into every engine; the picture-to-landmark step is shared. Nothing in the app reads this. Prints names and numbers only.
//   node bench/camera/simplify.ts <config.json>   config: { ours, original?, sets: [{ name, dir, map, labels }], phone?: [{ file, run, exercise, count?, live? }] }
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
type Stage = { person?: boolean; badFrames?: boolean; filter?: object; tracker?: object; footRef?: boolean };
const NEW = { resetCycleOnReacquisition: true };
const FOOT = { startFootRoom: 0.9 }, DEPTH = { peakRefinement: true }, LIGHT = { minCutoff: 1.2, beta: 12 };
const ENGINES: [string, "ours" | "original", Stage][] = [
  ["Original, live settings", "original", { person: true, badFrames: true, tracker: { firstRepRange: true } }],
  ["Original, first-movement rule off", "original", { person: true, badFrames: true, tracker: {} }],
  ["**Current**", "ours", { person: true, badFrames: true, tracker: { ...NEW, ...FOOT, ...DEPTH } }],
  ["Current without person check", "ours", { badFrames: true, tracker: { ...NEW, ...FOOT, ...DEPTH } }],
  ["Current without bad-frame check", "ours", { person: true, tracker: { ...NEW, ...FOOT, ...DEPTH } }],
  ["Current without depth repair", "ours", { person: true, badFrames: true, tracker: { ...NEW, ...FOOT } }],
  ["Current without foot-position rule", "ours", { person: true, badFrames: true, tracker: { ...NEW, ...DEPTH } }],
  ["Current with the light filter", "ours", { person: true, badFrames: true, filter: LIGHT, tracker: { ...NEW, ...FOOT, ...DEPTH } }],
  ["**Simple**", "ours", { person: true, filter: LIGHT, tracker: { ...NEW } }],
  ["Simple without person check", "ours", { filter: LIGHT, tracker: { ...NEW } }],
  ["Simple plus bad-frame check", "ours", { person: true, badFrames: true, filter: LIGHT, tracker: { ...NEW } }],
  ["Simple plus depth repair", "ours", { person: true, filter: LIGHT, tracker: { ...NEW, ...DEPTH } }],
  ["Simple plus foot-position rule", "ours", { person: true, filter: LIGHT, tracker: { ...NEW, ...FOOT } }],
  ["Attempt 2A: Current, foot rule only with a standing reference", "ours", { person: true, badFrames: true, footRef: true, tracker: { ...NEW, ...DEPTH } }],
  ["Attempt 2B: Current, light filter + hold timing", "ours", { person: true, badFrames: true, filter: LIGHT, tracker: { ...NEW, ...FOOT, ...DEPTH, holdInterpolation: true } }],
  ["**Attempt 2A + 2B, no bad-frame check or depth repair**", "ours", { person: true, filter: LIGHT, footRef: true, tracker: { ...NEW, holdInterpolation: true } }],
];
type Cfg = { ours: string; original?: string; sets: { name: string; dir: string; map: string; labels: string }[]; phone?: { file: string; run: number; exercise: string; count?: number; live?: number }[] };
const cfg = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as Cfg;
const gz = (p: string) => JSON.parse(gunzipSync(readFileSync(p)).toString());
const tsv = (p: string) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
const E = "lib/motion-experimental/src/", W = "artifacts/web/src/lib/";
const load = async (root: string) => { const f = (p: string): Promise<any> => import(pathToFileURL(join(resolve(root), p)).href);
  const t = await f(E + "tracker.ts");
  return { ...(await f(E + "filters.ts")), ...t, framingFor: t.framingFor ?? (await f(E + "framing.ts")).framingFor, ...(await f(E + "exercises/index.ts")), ...(await f(E + "replay.ts")), ...(await f(W + "subject-continuity.ts")), ...(await f(W + "pose-integrity.ts")), ...(await f(W + "camera-continuity.ts")) }; };
const mods: Record<string, any> = { ours: await load(cfg.ours), ...(cfg.original && existsSync(cfg.original) ? { original: await load(cfg.original) } : {}) };
type Input = { t: number; people: number[][] }[];
function run(M: any, s: Stage, exercise: string, input: Input) {
  const def = M.getExercise(exercise); if (!def) return null;
  const subject = s.person ? new M.SubjectContinuity({ multiple: "continuity" }) : null, bad = s.badFrames ? new M.PoseIntegrity() : null, sm = new M.PoseSmoother({ keepUnsmoothed: true, ...s.filter });
  const tr = new M.ExerciseTracker(def, { placement: true, framing: M.framingFor(def), ...(s.footRef && def.metric.baselineOf ? FOOT : {}), ...s.tracker }); let prev: unknown = null, placed = false, faults = 0;
  for (const fr of input) {
    const people = fr.people.map((p) => M.unpackDiagFrame(p)); let raw = subject ? subject.select(people) : people[0];
    if (!raw || subject?.held) { tr.miss?.(); continue; }
    if (subject?.needsReadiness) raw = { ...raw, reacquired: true };
    if (raw.reacquired) bad?.reset();
    if (M.resetDisplay(prev, raw, raw.reacquired)) sm.reset();
    prev = { t: raw.t, aspect: raw.aspect }; if (bad) raw = bad.apply(raw);
    for (const e of tr.update(sm.apply(raw))) { if (e.type === "placement" && e.ok) placed = true; if (e.type === "fault") faults++; }
  }
  const r = tr.finish(); return { full: r.reps.filter((x: any) => x.full).length as number, all: r.reps.length as number, placed, faults };
}
const sum = (x: number[]) => x.reduce((a, b) => a + b, 0), use = ENGINES.filter(([, m]) => mods[m]);
for (const set of cfg.sets) {
  const map = new Map(tsv(set.map).map((r) => [r[0]!, r[1]!])), labels = tsv(set.labels).filter((r) => r[3] !== "report-only" && map.has(r[0]!) && existsSync(join(set.dir, r[0] + ".pf.json.gz")));
  const clips = labels.map((r) => { const j = gz(join(set.dir, r[0] + ".pf.json.gz")); return { id: r[0]!, n: Number(r[1]), ex: map.get(r[0]!)!, input: (j.frames as number[][]).map((a, i) => ({ t: a[0]!, people: a.length > 1 ? [a, ...(j.extra?.[i] ?? [])] : [] })) }; });
  const out = use.map(([, m, s]) => clips.map((c) => run(mods[m], s, c.ex, c.input)!));
  console.log(`\n## ${set.name} (${clips.length} clips, ${sum(clips.map((c) => c.n))} movements)\n\n| Engine | Clips exact | Total error | Missed | Invented | Clips never started | Form warnings |\n|---|---|---|---|---|---|---|`);
  use.forEach(([n], k) => { const d = clips.map((c, i) => out[k]![i]!.full - c.n); console.log(`| ${n} | ${d.filter((x) => !x).length} of ${clips.length} | ${sum(d.map(Math.abs))} | ${sum(d.map((x) => Math.max(0, -x)))} | ${sum(d.map((x) => Math.max(0, x)))} | ${out[k]!.filter((r) => !r.placed).length} | ${sum(out[k]!.map((r) => r.faults))} |`); });
  const show = use.map((e, k) => [e, k] as const).filter(([e]) => /^\*\*|^Original/.test(e[0]));
  console.log(`\n| Clip | True | ${show.map(([e]) => e[0].replaceAll("*", "")).join(" | ")} |\n|---|---|${show.map(() => "---|").join("")}`);
  clips.forEach((c, i) => { if (show.some(([, k]) => out[k]![i]!.full !== c.n)) console.log(`| ${c.id} | ${c.n} | ${show.map(([, k]) => `${out[k]![i]!.full}${out[k]![i]!.placed ? "" : " (never started)"}`).join(" | ")} |`); });
}
if (cfg.phone?.length) {
  const caps = cfg.phone.map((p) => ({ ...p, input: (gz(p.file).runs[p.run].frames as { start: number; pf?: number[] | null }[]).map((f) => ({ t: f.start, people: f.pf ? [f.pf] : [] })) }));
  const out = use.map(([, m, s]) => caps.map((c) => run(mods[m], s, c.exercise, c.input)!));
  console.log(`\n## Recorded phone sessions\n\n| Session | ${caps.map((c, i) => `${i + 1} ${c.exercise}`).join(" | ")} |\n|---|${caps.map(() => "---|").join("")}\n| Owner's count | ${caps.map((c) => c.count ?? "-").join(" | ")} |\n| Shown by the phone that day | ${caps.map((c) => c.live ?? "-").join(" | ")} |`);
  use.forEach(([n], k) => console.log(`| ${n} | ${out[k]!.map((r) => `${r.full}${r.all > r.full ? ` (+${r.all - r.full} part)` : ""}`).join(" | ")} |`));
}
