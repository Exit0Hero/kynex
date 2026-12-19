/**
 * R5 (camera reconciliation, 19 Dec 2026): "Try it with the camera" (Care > Learn and the staff library) uses the same
 * engine gate as a prescribed session (`useMotionEngine`, engine.ts). Before, it imported the original engine directly, so
 * test accounts never exercised the experimental engine outside a prescribed session.
 *
 * - Real patients and staff: exactly what Try it did before: the original tracker, coach and exercise definition, and
 *   `useCamera` without an engine (original smoother and switches).
 * - Test accounts on the experimental engine: the experimental tracker, coach and exercise definition, and the engine
 *   (with its switches) passed to `useCamera`, as in ExerciseRun.
 * - Engine not resolved yet (account loading): null; nothing may start.
 */
import * as original from "@kynex/motion";
import * as experimental from "@kynex/motion-experimental";
import type { MotionEngine } from "./engine.ts";

type Def = original.ExerciseDefinition;

export interface TryItEngine {
  routed: boolean;
  /** The definition the tracker measures with (the engine's own; screen texts keep using the page's definition). */
  def: Def;
  makeTracker: (options: ConstructorParameters<typeof original.ExerciseTracker>[1]) => original.ExerciseTracker;
  makeCoach: () => original.VoiceCoach;
  /** Passed to useCamera; undefined keeps the original camera path unchanged. */
  camera: MotionEngine | undefined;
}

export function tryItEngine(engine: Pick<MotionEngine, "choice" | "ExerciseTracker" | "getExercise"> | null, def: Def): TryItEngine | null {
  if (!engine) return null;
  const routedDef = engine.choice === "experimental" ? engine.getExercise(def.id) : undefined;
  // Fail closed: an experimental engine without this exercise falls back to the original path.
  if (engine.choice !== "experimental" || !routedDef) {
    return {
      routed: false,
      def,
      makeTracker: (o) => new original.ExerciseTracker(def, o),
      makeCoach: () => new original.VoiceCoach(),
      camera: undefined,
    };
  }
  const Tracker = engine.ExerciseTracker;
  return {
    routed: true,
    def: routedDef,
    makeTracker: (o) => new Tracker(routedDef, o),
    makeCoach: () => new experimental.VoiceCoach() as unknown as original.VoiceCoach,
    camera: engine as MotionEngine,
  };
}
