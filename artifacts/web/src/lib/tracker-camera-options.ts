import { HOLD_MS, type TrackerOptions } from "@kynex/motion-experimental";
import type { CameraSwitches } from "./camera-switches.ts";

/** Identical measurement options for practice and prescribed sessions.
 * Placement, clinical prescription, range and session bookkeeping remain the caller's responsibility. */
export function trackerCameraOptions(
  switches: Pick<CameraSwitches, "repPeakRefinement" | "measurementSideContinuity" | "jointJumpAdaptive"> & Partial<Pick<CameraSwitches, "calfStandingReference" | "reacquiredReference" | "sideModeUnassessed" | "wholeRepIdentity" | "measurementEpisodes" | "lungeAnyView" | "marchOneLeg" | "rightMovement" | "exerciseIdentity">>,
): Pick<TrackerOptions, "resetCycleOnReacquisition" | "peakRefinement" | "sideContinuity" | "suspectGraceMs" | "repLocalReference" | "reacquiredReference" | "sideModeUnassessed" | "wholeRepIdentity" | "measurementEpisodes" | "lungeAnyView" | "marchOneLeg" | "rightMovement" | "exerciseIdentity"> {
  return {
    resetCycleOnReacquisition: true,
    ...(switches.repPeakRefinement ? { peakRefinement: true } : {}),
    ...(switches.measurementSideContinuity ? { sideContinuity: true } : {}),
    ...(switches.jointJumpAdaptive ? { suspectGraceMs: HOLD_MS } : {}),
    ...(switches.calfStandingReference ? { repLocalReference: "steadiest" as const } : {}),
    ...(switches.reacquiredReference ? { reacquiredReference: true } : {}),
    ...(switches.sideModeUnassessed ? { sideModeUnassessed: true } : {}),
    ...(switches.wholeRepIdentity ? { wholeRepIdentity: true } : {}),
    ...(switches.measurementEpisodes ? { measurementEpisodes: true } : {}),
    ...(switches.lungeAnyView ? { lungeAnyView: true } : {}),
    ...(switches.marchOneLeg ? { marchOneLeg: true } : {}),
    ...(switches.rightMovement ? { rightMovement: true } : {}),
    ...(switches.exerciseIdentity ? { exerciseIdentity: true } : {}),
  };
}
