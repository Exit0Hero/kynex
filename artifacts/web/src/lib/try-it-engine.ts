/**
 * R5 (camera reconciliation, 19 Dec 2026): "Try it with the camera" (Care > Learn and the staff library) uses the same
 * engine gate as a prescribed session (`useMotionEngine`, engine.ts). Before, it imported the original engine directly, so
 * test accounts never exercised the experimental engine outside a prescribed session.
 *
 * - Every account uses the experimental tracker, coach, engine configuration and reviewed measurement switches.
 *   Research overrides are selected only by the account-aware engine gate.
 * - Engine not resolved yet (account loading): null; nothing may start.
 */
import * as original from "@kynex/motion";
import * as experimental from "@kynex/motion-experimental";
import type { MotionEngine } from "./engine.ts";
import { trackerCameraOptions } from "./tracker-camera-options.ts";

type Def = original.ExerciseDefinition;

export interface TryItEngine {
  routed: boolean;
  /** The definition the tracker measures with (the engine's own; screen texts keep using the page's definition). */
  def: Def;
  makeTracker: (options: ConstructorParameters<typeof original.ExerciseTracker>[1]) => original.ExerciseTracker;
  makeCoach: () => original.VoiceCoach;
  /** Passed to useCamera; undefined keeps the original camera path unchanged. */
  camera: MotionEngine | undefined;
  /** Match the prescribed-session placement and continuity policy for approved close-up neck practice. */
  subjectAnchor: "torso" | "head-shoulders";
}

export function tryItEngine(engine: Pick<MotionEngine, "choice" | "ExerciseTracker" | "getExercise" | "switches" | "framingFor"> | null, def: Def): TryItEngine | null {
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
      subjectAnchor: "torso",
    };
  }
  const Tracker = engine.ExerciseTracker;
  const headFramed = engine.framingFor(routedDef) === "head";
  return {
    routed: true,
    def: routedDef,
    makeTracker: (o) => new Tracker(routedDef, { ...o, ...trackerCameraOptions(engine.switches),
      ...(headFramed ? ({ placement: true, framing: "head" } as object) : {}),
    }),
    makeCoach: () => new experimental.VoiceCoach() as unknown as original.VoiceCoach,
    camera: engine as MotionEngine,
    subjectAnchor: headFramed ? "head-shoulders" : "torso",
  };
}
