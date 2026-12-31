/**
 * Replays a patient-camera diagnostics file (artifacts/web/src/lib/camera-diag.ts, saved with `?camdiag=1`) through the
 * app's own frame pipeline: subject continuity guard -> readiness -> integrity check -> measurement smoother -> tracker
 * with the app's options (placement, framing, start foot room, peak refinement, reset on re-acquisition).
 *
 *   node bench/camera/replay-diag.ts <diag.json.gz> <exercise> [--brief]
 *
 * Limits: the file keeps only the frames the live guard delivered (withheld frames are null here), so the guard's
 * recovery runs a few frames later than live. Compare the baseline with the live count before trusting a difference.
 * Private recordings stay outside the repository; this prints counts and times only.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { ReacquisitionReadiness } from "../../artifacts/web/src/lib/camera-continuity.ts";

const [file, exercise, ...flags] = process.argv.slice(2);
if (!file || !exercise) throw new Error("usage: replay-diag.ts <diag.json.gz> <exercise> [--brief]");
const brief = flags.includes("--brief");
const doc = JSON.parse(gunzipSync(readFileSync(file)).toString());
const run = (doc.runs as { frames: { start: number; pf?: number[] | null }[]; events: { t: number; kind: string; value: unknown }[] }[]).filter((r) => r.frames.length)[Number(process.env.RUN ?? 0)]!;
const t0 = run.frames[0]!.start;
const def = getExercise(exercise)!;
const tracker = new ExerciseTracker(def, {
  placement: true, framing: framingFor(def), startFootRoom: process.env.FOOT_ROOM ? Number(process.env.FOOT_ROOM) : START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true,
  ...(brief ? { briefGapResume: true } : {}),
  // OPTS='{"holdInterpolation":true}' adds tracker options (offline evaluation of switches that are off for patients).
  ...(process.env.OPTS ? JSON.parse(process.env.OPTS) : {}),
} as never);
const subject = new SubjectContinuity({ multiple: "continuity", ...(brief ? { briefResume: true } : {}) } as never);
const integrity = new PoseIntegrity();
// Patients run with repPeakRefinement on (EXPERIMENTAL_SWITCHES), so the smoother keeps the unsmoothed landmarks the
// refinement reads (pose.ts). Without this the replay counted the same reps but read peaks lower than the phone (27 Dec).
const smoother = new PoseSmoother({ keepUnsmoothed: true, ...(process.env.SMOOTH ? JSON.parse(process.env.SMOOTH) : {}) } as never);
const readiness = new ReacquisitionReadiness(false);
const reps: string[] = [];
let briefResumes = 0;
let lastTrace = -1;
for (const fr of run.frames) {
  const cand = fr.pf ? [unpackDiagFrame(fr.pf)] : [];
  const sel = subject.select(cand);
  if (!sel) { tracker.miss(); continue; }
  if (subject.needsReadiness) readiness.require();
  if ((subject as unknown as { briefResumed?: boolean }).briefResumed) briefResumes++;
  if (readiness.pending) { integrity.reset(); smoother.reset(); }
  const checked = integrity.apply(sel);
  const smoothed = smoother.apply(checked);
  const f = readiness.deliver(smoothed) as PoseFrame & { briefGap?: boolean };
  if ((subject as unknown as { briefResumed?: boolean }).briefResumed) f.briefGap = true;
  const evs = tracker.update(f);
  // TRACE=1 (26 Dec 2026, counting-stops investigation): tracker status twice a second and every event, to stderr.
  if (process.env.TRACE) {
    const tt = (fr.start - t0) / 1000;
    if (Math.floor(tt * 2) !== lastTrace) { lastTrace = Math.floor(tt * 2); const sn = tracker.snapshot(); console.error(`${tt.toFixed(1)}s ${sn.status} phase=${sn.phase} prog=${sn.progress.toFixed(2)} values=${JSON.stringify(Object.fromEntries(Object.entries(sn.values).map(([k, v]) => [k, v == null ? v : Math.round(v as number)])))} notCounting=${JSON.stringify(sn.notCounting)} rej=${JSON.stringify(sn.lastRejection)} reps=${sn.reps.full}/${sn.reps.total}`); }
    for (const e of evs) console.error(`${tt.toFixed(1)}s EVENT ${JSON.stringify(e).slice(0, 200)}`);
  }
  for (const e of evs) {
    if (e.type === "rep") reps.push(`${((e.rep.startMs - t0) / 1000).toFixed(1)}${e.rep.side ? e.rep.side[0] : ""}${e.rep.full ? "" : "p"}`);
  }
}
// MOVES=<file.tsv> (27 Dec 2026, measurement audit): every movement the engine saw, one row each, for comparing with
// what a screen recording shows: outcome, furthest value (exercise unit) and share of the target, time held at the top
// against the time needed, form faults, and tracking confidence (share of frames seen, longest gap, level) as the
// engine judged it. Small movements = started but never an attempt. Times in s from the first frame.
if (process.env.MOVES) {
  const res = tracker.finish();
  const s = (ms: number) => ((ms - t0) / 1000).toFixed(1);
  const rows: string[][] = [["start", "end", "side", "outcome", "peak", "of target", "held ms", "hold needed ms", "faults", "confidence", "reason"]];
  const conf = (r: { analysis?: { confidence?: { seen?: number; maxGapMs?: number; level?: string } } }) => { const c = r.analysis?.confidence; return c ? `${c.level} (seen ${Math.round((c.seen ?? 0) * 100)} %, gap ${c.maxGapMs} ms)` : "-"; };
  for (const r of res.reps) rows.push([s(r.startMs), s(r.endMs), r.side ?? "-", r.classification ?? (r.full ? "completed" : "partial"), r.peak.toFixed(1), `${Math.round(r.progress * 100)} %`, String(Math.round(r.heldMs)), String(def.reps?.holdMs ?? 0), r.faults.join("+") || "-", conf(r as never), r.full ? "-" : r.progress < (def.reps?.full ?? 0.85) ? "range not reached" : "not held long enough"]);
  for (const r of res.uncertain) rows.push([s(r.startMs), s(r.endMs), r.side ?? "-", "not confirmed", r.peak.toFixed(1), `${Math.round(r.progress * 100)} %`, String(Math.round(r.heldMs)), String(def.reps?.holdMs ?? 0), r.faults.join("+") || "-", "-", r.uncertainReason ?? "-"]);
  for (const m of res.small ?? []) rows.push([s(m.startMs), s(m.endMs), m.side ?? "-", "small movement", m.peak.toFixed(1), `${Math.round(m.progress * 100)} %`, "-", "-", "-", "-", m.reason]);
  rows.splice(1, rows.length - 1, ...rows.slice(1).sort((a, b) => Number(a[0]) - Number(b[0])));
  writeFileSync(process.env.MOVES, rows.map((r) => r.join("\t")).join("\n") + "\n");
}
const live = run.events.filter((e) => e.kind === "rep-analysis").map((e) => (((e.value as { start: number }).start - t0) / 1000).toFixed(1));
console.log(`live ${live.length}: ${live.join(" ")}`);
console.log(`replay${brief ? " (brief resume on)" : ""} ${reps.length}: ${reps.join(" ")}${brief ? `  [brief resumes ${briefResumes}]` : ""}`);
// Assessment coverage (28 Dec 2026): seconds in each tracker status over the replayed run (diagnostics only).
{
  const c = tracker.peek().coverage;
  if (c) console.log(`coverage: assessable ${Math.round(c.assessableShare * 100)} % | ${Object.entries(c.ms).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)} s`).join(", ")} | tracking gaps ${c.trackingGaps}, re-acquired ${c.reacquisitions}`);
}
