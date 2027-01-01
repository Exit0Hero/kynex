// Missed or rejected? 2 Jan 2027, diagnosis only. Rules: bench/results/2027-01-02-detection-vs-validity/CRITERIA.md.
// Replays recordings through the unchanged engine, then asks the raw points the same question with a simple whole-clip signal.
//   node bench/camera/movement-audit.ts <config.json>   (same config as scorecards.ts; first set = downloaded, second = owner's)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { resetDisplay } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import { together, type Attempt } from "./scorecards.ts";

export type Split = { counted: number; partial: number; unsure: number; missed: number; extra: number };
/** Labels are counts without times: extras never hide a miss. Rejected movements are called partial first, then unsure. */
export function split(n: number, valid: number, partial: number, unsure: number): Split {
  const counted = Math.min(n, valid), p = Math.min(n - counted, partial), u = Math.min(n - counted - p, unsure);
  return { counted, partial: p, unsure: u, missed: n - counted - p - u, extra: valid + partial + unsure - counted - p - u };
}
/** Excursions that start low, pass 60 % of the clip's own range and come back under 40 %. */
export function cycles(s: { t: number; v: number }[], minRange: number, minMs = 400): { count: number; range: number; at: number[] } {
  if (s.length < 5) return { count: 0, range: 0, at: [] };
  const v = s.map((x) => x.v).sort((a, b) => a - b), q = (p: number) => v[Math.floor(p * (v.length - 1))]!, lo = q(0.05), range = q(0.95) - lo;
  if (range < minRange) return { count: 0, range, at: [] };
  let low = false, up: number | null = null, count = 0; const at: number[] = [];
  for (const x of s) { const r = (x.v - lo) / range; if (up !== null) { if (r < 0.4) { if (x.t - up >= minMs) { count++; at.push((x.t + up) / 2); } up = null; low = true; } } else if (r < 0.4) low = true; else if (r > 0.6 && low) up = x.t; }
  return { count, range, at };
}
type P = { x: number; y: number; visibility?: number };
const MIN: Record<string, number> = { squat: 0.2, "forward-lunge": 0.2, "calf-raise": 0.04, "shoulder-flexion": 0.5, "shoulder-abduction": 0.5, "glute-bridge": 20 };
export function rawSignal(ex: string, frames: { t: number; image: P[]; aspect: number }[]): { t: number; v: number }[] {
  const ok = (p?: P) => p && (p.visibility ?? 1) >= 0.5 ? p : null, avg = (a: (number | null)[]) => { const b = a.filter((x): x is number => x !== null); return b.length ? b.reduce((p, c) => p + c, 0) / b.length : null; };
  const y = (f: P[], ids: number[]) => avg(ids.map((i) => ok(f[i])?.y ?? null));
  const torso = frames.flatMap((f) => { const a = ok(f.image[11]) ?? ok(f.image[12]), b = ok(f.image[23]) ?? ok(f.image[24]); return a && b ? [Math.hypot((a.x - b.x) * f.aspect, a.y - b.y)] : []; }).sort((a, b) => a - b), len = torso[torso.length >> 1];
  if (!len) return [];
  return frames.flatMap(({ t, image: f, aspect }) => { let v: number | null = null;
    if (ex === "squat" || ex === "forward-lunge") { const h = y(f, [23, 24]), a = y(f, [27, 28]); v = h !== null && a !== null ? -(a - h) / len : null; }
    else if (ex === "calf-raise") { const a = y(f, [27, 28]), o = y(f, [31, 32]); v = a !== null && o !== null ? (o - a) / len : null; }
    else if (ex.startsWith("shoulder")) { const s = [[11, 15], [12, 16]].flatMap(([p, q]) => { const a = ok(f[p!]), b = ok(f[q!]); return a && b ? [(a.y - b.y) / len] : []; }); v = s.length ? Math.max(...s) : null; }
    else if (ex === "glute-bridge") v = avg([[11, 23, 25], [12, 24, 26]].map(([i, j, k]) => { const a = ok(f[i!]), b = ok(f[j!]), c = ok(f[k!]); if (!a || !b || !c) return null;
      const d = Math.atan2(a.y - b.y, (a.x - b.x) * aspect) - Math.atan2(c.y - b.y, (c.x - b.x) * aspect), g = Math.abs((d * 180) / Math.PI) % 360; return g > 180 ? 360 - g : g; }));
    return v === null ? [] : [{ t, v }]; });
}
type Input = { t: number; people: number[][] }[];
export function run(ex: string, input: Input) {
  const def = getExercise(ex)!, subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, startFootRoom: 0.9 });
  let prev: { t: number; aspect?: number } | null = null, placedAt: number | null = null, lost = 0; const t0 = input[0]?.t ?? 0, log: string[] = [], dropped: string[] = []; let why = "";
  const s = (t: number) => ((t - t0) / 1000).toFixed(1);
  for (const f of input) {
    let raw = subject.select(f.people.map((p) => unpackDiagFrame(p)) as never) as any;
    if (!raw || subject.held) { tr.miss(); lost++; continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true };
    if (raw.reacquired) bad.reset();
    if (resetDisplay(prev as never, raw, raw.reacquired)) sm.reset();
    prev = { t: raw.t, aspect: raw.aspect };
    for (const e of tr.update(sm.apply(bad.apply(raw))) as any[]) {
      if (e.type === "placement" && e.ok) placedAt ??= raw.t;
      if (e.type === "discarded") dropped.push(`${s(e.startMs)}-${s(e.endMs)} ${e.reason}`);
      const m = e.type === "placement" || e.type === "view" || e.type === "visibility" ? `${e.type} ${e.ok ? "ok" : "stop"}${e.issue ? " " + (typeof e.issue === "string" ? e.issue : JSON.stringify(e.issue)) : ""}${e.ok ? "" : e.want ? " want " + e.want : e.missing?.length ? " " + e.missing.join("+") : ""}` : e.type === "framing" ? `framing ${typeof e.issue === "string" ? e.issue : JSON.stringify(e.issue)}` : e.type.startsWith("baseline") ? e.type : "";
      if (m && m !== why) { log.push(`${s(raw.t)} ${m}`); why = m; }
    }
  }
  const r = tr.finish(), to = (x: (typeof r.reps)[number], kind: Attempt["kind"]): Attempt => ({ start: x.startMs, end: x.endMs, side: x.side, kind, share: x.progress, range: null, sure: "-" });
  const attempts = [...r.reps.map((x) => to(x, x.full ? "valid" : "partial")), ...r.uncertain.map((x) => to(x, "unsure"))].sort((a, b) => a.start - b.start);
  return { attempts, small: r.small?.length ?? 0, startedAt: placedAt === null ? null : (placedAt - t0) / 1000, seconds: ((input.at(-1)?.t ?? t0) - t0) / 1000, lost: input.length ? lost / input.length : 1, log, dropped };
}
const gz = (p: string) => JSON.parse(gunzipSync(readFileSync(p)).toString()), tsv = (p: string) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
export function loadSet(s: { dir: string; map: string; labels: string }) {
  const map = new Map(tsv(s.map).map((r) => [r[0]!, r[1]!]));
  return tsv(s.labels).map((r) => { if (!map.has(r[0]!)) throw Error("no exercise for " + r[0] + ": a labelled recording is never left out"); const f = join(s.dir, r[0] + ".pf.json.gz"); if (!existsSync(f)) throw Error("no readings for " + r[0]); const j = gz(f);
    return { id: r[0]!, n: Number(r[1]), wrong: /WRONG/.test(r[2] ?? ""), ex: map.get(r[0]!)!, input: (j.frames as number[][]).map((a, i) => ({ t: a[0]!, people: a.length > 1 ? [a, ...(j.extra?.[i] ?? [])] : [] })) as Input }; });
}
if (import.meta.filename === process.argv[1]) {
  const cfg = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { sets: { dir: string; map: string; labels: string }[]; phone: { file: string; run: number; exercise: string; count?: number }[] };
  const [down, own] = [loadSet(cfg.sets[0]!), loadSet(cfg.sets[1]!)];
  const phone = cfg.phone.flatMap((p, i) => p.count === undefined ? [] : [{ id: `phone-${i + 1}`, n: p.count, wrong: false, ex: p.exercise, input: (gz(p.file).runs[p.run].frames as { start: number; pf?: number[] | null }[]).map((f) => ({ t: f.start, people: f.pf ? [f.pf] : [] })) as Input }]);
  const notes: string[] = [];
  const table = (title: string, rows: typeof down, join2: boolean) => {
    console.log(`\n## ${title}\n\n| Recording | Exercise | True | Counted | Partial | Unsure | Missed | Extra | Started at, of length (s) | Raw points: movements |\n|---|---|---|---|---|---|---|---|---|---|`);
    const sum: Split = { counted: 0, partial: 0, unsure: 0, missed: 0, extra: 0 }; let total = 0, exact = 0, shown = 0, checked = 0, rawExact = 0;
    for (const c of rows) { const r = run(c.ex, c.input), a = join2 ? together(r.attempts) : r.attempts, k = (x: string) => a.filter((y) => y.kind === x).length, q = split(c.n, k("valid"), k("partial"), k("unsure"));
      const raw = MIN[c.ex] === undefined ? null : cycles(rawSignal(c.ex, c.input.filter((f) => f.people.length).map((f) => unpackDiagFrame(f.people[0]!) as never)), MIN[c.ex]!);
      for (const key of Object.keys(sum) as (keyof Split)[]) sum[key] += q[key]; total += c.n; if (k("valid") === c.n) exact++; if (raw) { checked++; if (Math.abs(raw.count - c.n) <= 1) shown++; if (raw.count === c.n) rawExact++; }
      console.log(`| ${c.id} | ${c.ex} | ${c.n} | ${q.counted} | ${q.partial} | ${q.unsure} | ${q.missed} | ${q.extra} | ${r.startedAt === null ? "never" : r.startedAt.toFixed(1)} of ${r.seconds.toFixed(0)} | ${raw ? raw.count : "not checked"} |`);
      if (q.missed) notes.push(`**${c.id}**, missed ${q.missed} of ${c.n}. Person absent or withheld ${Math.round(100 * r.lost)} %. Small ${r.small}. Engine attempts at: ${r.attempts.map((x) => `${((x.start - c.input[0]!.t) / 1000).toFixed(1)}-${((x.end - c.input[0]!.t) / 1000).toFixed(1)}`).join(", ") || "none"}. Raw points, middle of each: ${raw ? raw.at.map((t) => ((t - c.input[0]!.t) / 1000).toFixed(1)).join(", ") || "none" : "not checked"}. Dropped: ${r.dropped.join("; ") || "none"}. Log: ${r.log.slice(0, 14).join("; ") || "nothing"}`); }
    console.log(`| **Total** | | **${total}** | **${sum.counted}** | **${sum.partial}** | **${sum.unsure}** | **${sum.missed}** | **${sum.extra}** | exact ${exact} of ${rows.length} | exact ${rawExact}, within 1: ${shown}, of ${checked} |`); };
  table("A. Downloaded clips with movements", down.filter((c) => c.n), true); table("B. Downloaded clips with nothing to count", down.filter((c) => !c.n), true);
  table("C. Owner's correct recordings (each arm and leg counted)", own.filter((c) => !c.wrong), false); table("C-wrong. Owner's wrong versions (true = movements to count as complete = 0)", own.filter((c) => c.wrong).map((c) => ({ ...c, n: 0 })), false);
  table("D. Phone sessions counted by a person", phone, false);
  console.log("\n## What stopped each missed movement (engine's own log, seconds)\n"); for (const n of notes) console.log("- " + n);
}
