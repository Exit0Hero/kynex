/**
 * Movement Intelligence V1, day 2: the unified anatomical interface.
 *
 * Converts one model's native observation (registry.ts contract) into anatomical observations keyed by the EXISTING
 * Phase 6 schema identifiers (extended/schema.ts). Rules:
 *  - Native landmarks are kept (model, native index and name, confidence and its semantics, coordinate space).
 *  - A native point is mapped to a schema identifier only through an explicit table. Points from a model with a
 *    different landmark definition (COCO keypoints, RTMW3D whole-body) are marked "approximate": the same identifier
 *    does NOT mean the same anatomical definition. Native points with no table entry stay unmapped (kept, not forced).
 *  - Status: "observed" (native output passing the model's own documented reliability rule), "uncertain" (native
 *    output that does not pass it, or whose side assignment conflicts), "derived" (the schema's deterministic mean rule
 *    over observed points of ONE model in ONE coordinate space). Identifiers the model could provide but did not are
 *    listed as unavailable. Estimated (proportion-rule) identifiers are never produced here.
 *  - Image-normalised and 3D coordinate spaces are never mixed; points from different models are never averaged.
 */
import { SCHEMA, type PointDef } from "../extended/schema.ts";
import { cropToFrame, type Roi } from "../extended/crop.ts";
import { RELIABLE_VISIBILITY } from "../movement.ts";
import type { CoordinateSpace, ConfidenceKind, LandmarkSet, ModelObservation, ObservedLandmark } from "./registry.ts";

export type Status = "observed" | "uncertain" | "derived";
/** native: the model's own point defines the identifier (schema "exact"); approximate: a nearby or differently defined point. */
export type Correspondence = "native" | "approximate";
export type Layout = "mediapipe-pose-33" | "mediapipe-hand-21" | "mediapipe-face-478" | "coco-17" | "coco-wholebody-133";

export interface AnatomicalPoint {
  id: string;
  status: Status;
  space: CoordinateSpace;
  x: number;
  y: number;
  z?: number;
  modelId: string;
  /** Landmark set the point came from (e.g. "pose", "hand-1-world"). */
  set: string;
  /** Native point (absent for derived points). */
  nativeIndex?: number;
  nativeName?: string;
  confidence?: number;
  confidenceKind: ConfidenceKind;
  correspondence?: Correspondence;
  /** Derived points: the identifiers they were computed from. */
  from?: string[];
  /** Why a point is uncertain. */
  reason?: string;
}

export interface AnatomicalObservation {
  modelId: string;
  layout: Layout;
  frameId: number;
  t: number;
  imageWidth: number;
  imageHeight: number;
  points: AnatomicalPoint[];
  /** Identifiers this model can provide (by its mapping table) that it did not return on this frame. */
  unavailable: string[];
  /** Native points with no schema identifier, kept for reference. */
  unmapped: { set: string; index: number; name: string }[];
}

type Entry = { id: string; correspondence: Correspondence };
type Side = "left" | "right";

// ---- Mapping tables, built from the existing schema (no second copy of the anatomy) ----------------------------
const byModel = (model: "mp-pose" | "mp-face") => {
  const out = new Map<number, Entry>();
  for (const d of SCHEMA) for (const s of d.sources ?? []) if (s.model === model) out.set(s.index, { id: d.id, correspondence: s.correspondence === "exact" ? "native" : "approximate" });
  return out;
};
const POSE_MAP = byModel("mp-pose");
// BlazePose's pinky / index / thumb (17-22) share the hand model's knuckle identifiers but only approximate them.
for (let i = 17; i <= 22; i++) POSE_MAP.set(i, { id: POSE_MAP.get(i)!.id, correspondence: "approximate" });
const FACE_MAP = byModel("mp-face");
/** Hand identifiers are per side in the schema: index -> id for each side. */
const HAND_MAP: Record<Side, Map<number, Entry>> = { left: new Map(), right: new Map() };
for (const d of SCHEMA as readonly PointDef[]) for (const s of d.sources ?? []) {
  if (s.model !== "mp-hand" || (d.side !== "left" && d.side !== "right")) continue;
  HAND_MAP[d.side].set(s.index, { id: d.id, correspondence: s.correspondence === "exact" ? "native" : "approximate" });
}
/** COCO-17 index -> MediaPipe pose index (reuse-pilot coreMap; same table as secondary.COCO_TO_MEDIAPIPE). */
export const COCO17_TO_POSE: readonly number[] = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const COCO_MAP = new Map<number, Entry>(COCO17_TO_POSE.map((p, c) => [c, { id: POSE_MAP.get(p)!.id, correspondence: "approximate" as const }]));
/** COCO-WholeBody foot points (reuse-pilot footIndices): heel and big toe have approximate schema counterparts. */
const WB_FOOT: [number, string][] = [[17, "body.left_foot_index"], [19, "body.left_heel"], [20, "body.right_foot_index"], [22, "body.right_heel"]];
const WB_MAP = new Map<number, Entry>(COCO_MAP);
for (const [i, id] of WB_FOOT) WB_MAP.set(i, { id, correspondence: "approximate" });
// Whole-body hands: 91-111 left, 112-132 right, same 21-point order as MediaPipe Hand. Face 23-90 (68-point layout)
// has no agreed correspondence with the 478-point mesh: left unmapped.
for (const [side, base] of [["left", 91], ["right", 112]] as const) for (const [j, e] of HAND_MAP[side]) WB_MAP.set(base + j, { id: e.id, correspondence: "approximate" });

/** Schema identifier of a MediaPipe pose landmark index (the exercise definitions use these indices). */
export function poseIdOf(index: number): string { const e = POSE_MAP.get(index); if (!e) throw new Error(`no pose landmark ${index}`); return e.id; }

export const LAYOUT_OF: Record<string, Layout> = {
  "mp-pose-full": "mediapipe-pose-33", "movenet-lightning": "coco-17", "movenet-thunder": "coco-17",
  "mp-hand": "mediapipe-hand-21", "mp-face": "mediapipe-face-478", "rtmw3d-x": "coco-wholebody-133",
};

/** Every identifier a layout can provide at all (for the unavailable list). */
export function coverageOf(layout: Layout): string[] {
  const ids = (m: Map<number, Entry>) => [...m.values()].map((e) => e.id);
  const all = layout === "mediapipe-pose-33" ? ids(POSE_MAP) : layout === "coco-17" ? ids(COCO_MAP) : layout === "coco-wholebody-133" ? ids(WB_MAP)
    : layout === "mediapipe-face-478" ? ids(FACE_MAP) : [...ids(HAND_MAP.left), ...ids(HAND_MAP.right)];
  return [...new Set(all)];
}

/** Reliability rule of each confidence kind. Only rules that already exist in the app are used; none are invented. */
function reliability(kind: ConfidenceKind, layout: Layout, l: ObservedLandmark): string | null {
  if (kind === "mp-visibility") return l.confidence !== undefined && l.confidence < RELIABLE_VISIBILITY ? `visibility ${l.confidence.toFixed(2)} below ${RELIABLE_VISIBILITY}` : null;
  // MoveNet: the app's decoder already drops points below its own score floor, so every returned point passed it.
  if (kind === "movenet-score") return null;
  // RTMW3D: no score floor has been validated for this app.
  if (layout === "coco-wholebody-133") return "no validated score floor for this model";
  return null; // hand / face: no per-landmark confidence; the instance was detected
}

const mapFor = (layout: Layout, set: LandmarkSet): Map<number, Entry> | null => {
  switch (layout) {
    case "mediapipe-pose-33": return POSE_MAP;
    case "coco-17": return COCO_MAP;
    case "coco-wholebody-133": return WB_MAP;
    case "mediapipe-face-478": return FACE_MAP;
    case "mediapipe-hand-21": return set.handedness ? HAND_MAP[set.handedness === "Left" ? "left" : "right"] : null;
  }
};

/** Convert one model observation into anatomical observations. Pure: same input, same output. */
export function toAnatomical(obs: ModelObservation, layout: Layout = LAYOUT_OF[obs.modelId]!): AnatomicalObservation {
  if (!layout) throw new Error(`no anatomical layout for model ${obs.modelId}`);
  const points: AnatomicalPoint[] = [];
  const unmapped: AnatomicalObservation["unmapped"] = [];
  // Two hand sets claiming the same side: neither side assignment can be trusted.
  const sideCount = new Map<string, number>();
  for (const s of obs.sets) if (s.handedness && !s.label.endsWith("-world")) sideCount.set(s.handedness, (sideCount.get(s.handedness) ?? 0) + 1);
  for (const set of obs.sets) {
    const map = mapFor(layout, set);
    const sideConflict = set.handedness !== undefined && (sideCount.get(set.handedness) ?? 0) > 1;
    for (const l of set.landmarks) {
      const e = map?.get(l.index);
      if (!e) { unmapped.push({ set: set.label, index: l.index, name: l.name }); continue; }
      const why = sideConflict ? `two hands reported as ${set.handedness}` : reliability(set.confidenceKind, layout, l);
      points.push({
        id: e.id, status: why ? "uncertain" : "observed", space: set.space, x: l.x, y: l.y, ...(l.z !== undefined ? { z: l.z } : {}),
        modelId: obs.modelId, set: set.label, nativeIndex: l.index, nativeName: l.name, ...(l.confidence !== undefined ? { confidence: l.confidence } : {}),
        confidenceKind: set.confidenceKind, correspondence: e.correspondence, ...(why ? { reason: why } : {}),
      });
    }
  }
  points.push(...derive(points, obs.modelId));
  const seen = new Set(points.filter((p) => p.status !== "derived").map((p) => p.id));
  const unavailable = coverageOf(layout).filter((id) => !seen.has(id));
  return { modelId: obs.modelId, layout, frameId: obs.frameId, t: obs.t, imageWidth: obs.imageWidth, imageHeight: obs.imageHeight, points, unavailable, unmapped };
}

/** Schema derived rules (all are means of their inputs), applied per coordinate space and only to observed points. */
function derive(points: AnatomicalPoint[], modelId: string): AnatomicalPoint[] {
  const out: AnatomicalPoint[] = [];
  const spaces = new Set(points.map((p) => p.space));
  for (const space of spaces) {
    const have = new Map<string, AnatomicalPoint>();
    for (const p of points) if (p.space === space && p.status === "observed" && !have.has(p.id)) have.set(p.id, p);
    for (const d of SCHEMA) {
      if (d.kind !== "derived" || !d.from) continue;
      const src = d.from.map((id) => have.get(id));
      if (src.some((p) => !p)) continue;
      const ps = src as AnatomicalPoint[];
      const zs = ps.every((p) => p.z !== undefined);
      // Mixed definitions (native + approximate) in one derived point keep the weaker label.
      const approx = ps.some((p) => p.correspondence === "approximate");
      const p: AnatomicalPoint = { id: d.id, status: "derived", space, x: mean(ps.map((p) => p.x)), y: mean(ps.map((p) => p.y)), modelId, set: ps[0]!.set,
        confidenceKind: ps[0]!.confidenceKind, correspondence: approx ? "approximate" : "native", from: d.from };
      if (zs) p.z = mean(ps.map((q) => q.z!));
      out.push(p);
      have.set(d.id, p); // derived-from-derived (schema order puts inputs first)
    }
  }
  return out;
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

/** Map a regional model's crop-normalised image landmarks back to full-frame normalised coordinates. World sets are untouched. */
export function cropSetToFrame(set: LandmarkSet, roi: Roi, frameW: number, frameH: number): LandmarkSet {
  if (set.space !== "image-normalized") return set;
  return { ...set, landmarks: set.landmarks.map((l) => { const p = cropToFrame({ x: l.x, y: l.y, ...(l.z !== undefined ? { z: l.z } : {}) }, roi, frameW, frameH); return { ...l, x: p.x, y: p.y, ...(p.z !== undefined ? { z: p.z } : {}) }; }) };
}

export interface Disagreement {
  id: string;
  frameId: number;
  a: { modelId: string; status: Status; correspondence?: Correspondence };
  b: { modelId: string; status: Status; correspondence?: Correspondence };
  /** Aspect-correct image distance in source pixels. */
  distancePx: number;
  /** distancePx divided by the image diagonal. */
  relative: number;
  /** True when the two layouts differ and either maps through an approximate correspondence: part of the distance is a definition difference. */
  definitionDiffers: boolean;
}

/**
 * Pairwise image-space disagreement between models on the SAME frame for each identifier both report (observed or
 * derived; uncertain points excluded). No averaging, no "consensus" point. Frames of different size are refused.
 */
export function disagreements(observations: AnatomicalObservation[]): Disagreement[] {
  const byFrame = new Map<number, AnatomicalObservation[]>();
  for (const o of observations) byFrame.set(o.frameId, [...(byFrame.get(o.frameId) ?? []), o]);
  const out: Disagreement[] = [];
  for (const [frameId, list] of byFrame) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i]!, B = list[j]!;
      if (A.modelId === B.modelId) continue;
      if (A.imageWidth !== B.imageWidth || A.imageHeight !== B.imageHeight) throw new Error(`frame ${frameId}: models saw different image sizes`);
      const W = A.imageWidth, H = A.imageHeight, diag = Math.hypot(W, H);
      const pick = (o: AnatomicalObservation) => {
        const m = new Map<string, AnatomicalPoint>();
        for (const p of o.points) if (p.space === "image-normalized" && p.status !== "uncertain" && !m.has(p.id)) m.set(p.id, p);
        return m;
      };
      const pa = pick(A), pb = pick(B);
      for (const [id, p] of pa) {
        const q = pb.get(id);
        if (!q) continue;
        const d = Math.hypot((p.x - q.x) * W, (p.y - q.y) * H);
        out.push({ id, frameId, a: { modelId: A.modelId, status: p.status, correspondence: p.correspondence }, b: { modelId: B.modelId, status: q.status, correspondence: q.correspondence },
          distancePx: d, relative: d / diag, definitionDiffers: A.layout !== B.layout && (p.correspondence === "approximate" || q.correspondence === "approximate") });
      }
    }
  }
  return out;
}
