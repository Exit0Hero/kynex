import { START_FOOT_ROOM, type ExerciseDefinition, type TrackerOptions } from "@kynex/motion-experimental";

/**
 * Start-only foot rule (ankles no lower than 0.90 of the picture before the first start). `narrow` (switch narrowFootRule,
 * test link only; owner approved phone testing 31 Dec 2026, not production) keeps it only for exercises measured from a
 * standing reference, such as calf raise. The others may start with low feet, as long as the feet are seen (framing.ts presence test).
 * Evidence: bench/results/2026-12-31-simplification/RESULT.md on feat/sprint-3c-corrective. The engine is unchanged.
 */
export function footRule(def: Pick<ExerciseDefinition, "metric">, narrow: boolean): Pick<TrackerOptions, "startFootRoom"> {
  return narrow && !def.metric.baselineOf ? {} : { startFootRoom: START_FOOT_ROOM };
}
