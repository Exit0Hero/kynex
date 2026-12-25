import type { PoseFrame } from "@kynex/motion";
import type { CameraSwitches } from "./camera-switches.ts";

export interface CameraDisplaySmoother {
  apply(frame: PoseFrame): PoseFrame;
  reset(): void;
}

/** Create only from the engine and switches selected at camera start, never from mount-time account state. */
export function sessionDisplaySmoother(
  engine: { DisplaySmoother?: (new () => CameraDisplaySmoother) | null } | undefined,
  switches: Pick<CameraSwitches, "displaySmoothing">,
): CameraDisplaySmoother | null {
  return switches.displaySmoothing && engine?.DisplaySmoother ? new engine.DisplaySmoother() : null;
}
