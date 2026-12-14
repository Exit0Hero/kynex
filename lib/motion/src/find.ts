import { getExercise } from "./exercises/index.ts";
import type { ExerciseDefinition } from "./types.ts";
import { getVideoExercise, type VideoExercise } from "./video-exercises.ts";

/** Any exercise a plan can hold: one the camera counts, or one shown by video and counted by tapping. */
export function findExercise(id: string): ExerciseDefinition | VideoExercise | undefined {
  return getExercise(id) ?? getVideoExercise(id);
}
