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
  engine: EngineName;
  rangeLevel: RangeLevel;
  rangeApplied: boolean;
  tolerance: number | null;
  source: "engine-built-in";
  goalReason: string | null;
}

type Rule = { rest?: number; target?: number; full?: number };
type Def = { kind: string; metric: { unit: string }; reps?: Rule | null; hold?: { threshold?: number } | null };

/** The target, start level and tolerance the given engine counts against for this exercise and range level. */
export function countedTarget(slug: string, engine: EngineName, rangeLevel: RangeLevel = "standard"): CountedTarget {
  const def = (engine === "experimental" ? experimentalExercise(slug) : findExercise(slug)) as Def | undefined;
  const base = { engine, rangeLevel, source: "engine-built-in" as const };
  if (!def) return { ...base, rest: null, goal: null, unit: null, rangeApplied: false, tolerance: null, goalReason: `the ${engine} engine has no exercise "${slug}"` };
  const unit = def.metric.unit;
  if (def.reps && typeof def.reps.target === "number" && typeof def.reps.rest === "number") {
    // Only the experimental tracker applies the range level, and only to the target (tracker.ts FIX-10).
    const applied = engine === "experimental" && rangeLevel !== "standard";
    const goal = applied ? def.reps.rest + (def.reps.target - def.reps.rest) * RANGE_FACTOR[rangeLevel] : def.reps.target;
    return { ...base, rest: def.reps.rest, goal, unit, rangeApplied: applied || (engine === "experimental" && rangeLevel === "standard"), tolerance: def.reps.full ?? DEFAULT_TOLERANCE, goalReason: null };
  }
  if (def.hold && typeof def.hold.threshold === "number") return { ...base, rest: null, goal: def.hold.threshold, unit, rangeApplied: false, tolerance: null, goalReason: null };
  return { ...base, rest: null, goal: null, unit, rangeApplied: false, tolerance: null, goalReason: `the ${engine} engine defines no movement target for "${slug}"` };
}
