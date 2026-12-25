import { HOLD_MS, type TrackerOptions } from "@kynex/motion-experimental";
import type { CameraSwitches } from "./camera-switches.ts";

/** Identical measurement options for practice and prescribed sessions.
 * Placement, clinical prescription, range and session bookkeeping remain the caller's responsibility. */
export function trackerCameraOptions(
  switches: Pick<CameraSwitches, "repPeakRefinement" | "measurementSideContinuity" | "jointJumpAdaptive">,
): Pick<TrackerOptions, "resetCycleOnReacquisition" | "peakRefinement" | "sideContinuity" | "suspectGraceMs"> {
  return {
    resetCycleOnReacquisition: true,
    ...(switches.repPeakRefinement ? { peakRefinement: true } : {}),
    ...(switches.measurementSideContinuity ? { sideContinuity: true } : {}),
    ...(switches.jointJumpAdaptive ? { suspectGraceMs: HOLD_MS } : {}),
  };
}
