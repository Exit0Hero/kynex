// DEVELOPMENT ONLY (23 Dec 2026): why does the engine count little or nothing on a clip? Replays every clip through
// the same patient path as eval-videos.ts / trace-clip.ts and reports, per clip, the share of the clip's time spent
// in each refusing state (any tracker event with ok=false, until the matching ok=true), time withheld by subject
// selection, and the counted reps. Uses no labels; says where the engine stopped, not whether it was right to.
// usage: node bench/camera/refusal-audit.ts <poses dir> <map.tsv: id \t exercise ...> [out.md]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor, headFramingEligible, type TrackerEvent } from "../../lib/motion-experimental/src/tracker.ts";
// HEAD_FRAMING=1 (23 Dec 2026 investigation): neck exercises use head-and-shoulders framing and anchoring.
const HEAD = process.env.HEAD_FRAMING === "1";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { resetDisplay, type Stamp } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
const [dir, mapFile, out] = process.argv.slice(2);
if (!dir || !mapFile) throw new Error("usage: refusal-audit.ts <poses dir> <map.tsv> [out.md]");
const rows: string[] = [];
const totals = new Map<string, number>();
for (const line of readFileSync(mapFile, "utf8").split(/\r?\n/)) {
  const [id, ex] = line.split("\t");
  if (!id || !ex || id.startsWith("#")) continue;
  const def = getExercise(ex), file = join(dir, `${id}.pf.json.gz`);
  if (!def || !existsSync(file)) continue;
  const j = JSON.parse(gunzipSync(readFileSync(file)).toString()) as { frames: number[][]; extra?: Record<string, number[][]> };
  const head = HEAD && headFramingEligible(def);
  const subject = new SubjectContinuity({ multiple: "continuity", anchor: head ? "head-shoulders" : "torso" }), integrity = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(def, { placement: true, resetCycleOnReacquisition: true, framing: head ? "head" : framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true } as never);
  const off = new Map<string, number | null>(), spent = new Map<string, number>();
  let previous: Stamp | null = null, withheld = 0, empty = 0, lastT = 0, firstT: number | null = null, placedAt: number | null = null;
  const step = 1000 / 15;
  const close = (k: string, t: number) => { const s = off.get(k); if (s != null) { spent.set(k, (spent.get(k) ?? 0) + (t - s)); off.set(k, null); } };
  for (const [fi, a] of j.frames.entries()) {
    if (a.length <= 1) { subject.select([]); tr.miss(); empty++; continue; }
    const t = a[0]!; lastT = t; firstT ??= t;
    const chosen = subject.select([unpackDiagFrame(a), ...(j.extra?.[fi] ?? []).map((e) => unpackDiagFrame(e))]);
    if (!chosen) { tr.miss(); withheld++; continue; }
    let raw = subject.needsReadiness ? { ...chosen, reacquired: true } : chosen;
    if (raw.reacquired) integrity.reset();
    if (resetDisplay(previous, raw, raw.reacquired)) sm.reset();
    previous = { t: raw.t, aspect: raw.aspect };
    raw = integrity.apply(raw);
    const fr = sm.apply(raw);
    for (const e of tr.update(fr) as (TrackerEvent & { ok?: boolean })[]) {
      if (typeof e.ok !== "boolean") continue;
      if (e.type === "placement" && e.ok) placedAt ??= fr.t;
      if (!e.ok) { if (off.get(e.type) == null) off.set(e.type, fr.t); } else close(e.type, fr.t);
    }
  }
  for (const k of off.keys()) close(k, lastT);
  const res = tr.finish() as { reps: { full: boolean }[] };
  const dur = Math.max(1, lastT - (firstT ?? 0) + step) + empty * step;
  const pct = (ms: number) => Math.round((100 * ms) / dur);
  const kinds = [...spent.entries()].filter(([, ms]) => ms > 0).sort((x, y) => y[1] - x[1]);
  const top = placedAt === null ? "never placed" : kinds[0] && pct(kinds[0][1]) >= 25 ? kinds[0][0] : withheld * step / dur >= 0.25 ? "withheld" : "-";
  totals.set(`${ex}|${top}`, (totals.get(`${ex}|${top}`) ?? 0) + 1);
  rows.push(`| ${id} | ${ex} | ${res.reps.filter((r) => r.full).length} | ${placedAt === null ? "no" : (placedAt / 1000).toFixed(1) + " s"} | ${kinds.map(([k, ms]) => `${k} ${pct(ms)} %`).join(", ") || "-"} | ${pct(withheld * step)} % | ${pct(empty * step)} % | **${top}** |`);
}
const md = ["| clip | exercise | full reps | placed at | time refused, by state | withheld (subject) | no person | main blocker (>= 25 % of the clip) |", "|---|---|---|---|---|---|---|---|", ...rows, "", "Main blocker by exercise:", ...[...totals.entries()].sort().map(([k, n]) => `- ${k.replace("|", ": ")} = ${n}`)].join("\n");
if (out) writeFileSync(out, md + "\n");
console.log(md);
