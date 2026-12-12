/**
 * Prescription integrity R1-R6 (docs/PRESCRIPTION-INTEGRITY.md, frozen 12 Dec 2026): the target a saved result records is
 * the one the counting engine actually used. Nothing here chooses a clinical value; both engines' definitions are read
 * as they are, and the experimental engine's range scaling is reproduced from its own RANGE_FACTOR.
 */
import { findExercise } from "@kynex/motion";
import { getExercise as experimentalExercise, RANGE_FACTOR } from "@kynex/motion-experimental";

export type EngineName = "original" | "experimental";
export type RangeLevel = "reduced" | "standard" | "advanced";
/** Both trackers default a rep's completion tolerance to this (lib/motion and lib/motion-experimental tracker.ts). */
const DEFAULT_TOLERANCE = 0.85;

export interface CountedTarget {
  rest: number | null;
  goal: number | null;
  unit: string | null;
  engine: EngineName | null;
  rangeLevel: RangeLevel;
  rangeApplied: boolean | null;
  tolerance: number | null;
  source: "engine-built-in" | null;
  goalReason: string | null;
  /** R3 (clarified): the hold a rep needs at the target (ms), and whether a form fault stops it counting in this engine. */
  holdMs: number | null;
  formBlocksCount: boolean | null;
}

type Rule = { rest?: number; target?: number; full?: number; holdMs?: number };
type Def = { kind: string; metric: { unit: string }; reps?: Rule | null; hold?: { threshold?: number } | null };

/** The target, start level and tolerance the given engine counts against for this exercise and range level. */
export function countedTarget(slug: string, engine: EngineName, rangeLevel: RangeLevel = "standard"): CountedTarget {
  const def = (engine === "experimental" ? experimentalExercise(slug) : findExercise(slug)) as Def | undefined;
  const base = { engine, rangeLevel, source: "engine-built-in" as const };
  if (!def) return { ...base, rest: null, goal: null, unit: null, rangeApplied: false, tolerance: null, goalReason: `the ${engine} engine has no exercise "${slug}"`, holdMs: null, formBlocksCount: null };
  const unit = def.metric.unit;
  if (def.reps && typeof def.reps.target === "number" && typeof def.reps.rest === "number") {
    // Only the experimental tracker applies the range level, and only to the target (tracker.ts FIX-10).
    const applied = engine === "experimental" && rangeLevel !== "standard";
    const goal = applied ? def.reps.rest + (def.reps.target - def.reps.rest) * RANGE_FACTOR[rangeLevel] : def.reps.target;
    return { ...base, rest: def.reps.rest, goal, unit, rangeApplied: applied || (engine === "experimental" && rangeLevel === "standard"), tolerance: def.reps.full ?? DEFAULT_TOLERANCE, goalReason: null, holdMs: def.reps.holdMs ?? 0, formBlocksCount: engine === "original" };
  }
  if (def.hold && typeof def.hold.threshold === "number") return { ...base, rest: null, goal: def.hold.threshold, unit, rangeApplied: false, tolerance: null, goalReason: null, holdMs: null, formBlocksCount: null };
  return { ...base, rest: null, goal: null, unit, rangeApplied: false, tolerance: null, goalReason: `the ${engine} engine defines no movement target for "${slug}"`, holdMs: null, formBlocksCount: null };
}

/**
 * QA D1 (R2/R6): the target saved for one result. Only a camera result that names its engine gets that engine's target;
 * tap-counted results and app builds that report no engine get none, never an engine or tolerance that did not count them.
 */
export function targetForResult(mode: "camera" | "manual", engine: EngineName | null, slug: string, rangeLevel: RangeLevel): CountedTarget {
  if (mode === "camera" && engine) return countedTarget(slug, engine, rangeLevel);
  return { rest: null, goal: null, unit: null, engine: null, rangeLevel, rangeApplied: null, tolerance: null, source: null, holdMs: null, formBlocksCount: null, goalReason: mode === "manual" ? "counted by tapping: no camera target" : "this app build did not report which engine counted" };
}
