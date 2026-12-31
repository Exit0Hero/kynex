/** Sprint 3C: one session's measurement stream (tracker's own samples), so detector variants can be compared on the same data. */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import type { MeasureSample } from "../../lib/motion-experimental/src/measurement/episodes.ts";
import { generate, type ScenarioSpec, type Sequence } from "../src/synthetic.ts";

export const LEAD_MS = 10_000;
export function stream(spec: ScenarioSpec): { seq: Sequence; sides: Map<string, MeasureSample[]> } {
  const seq = generate({ leadMs: LEAD_MS, ...spec });
  const sides = new Map<string, MeasureSample[]>();
  const tr = new ExerciseTracker(getExercise(spec.exercise)!, { peakRefinement: true, measurementEpisodes: true, onMeasureSample: (side, s) => { const k = String(side); (sides.get(k) ?? sides.set(k, []).get(k)!).push({ ...s }); } });
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  for (const f of seq.frames) tr.update(filter.apply(f));
  return { seq, sides };
}
