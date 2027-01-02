// Six separate scorecards, 31 Dec 2026 (RECORDED VIDEO and recorded phone sessions). Rules: bench/results/2026-12-31-scorecards/CRITERIA.md.
// Reads the engine's own attempt records; adds no new judgement. Clip names and numbers only.
//   node bench/camera/scorecards.ts <config.json>   (same config as simplify.ts; first set = downloaded clips, second = owner's recordings)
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

export type Attempt = { start: number; end: number; side: string | null; kind: "valid" | "partial" | "unsure"; share: number; range: number | null; sure: string; faults?: string[]; unchecked?: string[] };
/** Left and right moving together (overlap at least half of the shorter) are one movement; it is valid if either side was. */
export function together(a: Attempt[]): Attempt[] {
  const out: Attempt[] = [];
  for (const x of [...a].sort((p, q) => p.start - q.start)) {
    const y = out.find((o) => o.side && x.side && o.side !== x.side && Math.min(o.end, x.end) - Math.max(o.start, x.start) >= 0.5 * Math.min(o.end - o.start, x.end - x.start));
    if (!y) out.push({ ...x }); else { y.side = null; y.start = Math.min(y.start, x.start); y.end = Math.max(y.end, x.end); if (x.kind === "valid" || (x.kind === "partial" && y.kind === "unsure")) y.kind = x.kind; }
  }
  return out;
}
/** One attempt to one labelled time (ms), slack ms either side, nearest middle first in time order. */
export function match(a: Attempt[], times: number[], slack: number): { hit: number; missed: number; extra: number } {
  const free = new Set(times); let hit = 0;
  for (const x of a) { const c = [...free].filter((t) => t >= x.start - slack && t <= x.end + slack).sort((p, q) => Math.abs(p - (x.start + x.end) / 2) - Math.abs(q - (x.start + x.end) / 2))[0]; if (c !== undefined) { free.delete(c); hit++; } }
  return { hit, missed: free.size, extra: a.length - hit };
}
type Input = { t: number; people: number[][] }[];
function run(ex: string, input: Input, narrow: boolean) {
  const def = getExercise(ex)!, subject = new SubjectContinuity({ multiple: "continuity" }), bad = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), resetCycleOnReacquisition: true, peakRefinement: true, ...(narrow && !def.metric.baselineOf ? {} : { startFootRoom: 0.9 }) });
  let prev: { t: number; aspect?: number } | null = null, placed = false;
  for (const f of input) {
    let raw = subject.select(f.people.map((p) => unpackDiagFrame(p)) as never) as any;
    if (!raw || subject.held) { tr.miss(); continue; }
    if (subject.needsReadiness) raw = { ...raw, reacquired: true };
    if (raw.reacquired) bad.reset();
    if (resetDisplay(prev as never, raw, raw.reacquired)) sm.reset();
    prev = { t: raw.t, aspect: raw.aspect };
    for (const e of tr.update(sm.apply(bad.apply(raw)))) if (e.type === "placement" && e.ok) placed = true;
  }
  const r = tr.finish(), to = (x: (typeof r.reps)[number], kind: Attempt["kind"]): Attempt => ({ start: x.startMs, end: x.endMs, side: x.side, kind, share: x.progress, range: x.analysis?.rom.excursion ?? null, sure: x.analysis?.confidence.level ?? "-", faults: x.faults, unchecked: x.unassessed ?? [] });
  return { placed, small: r.small?.length ?? 0, attempts: [...r.reps.map((x) => to(x, x.full ? "valid" : "partial")), ...r.uncertain.map((x) => to(x, "unsure"))].sort((a, b) => a.start - b.start) };
}
/** Movement times (s) written in the label notes; the only ones that exist. */
const TIMES: Record<string, number[]> = { "dr-squat-8": [0.9, 3.3, 5.7, 8.1, 10.5, 12.7], "dr-lunges-1": [5.3, 15.5, 25.7], "dr-lunges-12": [5.1, 9.6, 13.7, 18.1], "dr-shoulder-flexion-1": [9, 19, 27], "dr-shoulder-flexion-4": [3, 23, 31, 39] };
if (import.meta.filename === process.argv[1]) {
  const cfg = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as { sets: { dir: string; map: string; labels: string }[]; phone: { file: string; run: number; exercise: string; count?: number; live?: number }[] };
  const gz = (p: string) => JSON.parse(gunzipSync(readFileSync(p)).toString()), sum = (x: number[]) => x.reduce((a, b) => a + b, 0), pc = (a: number, b: number) => (b ? `${a} of ${b} (${Math.round((100 * a) / b)} %)` : "-");
  const tsv = (p: string) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
  const load = (s: (typeof cfg.sets)[number]) => { const map = new Map(tsv(s.map).map((r) => [r[0]!, r[1]!]));
    return tsv(s.labels).filter((r) => map.has(r[0]!)).map((r) => { const f = join(s.dir, r[0] + ".pf.json.gz"), j = existsSync(f) ? gz(f) : (console.log(`MISSING ${r[0]}`), { frames: [] });
      return { id: r[0]!, n: Number(r[1]), note: r[2] ?? "", ex: map.get(r[0]!)!, input: (j.frames as number[][]).map((a, i) => ({ t: a[0]!, people: a.length > 1 ? [a, ...(j.extra?.[i] ?? [])] : [] })) }; }); };
  const all = load(cfg.sets[0]!), neg = (c: { note: string }) => /^negative/.test(c.note), own = load(cfg.sets[1]!), ENG = [["Current", false], ["Foot rule", true]] as const;
  const n = (a: Attempt[], k: Attempt["kind"]) => a.filter((x) => x.kind === k).length;
  for (const [name, narrow] of ENG) {
    const A = all.filter((c) => !neg(c)).map((c) => { const r = run(c.ex, c.input, narrow); return { ...c, ...r, a: together(r.attempts) }; }), B = all.filter(neg).map((c) => ({ ...c, ...run(c.ex, c.input, narrow) })), C = own.map((c) => ({ ...c, ...run(c.ex, c.input, narrow) }));
    console.log(`\n# ${name}\n`);
    const T = A.filter((c) => TIMES[c.id]).map((c) => match(c.a, TIMES[c.id]!.map((t) => t * 1000), 1000)), hit = sum(T.map((m) => m.hit)), ex = sum(T.map((m) => m.extra)), ms = sum(T.map((m) => m.missed));
    console.log(`**1. Detection (${T.length} timed clips):** precision ${pc(hit, hit + ex)}, recall ${pc(hit, hit + ms)}`);
    const line = (label: string, rows: { n: number; got: number }[]) => console.log(`**${label}:** exact ${pc(rows.filter((r) => r.got === r.n).length, rows.length)} clips; of ${sum(rows.map((r) => r.n))} movements missed ${sum(rows.map((r) => Math.max(0, r.n - r.got)))}, extra ${sum(rows.map((r) => Math.max(0, r.got - r.n)))}`);
    const right = C.filter((c) => !/WRONG/.test(c.note)), wrong = C.filter((c) => /WRONG/.test(c.note)), q = (c: { attempts: Attempt[] }) => c.attempts.length;
    line("2. Attempts, A downloaded", A.map((c) => ({ n: c.n, got: c.a.length }))); line("2. Attempts, C owner, five correct recordings", right.map((c) => ({ n: c.n, got: q(c) })));
    line("3. Valid, A downloaded", A.map((c) => ({ n: c.n, got: n(c.a, "valid") }))); line("3. Valid, C owner, five correct recordings", right.map((c) => ({ n: c.n, got: n(c.attempts, "valid") })));
    console.log(`**4. Wrong movements not counted, C:** ${pc(sum(wrong.map((c) => q(c) - n(c.attempts, "valid"))), sum(wrong.map(q)))}`);
    console.log(`**4. B, ${B.length} clips with nothing to count:** valid counts ${sum(B.map((c) => n(c.attempts, "valid")))}, attempts ${sum(B.map(q))}, clips started ${B.filter((c) => c.placed).length}`);
    console.log("\n| Recording | True | Attempts | Valid | Partial | Unsure | Small | Started |\n|---|---|---|---|---|---|---|---|");
    for (const c of A) console.log(`| ${c.id} | ${c.n} | ${c.a.length} | ${n(c.a, "valid")} | ${n(c.a, "partial")} | ${n(c.a, "unsure")} | ${c.small} | ${c.placed ? "yes" : "**no**"} |`);
    for (const c of [...B, ...C]) console.log(`| ${c.id}${/WRONG/.test(c.note) ? " (wrong version)" : ""} | ${/WRONG/.test(c.note) ? "0 valid" : c.n} | ${q(c)} | ${n(c.attempts, "valid")} | ${n(c.attempts, "partial")} | ${n(c.attempts, "unsure")} | ${c.small} | ${c.placed ? "yes" : "**no**"} |`);
    if (narrow) { console.log("\n**5. Owner's recordings, each movement (output, not accuracy):**\n\n| Recording | Movements: share of target reached, measured range, camera confidence |\n|---|---|");
      for (const c of C) console.log(`| ${c.id} ${c.ex} | ${c.attempts.map((x) => `${x.side ? x.side[0]!.toUpperCase() + " " : ""}${Math.round(100 * x.share)} %, ${x.range ?? "no range"}, ${x.sure}${x.kind === "valid" ? " ✓" : ""}`).join("; ")} |`);
      console.log("\n**Form warnings on the same movements** (does form tell right from wrong?):\n\n| Recording | Movements | With a form warning | Warnings | Checks the camera could not make |\n|---|---|---|---|---|");
      for (const c of C) console.log(`| ${c.id} ${c.ex}${/WRONG/.test(c.note) ? " (wrong version)" : ""} | ${q(c)} | ${c.attempts.filter((x) => x.faults?.length).length} | ${[...new Set(c.attempts.flatMap((x) => x.faults ?? []))].join(", ") || "none"} | ${[...new Set(c.attempts.flatMap((x) => x.unchecked ?? []))].join(", ") || "none"} |`); }
    console.log(`\n**D. Phone sessions** (person's count, phone's count that day, attempts, valid):\n\n| Session | Person | Phone | Attempts | Valid |\n|---|---|---|---|---|`);
    cfg.phone.forEach((p, i) => { const r = run(p.exercise, (gz(p.file).runs[p.run].frames as { start: number; pf?: number[] | null }[]).map((f) => ({ t: f.start, people: f.pf ? [f.pf] : [] })), narrow); console.log(`| ${i + 1} ${p.exercise} | ${p.count ?? "-"} | ${p.live ?? "-"} | ${r.attempts.length} | ${n(r.attempts, "valid")} |`); });
  }
  const at = (x: number[], q: number) => Math.round([...x].sort((a, b) => a - b)[Math.min(x.length - 1, Math.floor(x.length * q))] ?? NaN);
  console.log("\n# 6. Live responsiveness, D (ms)\n\n| Session | Camera to drawn, middle | 95th | Between pictures, middle | 95th |\n|---|---|---|---|---|");
  cfg.phone.forEach((p, i) => { const f = gz(p.file).runs[p.run].frames as { start: number; capture: number; drawn: number }[], d = f.map((x) => x.drawn - x.capture).filter(Number.isFinite), g = f.slice(1).map((x, k) => x.start - f[k]!.start), ok = at(d, 0.5) < 2000;
    console.log(`| ${i + 1} ${p.exercise} | ${ok ? at(d, 0.5) : "clock unusable"} | ${ok ? at(d, 0.95) : "-"} | ${at(g, 0.5)} | ${at(g, 0.95)} |`); });
}
