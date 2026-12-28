/**
 * Runs a sequence through a landmark filter and the experimental ExerciseTracker exactly as the app feeds it (one frame
 * at a time, frames without a pose skipped). The tracker and exercise definitions are the engine's own; only the filter
 * is swapped. Placement is off for synthetic input (the person is generated in place) and on for app recordings.
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor, type TrackerEvent } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { hiddenLandmarks } from "../../lib/motion-experimental/src/geometry.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import * as original from "../../lib/motion/src/index.ts";
import { LimbSwapGuard } from "../../lib/motion-experimental/src/limb-swap.ts";

export interface FrameFilter {
  apply(f: PoseFrame): PoseFrame;
  reset(): void;
}

export interface PipelineOptions {
  filter?: FrameFilter | null;
  placement?: boolean;
  /** Rep peak refinement (TrackerOptions.peakRefinement); the filter must keep unsmoothed landmarks. */
  peakRefinement?: boolean;
  /** Extra experimental tracker options (e.g. sideContinuity). */
  trackerOptions?: Record<string, unknown>;
  /** Limb swap guard (lib/motion-experimental limb-swap.ts) applied before the filter. */
  swapGuard?: boolean;
  /** H13 restore mode of the limb swap guard (switch limbSwapRestore). */
  swapRestore?: boolean;
  /** Whole-rep identity check (29 Dec 2026, bench/results/2026-12-29-whole-rep/): a full rep spanning a dropped frame is discarded. */
  wholeRep?: boolean;
  /** "original": the reference engine (lib/motion) tracker and exercise definitions. Default "experimental". */
  engine?: "original" | "experimental";
}

export interface PredRep {
  startMs: number;
  endMs: number;
  full: boolean;
  side: "left" | "right" | null;
  peak: number;
}

export interface PipelineOutput {
  reps: PredRep[];
  events: (TrackerEvent & { at: number })[];
  /** The metric as the tracker sees it (per side), NaN where its landmarks are hidden. */
  trace: { t: number; l: number; r: number }[];
  /** The filtered frames (for landmark jitter). */
  frames: PoseFrame[];
  /** Mean wall time per frame for filter + tracker, ms (host machine; not a device number). */
  hostMsPerFrame: number;
}

export function runPipeline(exercise: string, frames: Iterable<PoseFrame | null>, opts: PipelineOptions = {}): PipelineOutput {
  if (opts.swapGuard || opts.swapRestore) {
    // Only the groups whose sides matter for the exercise (one-sided or alternating).
    const d = getExercise(exercise);
    const g = new LimbSwapGuard({ groups: d && d.laterality !== "bilateral" ? ["arms", "legs"] : [], restore: !!opts.swapRestore });
    const src = frames;
    frames = (function* () { for (const f of src) yield f ? g.apply(f).frame : f; })();
  }
  if (opts.engine === "original") return runOriginal(exercise, frames, opts);
  const def = getExercise(exercise);
  if (!def) throw new Error(`unknown exercise ${exercise}`);
  const tracker = new ExerciseTracker(def, {
    ...(opts.placement ? { placement: true, framing: framingFor(def) } : {}),
    ...(opts.peakRefinement ? { peakRefinement: true } : {}),
    ...(opts.trackerOptions ?? {}),
  });
  const filter = opts.filter === undefined ? new PoseSmoother() : opts.filter;
  const events: (TrackerEvent & { at: number })[] = [];
  const trace: PipelineOutput["trace"] = [];
  const out: PoseFrame[] = [];
  let n = 0;
  const t0 = performance.now();
  const doubt: number[] = []; let lastT: number | null = null, gap = false;
  for (const raw of frames) {
    if (!raw) { tracker.miss(); gap = true; continue; }
    if (gap && lastT !== null) doubt.push((lastT + raw.t) / 2);
    gap = false; lastT = raw.t;
    const f = filter ? filter.apply(raw) : raw;
    n++;
    out.push(f);
    for (const e of tracker.update(f)) events.push({ ...e, at: f.t });
    const val = (side: "left" | "right") => {
      if (hiddenLandmarks(f, def.required(side), 0.2).length) return NaN;
      const v = def.metric.compute(f, side, { baseline: null });
      return v === null || !Number.isFinite(v) ? NaN : v;
    };
    trace.push({ t: f.t, l: val("left"), r: val("right") });
  }
  const hostMsPerFrame = n ? (performance.now() - t0) / n : 0;
  const reps: PredRep[] = [];
  for (const e of events) {
    if (e.type !== "rep" && e.type !== "partial") continue;
    if (opts.wholeRep && e.rep.full && doubt.some((d) => d >= e.rep.startMs && d <= e.rep.endMs)) continue;
    reps.push({ startMs: e.rep.startMs, endMs: e.rep.endMs, full: e.rep.full, side: e.rep.side, peak: e.rep.peak });
  }
  return { reps, events, trace, frames: out, hostMsPerFrame };
}

/** The reference engine (lib/motion), same scoring outputs. Its own PoseSmoother unless `filter` is given. */
function runOriginal(exercise: string, frames: Iterable<PoseFrame | null>, opts: PipelineOptions): PipelineOutput {
  const def = original.getExercise(exercise);
  if (!def) throw new Error(`unknown exercise ${exercise} (original engine)`);
  const tracker = new original.ExerciseTracker(def, opts.placement ? { placement: true, framing: original.framingFor(def) } : {});
  const filter = opts.filter === undefined ? new original.PoseSmoother() : opts.filter;
  const events: (TrackerEvent & { at: number })[] = [];
  const trace: PipelineOutput["trace"] = [];
  const out: PoseFrame[] = [];
  let n = 0;
  const t0 = performance.now();
  for (const raw of frames) {
    if (!raw) continue;
    const f = filter ? filter.apply(raw) : raw;
    n++;
    out.push(f);
    for (const e of tracker.update(f as never)) events.push({ ...(e as unknown as TrackerEvent), at: f.t });
    const val = (side: "left" | "right") => {
      if (hiddenLandmarks(f, def.required(side), 0.2).length) return NaN;
      const v = def.metric.compute(f as never, side, { baseline: null });
      return v === null || !Number.isFinite(v) ? NaN : v;
    };
    trace.push({ t: f.t, l: val("left"), r: val("right") });
  }
  const reps: PredRep[] = [];
  for (const e of events) if (e.type === "rep" || e.type === "partial") reps.push({ startMs: e.rep.startMs, endMs: e.rep.endMs, full: e.rep.full, side: e.rep.side, peak: e.rep.peak });
  return { reps, events, trace, frames: out, hostMsPerFrame: n ? (performance.now() - t0) / n : 0 };
}
