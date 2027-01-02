// Toe check, final attempt (1 Jan 2027). Limits: bench/results/2027-01-01-toe-check/CRITERIA.md. Prints names and numbers only.
//   node bench/camera/foot-crops/score.ts <engine root> <cut poses dir> <today's phone dir> <simplify config.json>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const [root, cuts, today, config] = process.argv.slice(2) as [string, string, string, string];
const load = (p: string): Promise<any> => import(pathToFileURL(join(resolve(root), p)).href);
const E = "lib/motion-experimental/src/", W = "artifacts/web/src/lib/";
const M: any = Object.assign({}, ...(await Promise.all([E + "filters.ts", E + "tracker.ts", E + "framing.ts", E + "exercises/index.ts", E + "replay.ts", W + "subject-continuity.ts", W + "pose-integrity.ts", W + "camera-continuity.ts"].map(load))));
type Input = { t: number; people: number[][] }[];
type Rule = "today" | "attempt 1" | "toe check" | "presence only" | "position only";
const RULES: Rule[] = ["today", "attempt 1", "toe check", "presence only", "position only"];
const gz = (p: string) => JSON.parse(gunzipSync(readFileSync(p)).toString());
const tsv = (p: string) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));

/** The app's own chain: person check, bad-frame check, measurement filter, counter. Times are from the first picture, in seconds. */
function run(exercise: string, input: Input, rule: Rule) {
  const def = M.getExercise(exercise), ref = !!def.metric.baselineOf;
  const foot = rule === "today" || ref ? { startFootRoom: 0.9 } : rule === "attempt 1" ? {} : { startToesSeen: true };
  const subject = new M.SubjectContinuity({ multiple: "continuity" }), bad = new M.PoseIntegrity(), sm = new M.PoseSmoother({ keepUnsmoothed: true });
  const tr = new M.ExerciseTracker(def, { placement: true, framing: M.framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, ...foot });
  let prev: unknown = null, start: number | null = null, firstRep: number | null = null;
  const t0 = input[0]?.t ?? 0;
  for (const fr of input) {
    let raw = subject.select(fr.people.map((p) => M.unpackDiagFrame(p)));
    if (!raw || subject.held) { tr.miss?.(); continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true };
    if (raw.reacquired) bad.reset();
    if (M.resetDisplay(prev, raw, raw.reacquired)) sm.reset();
    prev = { t: raw.t, aspect: raw.aspect };
    let f = sm.apply(bad.apply(raw));
    // Reported only: one of the two tests made always true.
    if (rule === "presence only") f = { ...f, image: f.image.map((p: any, i: number) => (i >= 31 ? { ...p, y: Math.min(p.y, 1) } : p)) };
    if (rule === "position only") f = { ...f, image: f.image.map((p: any, i: number) => (i >= 31 ? { ...p, presence: 1 } : p)) };
    for (const e of tr.update(f)) {
      if (e.type === "placement" && e.ok) start ??= (raw.t - t0) / 1000;
      if (e.type === "rep") firstRep ??= (raw.t - t0) / 1000;
    }
  }
  return { start, firstRep, full: tr.finish().reps.filter((r: any) => r.full).length as number };
}
const all = (ex: string, input: Input) => Object.fromEntries(RULES.map((r) => [r, run(ex, input, r)])) as Record<Rule, ReturnType<typeof run>>;
const verdict = (id: string, ok: boolean, text: string) => console.log(`\n**${id}: ${ok ? "met" : "FAILED"}.** ${text}`);
const table = (head: string[], rows: (string | number)[][]) => console.log(`\n| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}`);
const yes = (r: { start: number | null }) => (r.start === null ? "no" : `${r.start.toFixed(1)} s`);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

// A. Cut videos
const KINDS = ["visible-3", "visible-1", "cut-quarter", "cut-half", "cut-ankle", "cut-shin"];
const ids = [...new Set(readdirSync(cuts).filter((f) => f.endsWith(".pf.json.gz")).map((f) => f.split("__")[0]!))].sort();
const A = ids.map((id) => ({ id, by: Object.fromEntries(KINDS.map((k) => [k, all("squat", (gz(join(cuts, `${id}__${k}.pf.json.gz`)).frames as number[][]).map((a) => ({ t: a[0]!, people: a.length > 1 ? [a] : [] })))])) }));
const usable = A.filter((a) => a.by["visible-3"]!["attempt 1"].start !== null);
console.log(`## A. Cut videos (${A.length} recordings, ${usable.length} usable; not usable: ${A.filter((a) => !usable.includes(a)).map((a) => a.id).join(", ") || "none"})\n\nStarted, out of ${usable.length}:`);
table(["Rule", ...KINDS], RULES.map((r) => [r, ...KINDS.map((k) => usable.filter((a) => a.by[k]![r].start !== null).length)]));
console.log("\nToe check, each recording (start time):");
table(["Recording", ...KINDS], A.map((a) => [a.id + (usable.includes(a) ? "" : " (not usable)"), ...KINDS.map((k) => yes(a.by[k]!["toe check"]))]));
const vis = sum(usable.flatMap((a) => ["visible-3", "visible-1"].map((k) => +(a.by[k]!["toe check"].start !== null))));
const wrong = A.flatMap((a) => KINDS.slice(2).filter((k) => a.by[k]!["toe check"].start !== null).map((k) => `${a.id} ${k}`));

// B. Today's phone video, pieces labelled by eye; C. runs 2, 5, 6, 7
const phone = (file: string, i: number): Input => (gz(join(today, file)).runs[i].frames as { start: number; pf?: number[] | null }[]).map((f) => ({ t: f.start, people: f.pf ? [f.pf] : [] }));
const one = phone("run1b.json.gz", 0), at = (from: number, to: number) => one.filter((f) => f.t - one[0]!.t >= (from + 28.2) * 1000 && f.t - one[0]!.t < (to + 28.2) * 1000);
const pieces = ([[25, 37, true], [81.5, 89.5, true], [57.5, 73.5, false], [96.5, 128.5, false]] as [number, number, boolean][]).flatMap(([a, b, seen]) => Array.from({ length: Math.round((b - a) / 4) }, (_, i) => ({ from: a + 4 * i, seen, r: all("squat", at(a + 4 * i, a + 4 * i + 4)) })));
console.log("\n## B. Today's phone video, labelled by eye");
table(["Rule", "Whole foot visible: started", "Toes cut: started"], RULES.map((r) => [r, ...[true, false].map((s) => { const p = pieces.filter((x) => x.seen === s); return `${p.filter((x) => x.r[r].start !== null).length} of ${p.length}`; })]));
const runs = { "run 2, toes visible": all("squat", phone("sq-14-38-23-343.json.gz", 0)), "run 5, feet outside": all("squat", phone("sq-14-38-23-343.json.gz", 2)), "run 6, normal": all("squat", phone("sq-14-39-16-643.json.gz", 0)), "run 7, still, toes at the edge": all("squat", phone("sq-14-38-23-343.json.gz", 1)) };
console.log("\n## C. Today's other runs: start time and complete squats");
table(["Run", ...RULES], Object.entries(runs).map(([n, r]) => [n, ...RULES.map((k) => `${yes(r[k])}, ${r[k].full}`)]));
const bSeen = pieces.filter((p) => p.seen), bCut = pieces.filter((p) => !p.seen), two = runs["run 2, toes visible"]["toe check"];
const seenOk = bSeen.filter((p) => p.r["toe check"].start !== null).length, cutStarts = bCut.filter((p) => p.r["toe check"].start !== null).length, five = runs["run 5, feet outside"]["toe check"].start;
const before = runs["run 2, toes visible"]["attempt 1"].firstRep;
verdict("T1", usable.length >= 8 && vis / (2 * usable.length) >= 0.85 && seenOk === bSeen.length && two.start !== null && (before === null || two.start < before), `Visible: ${vis} of ${2 * usable.length} cut-video versions, ${seenOk} of ${bSeen.length} phone pieces, run 2 ${yes(two)}.`);
verdict("T2", !wrong.length && !cutStarts && five === null, `Cut versions that started: ${wrong.length} of ${4 * A.length} (${wrong.join("; ") || "none"}); phone pieces ${cutStarts} of ${bCut.length}; run 5: ${five === null ? "never" : yes(runs["run 5, feet outside"]["toe check"])}.`);

// T3 to T5: counts on every recording and phone session, and start times
const cfg = JSON.parse(readFileSync(config, "utf8")), worse: string[] = [], show: (string | number)[][] = [], later: string[] = [];
let clipErr: number[] = [], invented: [number, number] = [0, 0];
console.log("\n## Counts");
const kept: Rule[] = ["today", "attempt 1", "toe check"];
for (const [si, set] of cfg.sets.entries()) {
  const map = new Map(tsv(set.map).map((r) => [r[0]!, r[1]!]));
  const rows = tsv(set.labels).filter((r) => r[3] !== "report-only" && map.has(r[0]!) && existsSync(join(set.dir, r[0] + ".pf.json.gz"))).map((r) => {
    const j = gz(join(set.dir, r[0] + ".pf.json.gz"));
    return { id: r[0]!, n: Number(r[1]), r: all(map.get(r[0]!)!, (j.frames as number[][]).map((a, i) => ({ t: a[0]!, people: a.length > 1 ? [a, ...(j.extra?.[i] ?? [])] : [] }))) };
  });
  const err = (k: Rule) => sum(rows.map((x) => Math.abs(x.r[k].full - x.n)));
  if (si === 0) clipErr = kept.map(err);
  const inv = (k: Rule) => sum(rows.map((x) => Math.max(0, x.r[k].full - x.n)));
  invented = [invented[0] + inv("today"), invented[1] + inv("toe check")];
  show.push(...kept.map((k) => [set.name, k, `${rows.filter((x) => x.r[k].full === x.n).length} of ${rows.length}`, err(k), inv(k)]));
  for (const x of rows) { if (Math.abs(x.r["toe check"].full - x.n) > Math.abs(x.r.today.full - x.n)) worse.push(x.id); if (x.r["toe check"].full !== x.r.today.full) console.log(`\n${x.id}: true ${x.n}, today ${x.r.today.full}, attempt 1 ${x.r["attempt 1"].full}, toe check ${x.r["toe check"].full}`); }
}
table(["Set", "Rule", "Exact", "Total error", "Invented"], show);
const sessions = [...cfg.phone.map((p: any, i: number) => ({ name: `${i + 1} ${p.exercise}`, truth: p.count ?? p.live, counted: p.count !== undefined, r: all(p.exercise, (gz(p.file).runs[p.run].frames as any[]).map((f) => ({ t: f.start, people: f.pf ? [f.pf] : [] }))) })), { name: "today run 6", truth: 10, counted: false, r: runs["run 6, normal"] }, { name: "today run 2", truth: 10, counted: true, r: runs["run 2, toes visible"] }] as { name: string; truth: number; counted: boolean; r: Record<Rule, ReturnType<typeof run>> }[];
table(["Phone session", "Person's or phone's count", ...kept.map((k) => `${k}: count, start`)], sessions.map((s) => [s.name, `${s.truth}${s.counted ? " (person)" : " (phone)"}`, ...kept.map((k) => `${s.r[k].full}, ${yes(s.r[k])}`)]));
for (const s of sessions) {
  if (Math.abs(s.r["toe check"].full - s.truth) > Math.abs(s.r.today.full - s.truth)) worse.push(s.name);
  const a = s.r.today.start, b = s.r["toe check"].start;
  if (a !== null && (b === null || b > a + 1e-9)) later.push(`${s.name} ${yes(s.r.today)} to ${yes(s.r["toe check"])}`);
}
const pair = sessions.filter((s) => s.counted && (s.truth === 20 || s.truth === 15)).map((s) => s.r["toe check"].full);
verdict("T3", !worse.length && invented[1] <= invented[0] && pair.join() === "20,15", `Worse than today: ${worse.join(", ") || "none"}; invented ${invented[0]} today, ${invented[1]} toe check; counted sessions ${pair.join(" and ")} (need 20 and 15).`);
verdict("T4", clipErr[2]! < clipErr[0]!, `Total clip error: today ${clipErr[0]}, attempt 1 ${clipErr[1]}, toe check ${clipErr[2]}.`);
const f = M.unpackDiagFrame(one.find((x) => x.people[0])!.people[0]!), N = 200000, c0 = performance.now();
let hits = 0; for (let i = 0; i < N; i++) if (M.toesIssue(f, "front")) hits++;
const ms = (performance.now() - c0) / N;
verdict("T5", !later.length && ms < 0.05 && hits >= 0, `Started later than today: ${later.join("; ") || "none"}. Added work ${ms.toFixed(5)} ms a picture.`);
const stricter = [...A.flatMap((a) => Object.values(a.by)), ...pieces.map((p) => p.r), ...Object.values(runs), ...sessions.map((s) => s.r)].filter((r) => r["toe check"].start !== null && (r["attempt 1"].start === null || r["toe check"].start! < r["attempt 1"].start! - 1e-9)).length;
console.log(`\nT6, replay part: toe check started where attempt 1 did not, or earlier: ${stricter} cases.`);
