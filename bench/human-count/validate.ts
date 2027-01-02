// One command from two people's counts to the full validation report. Rules: bench/human-count/RULES-2027-01-02.md, fixed before any count existed.
//   node bench/human-count/validate.ts <camera-attempts.json> <A.tsv> <B.tsv> [settled.tsv|-] [--set downloaded|owner] [--no-freeze-check]
// Prints markdown. Writes <A file folder>/to-settle-<set>.txt listing clips for the third person, with no camera result in it.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const SLACK = 1.5;
export type Mark = { t: number; kind: "c" | "x" };
export type Person = Map<string, { marks: Mark[]; sure: string } | null>;
export type Camera = { id: string; set: string; exercise: string; started: boolean; attempts: { start: number; end: number; kind: "valid" | "partial" | "unsure" }[] }[];
/** A counter's file. null = this person could not count the clip. A damaged line stops the run: it is never guessed. */
export function readPerson(text: string): Person {
  const out: Person = new Map();
  for (const l of text.split(/\r?\n/)) { if (!l.trim() || l.startsWith("#")) continue;
    const c = l.split("\t"), id = c[0]!.trim(), times = (c[3] ?? "").split(",").filter(Boolean).map(Number), kinds = (c[5] ?? "").split(",").filter(Boolean);
    if (out.has(id)) throw Error("counted twice: " + id);
    if (!c[1]?.trim()) { out.set(id, null); continue; }
    if (Number(c[1]) !== times.length || times.length !== kinds.length || times.some((t) => !Number.isFinite(t)) || kinds.some((k) => k !== "c" && k !== "x")) throw Error("damaged line for " + id);
    out.set(id, { marks: times.map((t, i) => ({ t, kind: kinds[i] as "c" | "x" })), sure: c[2] ?? "" }); }
  return out;
}
/** Pairs two time lists in order: as many pairs as possible within the slack, then the smallest total distance. */
export function pair(a: number[], b: number[], slack = SLACK): [number, number][] {
  type S = { n: number; d: number; p: [number, number][] }; const best = (x: S, y: S) => (y.n > x.n || (y.n === x.n && y.d < x.d - 1e-9) ? y : x);
  const T: S[][] = Array.from({ length: a.length + 1 }, () => Array.from({ length: b.length + 1 }, () => ({ n: 0, d: 0, p: [] })));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { let s = best(T[i - 1]![j]!, T[i]![j - 1]!); const d = Math.abs(a[i - 1]! - b[j - 1]!), q = T[i - 1]![j - 1]!; if (d <= slack) s = best(s, { n: q.n + 1, d: q.d + d, p: [...q.p, [i - 1, j - 1]] }); T[i]![j] = s; }
  return T[a.length]![b.length]!.p;
}
export type Ref = { t: number; kind: "c" | "x" | "?" }[];
/** A clip is settled when both saw the same number of movements at the same times, or a third person counted it. */
export function reference(a: Person, b: Person, s: Person): { ref: Map<string, Ref>; open: string[]; same: number; both: number; kindsSame: number; kindsBoth: number } {
  const ref = new Map<string, Ref>(), open: string[] = []; let same = 0, both = 0, kindsSame = 0, kindsBoth = 0;
  for (const id of [...new Set([...a.keys(), ...b.keys()])].sort()) { const x = a.get(id), y = b.get(id), z = s.get(id);
    const xs = x && [...x.marks].sort((p, q) => p.t - q.t), ys = y && [...y.marks].sort((p, q) => p.t - q.t), p = xs && ys ? pair(xs.map((m) => m.t), ys.map((m) => m.t)) : null, agreed = !!p && p.length === xs!.length && p.length === ys!.length;
    if (p) { both++; if (agreed) same++; for (const [i, j] of p) { kindsBoth++; if (xs![i]!.kind === ys![j]!.kind) kindsSame++; } }
    if (z) ref.set(id, z.marks); else if (agreed) ref.set(id, p!.map(([i, j]) => ({ t: (xs![i]!.t + ys![j]!.t) / 2, kind: xs![i]!.kind === ys![j]!.kind ? xs![i]!.kind : "?" }))); else open.push(id); }
  return { ref, open, same, both, kindsSame, kindsBoth };
}
export type Row = { id: string; exercise: string; started: boolean; n: number; seen: number; missed: number; extra: number; complete: number; completeCounted: number; completeRejected: number; completeMissed: number; wrong: number; wrongCounted: number; disputed: number; valid: number };
export function scoreClip(c: Camera[number], ref: Ref): Row {
  const a = [...c.attempts].sort((p, q) => p.end - q.end), r = [...ref].sort((p, q) => p.t - q.t), p = new Map(pair(r.map((m) => m.t), a.map((x) => x.end))), of = (k: string) => r.flatMap((m, i) => (m.kind === k ? [p.has(i) ? a[p.get(i)!]!.kind : "missed"] : [])), C = of("c"), X = of("x");
  return { id: c.id, exercise: c.exercise, started: c.started, n: r.length, seen: p.size, missed: r.length - p.size, extra: a.length - p.size, complete: C.length, completeCounted: C.filter((k) => k === "valid").length, completeRejected: C.filter((k) => k === "partial" || k === "unsure").length, completeMissed: C.filter((k) => k === "missed").length, wrong: X.length, wrongCounted: X.filter((k) => k === "valid").length, disputed: r.length - C.length - X.length, valid: a.filter((x) => x.kind === "valid").length };
}
/** Range of a share when whole clips are redrawn 4000 times with a fixed seed: movements in one clip are not independent. */
export function spread(rows: Row[], share: (r: Row[]) => number | null, seed = 20270102): [number, number] | null {
  if (rows.length < 5) return null; let x = seed; const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32), v: number[] = [];
  for (let k = 0; k < 4000; k++) { const s = share(rows.map(() => rows[Math.floor(rnd() * rows.length)]!)); if (s !== null) v.push(s); }
  v.sort((p, q) => p - q); return v.length ? [v[Math.floor(0.025 * v.length)]!, v[Math.floor(0.975 * (v.length - 1))]!] : null;
}
const sum = (r: Row[], k: keyof Row) => r.reduce((n, x) => n + Number(x[k]), 0), ratio = (a: number, b: number) => (b ? a / b : null), pc = (x: number | null) => (x === null ? "-" : Math.round(100 * x) + " %");
/** Same number of complete movements counted as both people saw, and none of them a wrong or invented one. */
export const exactClip = (r: Row) => r.disputed === 0 && r.completeCounted === r.complete && r.valid === r.complete;
export function report(cam: Camera, a: Person, b: Person, s: Person): { text: string; open: string[] } {
  const R = reference(a, b, s), known = new Map(cam.map((c) => [c.id, c])), strange = [...new Set([...a.keys(), ...b.keys()])].filter((id) => !known.has(id)), absent = cam.filter((c) => !a.has(c.id) || !b.has(c.id)).map((c) => c.id);
  if (strange.length) throw Error("no camera result for: " + strange.join(", "));
  const rows = [...R.ref].map(([id, r]) => scoreClip(known.get(id)!, r)), act = rows.filter((r) => r.n > 0), none = rows.filter((r) => !r.n), L: string[] = [];
  const line = (name: string, k: (r: Row[]) => [number, number]) => { const [x, y] = k(act), z = spread(act, (q) => ratio(...k(q))); L.push(`| ${name} | ${x} of ${y} | ${pc(ratio(x, y))} | ${z ? `${pc(z[0])} to ${pc(z[1])}` : "too few clips"} |`); };
  L.push("## 1. Do the two people agree?\n", `Both counted ${R.both} clips and saw the same movements in ${R.same}. On the movements both saw, they gave the same verdict (complete or not) for ${R.kindsSame} of ${R.kindsBoth}.`, `Settled clips: ${rows.length}.${R.open.length ? ` **Still open, left out: ${R.open.join(", ")}.**` : ""}${absent.length ? ` **Not counted by both: ${absent.join(", ")}.**` : ""}`);
  L.push(`\n## 2. Clips WITH movements (${act.length})\n`, "| | Number | Share | 95 % range |\n|---|---|---|---|");
  line("Clips counted exactly", (q) => [q.filter(exactClip).length, q.length]); line("Movements the camera saw", (q) => [sum(q, "seen"), sum(q, "n")]); line("Camera attempts that were real movements", (q) => [sum(q, "seen"), sum(q, "seen") + sum(q, "extra")]);
  line("Complete movements counted", (q) => [sum(q, "completeCounted"), sum(q, "complete")]); line("Complete movements seen but rejected", (q) => [sum(q, "completeRejected"), sum(q, "complete")]); line("Complete movements missed", (q) => [sum(q, "completeMissed"), sum(q, "complete")]); line("Partial or wrong movements counted as complete", (q) => [sum(q, "wrongCounted"), sum(q, "wrong")]);
  L.push(`\nMovements the two people judged differently, left out of the last four rows: ${sum(act, "disputed")}. Clips the camera never started: ${act.filter((r) => !r.started).map((r) => r.id).join(", ") || "none"}.`);
  L.push(`\n## 3. Clips with NO movement (${none.length})\n`, `False counts ${sum(none, "valid")}, attempts of any kind ${sum(none, "extra")}, clips left clean ${none.filter((r) => !r.valid).length} of ${none.length}.`);
  L.push("\n## 4. By exercise, clips with movements\n", "| Exercise | Clips exact | Movements seen | Complete counted | Rejected | Missed | Wrong counted |\n|---|---|---|---|---|---|---|");
  for (const e of [...new Set(act.map((r) => r.exercise))].sort()) { const q = act.filter((r) => r.exercise === e); L.push(`| ${e} | ${q.filter(exactClip).length} of ${q.length} | ${sum(q, "seen")} of ${sum(q, "n")} | ${sum(q, "completeCounted")} of ${sum(q, "complete")} | ${sum(q, "completeRejected")} | ${sum(q, "completeMissed")} | ${sum(q, "wrongCounted")} of ${sum(q, "wrong")} |`); }
  L.push("\n## 5. Every clip\n", "| Clip | Exercise | People | Complete | Camera saw | Extra | Counted as complete | Exact |\n|---|---|---|---|---|---|---|---|");
  for (const r of rows) L.push(`| ${r.id} | ${r.exercise} | ${r.n} | ${r.complete} | ${r.seen} | ${r.extra} | ${r.valid} | ${exactClip(r) ? "yes" : r.disputed ? "people disagree" : "**no**"} |`);
  return { text: L.join("\n"), open: R.open };
}
export const sha = (x: string | Buffer) => createHash("sha256").update(x).digest("hex");
/** Git's own fingerprints of the folders that decide a count, so the engine cannot change between freezing and scoring. */
export const engineTrees = () => Object.fromEntries(["lib/motion-experimental/src", "artifacts/web/src/lib"].map((d) => [d, execFileSync("git", ["rev-parse", `HEAD:${d}`], { encoding: "utf8" }).trim()]));
if (import.meta.filename === process.argv[1]) {
  const args = process.argv.slice(2), at = args.indexOf("--set"), set = at < 0 ? "downloaded" : args.splice(at, 2)[1]!, free = args.includes("--no-freeze-check"), [cf, pa, pb, ps] = args.filter((x) => x !== "--no-freeze-check");
  if (!cf || !pa || !pb) { console.error("usage: validate.ts <camera-attempts.json> <A.tsv> <B.tsv> [settled.tsv|-] [--set downloaded|owner]"); process.exit(2); }
  const raw = readFileSync(cf), here = import.meta.dirname, M = JSON.parse(readFileSync(join(here, "FROZEN-2027-01-02.json"), "utf8"));
  if (!free) { const bad = [sha(raw) !== M.cameraAttemptsSha256 && "camera results", sha(readFileSync(join(here, "RULES-2027-01-02.md"), "utf8").replace(/\r/g, "")) !== M.rulesSha256 && "rules", JSON.stringify(engineTrees()) !== JSON.stringify(M.engineTrees) && "engine"].filter(Boolean); if (bad.length) throw Error("changed since they were frozen: " + bad.join(", ")); }
  const A = readFileSync(pa, "utf8"), B = readFileSync(pb, "utf8"); if (sha(A) === sha(B)) throw Error("both files are the same person's");
  const r = report((JSON.parse(raw.toString()) as Camera).filter((c) => c.set === set), readPerson(A), readPerson(B), ps && ps !== "-" ? readPerson(readFileSync(ps, "utf8")) : new Map());
  console.log(`# Camera against two people: ${set}\n\n${free ? "**Trial run, freeze not checked.**" : "Camera results, rules and engine are unchanged since they were frozen on " + M.frozen + "."} Counter files ${sha(A).slice(0, 12)}, ${sha(B).slice(0, 12)}.\n\n${r.text}`);
  if (r.open.length) writeFileSync(join(dirname(pa), `to-settle-${set}.txt`), "Clips for the third person to count alone, with the same counting page:\n" + r.open.join("\n") + "\n");
}
