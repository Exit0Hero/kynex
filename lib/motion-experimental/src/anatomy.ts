/** Diagnostic prototype only. No movement, coaching or clinical decisions use these points. */
import { LM, type LandmarkName } from "./landmarks.ts";
import type { Point3, PoseFrame } from "./types.ts";

export type ImageCoordinates = Pick<Point3, "x" | "y"> & { z: number | null };
type Coordinates = Pick<Point3, "x" | "y" | "z">;
export interface ModelPoint {
  image?: Pick<Point3, "x" | "y" | "visibility" | "presence"> & { z?: number | null };
  world?: Point3;
  /** Native 2D model score; not interchangeable with MediaPipe visibility or presence. */
  detectorScore?: number;
}
export interface AnatomicalPoint {
  provenance: "model-estimated" | "derived" | "unavailable";
  /** Model-specific scores, not calibrated probabilities of anatomical accuracy. */
  visibility: number | null;
  presence: number | null;
  detectorScore: number | null;
  /** Normalized image coordinates; z is not metric depth. */
  image: ImageCoordinates | null;
  /** Model-estimated hip-relative metres for MediaPipe; not validated physical measurements. */
  world: Coordinates | null;
  inFrame: boolean;
  sources: readonly LandmarkName[];
}

/** Geometric references, NOT independently detected joints or vertebrae. */
export const DERIVED_REFERENCES = {
  eyeCenter: ["leftEye", "rightEye"],
  earCenter: ["leftEar", "rightEar"],
  mouthCenter: ["mouthLeft", "mouthRight"],
  shoulderCenter: ["leftShoulder", "rightShoulder"],
  hipCenter: ["leftHip", "rightHip"],
  trunkCenter: ["leftShoulder", "rightShoulder", "leftHip", "rightHip"],
  kneeCenter: ["leftKnee", "rightKnee"],
  ankleCenter: ["leftAnkle", "rightAnkle"],
  leftUpperArmCenter: ["leftShoulder", "leftElbow"],
  rightUpperArmCenter: ["rightShoulder", "rightElbow"],
  leftForearmCenter: ["leftElbow", "leftWrist"],
  rightForearmCenter: ["rightElbow", "rightWrist"],
  leftThighCenter: ["leftHip", "leftKnee"],
  rightThighCenter: ["rightHip", "rightKnee"],
  leftShankCenter: ["leftKnee", "leftAnkle"],
  rightShankCenter: ["rightKnee", "rightAnkle"],
  leftFootCenter: ["leftHeel", "leftFootIndex"],
  rightFootCenter: ["rightHeel", "rightFootIndex"],
  leftHandReference: ["leftWrist", "leftIndex", "leftPinky"],
  rightHandReference: ["rightWrist", "rightIndex", "rightPinky"],
} as const satisfies Record<string, readonly LandmarkName[]>;
export type AnatomicalName = LandmarkName | keyof typeof DERIVED_REFERENCES;
export interface AnatomicalFrame {
  t: number;
  aspect: number;
  model: string;
  points: Record<AnatomicalName, AnatomicalPoint>;
  clinicallyValidated: false;
}

function imageCoordinates(p?: ModelPoint["image"]): ImageCoordinates | null {
  return p && Number.isFinite(p.x) && Number.isFinite(p.y)
    ? { x: p.x, y: p.y, z: typeof p.z === "number" && Number.isFinite(p.z) ? p.z : null }
    : null;
}
function coordinates(p?: Point3): Coordinates | null {
  return p && [p.x, p.y, p.z].every(Number.isFinite) ? { x: p.x, y: p.y, z: p.z } : null;
}
function score(n?: number): number | null {
  return n !== undefined && Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}
function weakest(values: (number | null)[]): number | null {
  return values.some(v => v === null) ? null : Math.min(...values.map(v => v!));
}
function center(values: (Coordinates | null)[]): Coordinates | null {
  if (!values.length || values.some(v => v === null)) return null;
  const n = values.length;
  return { x: values.reduce((s, v) => s + v!.x / n, 0), y: values.reduce((s, v) => s + v!.y / n, 0), z: values.reduce((s, v) => s + v!.z / n, 0) };
}
function imageCenter(values: (ImageCoordinates | null)[]): ImageCoordinates | null {
  if (!values.length || values.some(v => v === null)) return null;
  const n = values.length;
  const z = values.every(v => v?.z !== null) ? values.reduce((s, v) => s + v!.z! / n, 0) : null;
  return { x: values.reduce((s, v) => s + v!.x / n, 0), y: values.reduce((s, v) => s + v!.y / n, 0), z };
}
const inFrame = (p: ImageCoordinates | null): boolean => p !== null && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;

/** Adapters supply only model-estimated canonical names they can actually produce, in PoseFrame coordinate conventions. */
export function buildAnatomicalFrame(t: number, aspect: number, model: string, input: Partial<Record<LandmarkName, ModelPoint>>): AnatomicalFrame {
  const points = {} as Record<AnatomicalName, AnatomicalPoint>;
  for (const name of Object.keys(LM) as LandmarkName[]) {
    const p = input[name];
    const image = imageCoordinates(p?.image), world = coordinates(p?.world);
    points[name] = { provenance: image || world ? "model-estimated" : "unavailable", image, world,
      visibility: image ? score(p?.image?.visibility) : null, presence: image ? score(p?.image?.presence) : null,
      detectorScore: image ? score(p?.detectorScore) : null,
      inFrame: inFrame(image), sources: [name] };
  }
  for (const name of Object.keys(DERIVED_REFERENCES) as (keyof typeof DERIVED_REFERENCES)[]) {
    const sources = DERIVED_REFERENCES[name];
    const parents = sources.map(s => points[s]);
    // Never invent a reference from cropped or missing image parents; weak but available scores propagate unchanged.
    const available = parents.every(p => p.inFrame);
    const image = available ? imageCenter(parents.map(p => p.image)) : null;
    const world = available ? center(parents.map(p => p.world)) : null;
    points[name] = { provenance: image ? "derived" : "unavailable", image, world,
      visibility: image ? weakest(parents.map(p => p.visibility)) : null,
      presence: image ? weakest(parents.map(p => p.presence)) : null,
      detectorScore: image ? weakest(parents.map(p => p.detectorScore)) : null,
      inFrame: inFrame(image), sources };
  }
  return { t, aspect, model, points, clinicallyValidated: false };
}

/** Current MediaPipe adapter. Input arrays are neither mutated nor augmented. */
export function anatomicalFrameFromMediaPipe(frame: PoseFrame): AnatomicalFrame {
  const input: Partial<Record<LandmarkName, ModelPoint>> = {};
  for (const name of Object.keys(LM) as LandmarkName[]) input[name] = { image: frame.image[LM[name]], world: frame.world[LM[name]] };
  return buildAnatomicalFrame(frame.t, frame.aspect, "mediapipe-pose-landmarker", input);
}
