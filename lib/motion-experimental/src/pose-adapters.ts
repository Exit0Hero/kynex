/** COCO-17 adapter for a single selected subject. No model download, identity selection or depth inference. */
import { buildAnatomicalFrame, type AnatomicalFrame, type ModelPoint } from "./anatomy.ts";
import type { LandmarkName } from "./landmarks.ts";

export const COCO17 = ["nose", "leftEye", "rightEye", "leftEar", "rightEar", "leftShoulder", "rightShoulder", "leftElbow", "rightElbow", "leftWrist", "rightWrist", "leftHip", "rightHip", "leftKnee", "rightKnee", "leftAnkle", "rightAnkle"] as const satisfies readonly LandmarkName[];
export interface PixelKeypoint { x: number; y: number; score?: number }

/** Accept COCO order after undoing any model crop/resize; x/y are in the original decoded frame, not mirrored. */
export function anatomicalFrameFromCoco17(t: number, width: number, height: number, model: string, keypoints: readonly PixelKeypoint[]): AnatomicalFrame {
  if (!Number.isFinite(t) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new RangeError("Invalid frame metadata");
  if (keypoints.length !== 17) throw new RangeError("COCO-17 requires exactly 17 ordered keypoints");
  const input: Partial<Record<LandmarkName, ModelPoint>> = {};
  COCO17.forEach((name, i) => {
    const point = keypoints[i];
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) input[name] = { image: { x: point.x / width, y: point.y / height }, detectorScore: point.score };
  });
  return buildAnatomicalFrame(t, width / height, model, input);
}
