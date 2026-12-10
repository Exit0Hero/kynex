/**
 * Final camera sprint, Section 6: what a rep's measurements are and how far the camera view supports them
 * (CAMERA_ROADMAP.md, "Measurement reliability record"). Describes; never corrects. No value here is clinically validated.
 */
export type AnatomicalPlane = "sagittal" | "frontal" | "transverse" | "unknown";
export type AngleSource = "estimated-3d" | "image-2d" | "other";
export type ViewClass = "front" | "diagonal" | "side";
export type Observability = "image-plane" | "partly-depth" | "depth" | "unknown";

export interface MeasurementReliability {
  /** Always a range relative to the person within this session; never an absolute clinical angle. */
  quantity: "relative-range";
  angleSource: AngleSource;
  plane: AnatomicalPlane;
  view: ViewClass | null;
  observability: Observability;
  /** False when the metric cannot see movement in this view (an image-plane metric moving along the camera axis). */
  supported: boolean;
  reason?: string;
  evidence: "measured-view-bias" | "geometric-rule-only";
  clinicallyValidated: false;
}

/** Declared for the eight priority exercises (metric code in exercises/*.ts); others are "unknown" / "other". */
const MEASURES: Record<string, { source: AngleSource; plane: AnatomicalPlane }> = {
  squat: { source: "estimated-3d", plane: "sagittal" },
  "forward-lunge": { source: "estimated-3d", plane: "sagittal" },
  "sit-to-stand": { source: "estimated-3d", plane: "sagittal" },
  "seated-knee-extension": { source: "estimated-3d", plane: "sagittal" },
  "glute-bridge": { source: "estimated-3d", plane: "sagittal" },
  "shoulder-flexion": { source: "estimated-3d", plane: "sagittal" },
  "shoulder-abduction": { source: "estimated-3d", plane: "frontal" },
  "side-bend": { source: "image-2d", plane: "frontal" },
};

/** View bins, body turn in degrees (0 = facing the camera): between the recordings' front, diagonal (37-48) and side (80-84) clips. */
export const VIEW_FRONT_MAX = 30;
export const VIEW_SIDE_MIN = 60;

export function viewOf(turnDeg: number | null): ViewClass | null {
  if (turnDeg === null || !Number.isFinite(turnDeg)) return null;
  const a = Math.abs(turnDeg);
  return a < VIEW_FRONT_MAX ? "front" : a <= VIEW_SIDE_MIN ? "diagonal" : "side";
}

/** Where the movement plane lies relative to the image: a sagittal movement seen from the front happens in depth. */
export function observabilityOf(plane: AnatomicalPlane, view: ViewClass | null): Observability {
  if (!view || plane === "unknown" || plane === "transverse") return "unknown";
  if (view === "diagonal") return "partly-depth";
  const inImage = (plane === "sagittal" && view === "side") || (plane === "frontal" && view === "front");
  return inImage ? "image-plane" : "depth";
}

export function reliabilityOf(exerciseId: string, turnDeg: number | null): MeasurementReliability {
  const m = MEASURES[exerciseId] ?? { source: "other" as const, plane: "unknown" as const };
  const view = viewOf(turnDeg);
  const observability = observabilityOf(m.plane, view);
  const blind = m.source === "image-2d" && observability === "depth";
  return {
    quantity: "relative-range",
    angleSource: m.source,
    plane: m.plane,
    view,
    observability,
    supported: !blind,
    ...(blind ? { reason: "the movement is along the camera axis, which an image-plane measure cannot see" } : {}),
    evidence: exerciseId === "squat" ? "measured-view-bias" : "geometric-rule-only",
    clinicallyValidated: false,
  };
}
