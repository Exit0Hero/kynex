/**
 * Movement Intelligence V1, day 4C: conservative cross-model person association for a secondary model run on a
 * patient-specific crop (experimental; not identity verification).
 * Reuses the Phase 4 subject check (secondary/arbitration.ts): torso anchors (shoulders, hips), limits of 0.3 (shoulders)
 * and 0.45 (hips) primary torso lengths, score floor MIN_SCORE, leave-one-out (3 of 4 anchors with at least one shoulder
 * and one hip). Crop provenance is required but is only supporting evidence. The anchors used for association are
 * returned so that they are NOT also used to "confirm" the primary (no circular support).
 */
import { MIN_SCORE } from "../secondary/arbitration.ts";
import type { ModelObservation, ObservedLandmark } from "./registry.ts";

export type AssociationDecision = "same" | "different" | "ambiguous" | "insufficient" | "stale";
export interface AssociationResult { decision: AssociationDecision; reason: string; anchorIds: string[]; matched: number; compared: number }
/** Normalised crop (fractions of the source image) the secondary model analysed. */
export interface NormRoi { x: number; y: number; width: number; height: number }

const ANCHORS = [  // [schema id, MediaPipe index, COCO index, limit in torso lengths]
  ["body.left_shoulder", 11, 5, 0.3], ["body.right_shoulder", 12, 6, 0.3], ["body.left_hip", 23, 11, 0.45], ["body.right_hip", 24, 12, 0.45],
] as const;

const byIndex = (o: ModelObservation, n: number) => o.sets.find((s) => s.label === "pose" && s.space === "image-normalized" && s.landmarks.length >= n);
const at = (set: { landmarks: ObservedLandmark[] } | undefined, i: number) => set?.landmarks.find((l) => l.index === i);
const seen = (l: ObservedLandmark | undefined): l is ObservedLandmark => !!l && Number.isFinite(l.x) && Number.isFinite(l.y) && (l.confidence ?? 0) >= MIN_SCORE;

/** primary: MediaPipe pose (33); secondary: COCO-17 run on `roi` of the same frame. */
export function associate(primary: ModelObservation, secondary: ModelObservation, roi: NormRoi | null): AssociationResult {
  const res = (decision: AssociationDecision, reason: string, matched = 0, compared = 0): AssociationResult => ({ decision, reason, anchorIds: ANCHORS.map((a) => a[0]), matched, compared });
  if (secondary.frameId !== primary.frameId || secondary.t !== primary.t) return res("stale", "secondary observation is from another frame");
  if (!roi) return res("insufficient", "no patient-specific crop: a full-frame single-person model picks its own person");
  const P = byIndex(primary, 33), S = secondary.sets.find((s) => s.label === "pose" && s.space === "image-normalized");
  const ax = primary.imageWidth / primary.imageHeight;
  const d = (a: ObservedLandmark, b: ObservedLandmark) => Math.hypot((a.x - b.x) * ax, a.y - b.y);
  const pa = ANCHORS.map((a) => at(P, a[1])), sa = ANCHORS.map((a) => at(S, a[2]));
  if (![0, 1, 2, 3].every((i) => seen(pa[i]))) return res("insufficient", "primary torso anchors not all seen");
  const torso = Math.hypot(((pa[0]!.x + pa[1]!.x - pa[2]!.x - pa[3]!.x) / 2) * ax, (pa[0]!.y + pa[1]!.y - pa[2]!.y - pa[3]!.y) / 2);
  const both = [0, 1, 2, 3].filter((i) => seen(sa[i]));
  if (both.length < 3 || !both.some((i) => i < 2) || !both.some((i) => i >= 2)) return res("insufficient", `only ${both.length} shared torso anchors (need 3 incl. a shoulder and a hip)`, 0, both.length);
  // The secondary's anchors must lie inside the crop it analysed (a point outside means a bad crop or decode).
  if (both.some((i) => { const p = sa[i]!; return p.x < roi.x || p.x > roi.x + roi.width || p.y < roi.y || p.y > roi.y + roi.height; })) return res("different", "secondary anchors outside the analysed crop", 0, both.length);
  const ok = both.filter((i) => d(pa[i]!, sa[i]!) <= ANCHORS[i]![3] * torso);
  // Left/right ordering of the shoulders must agree (a mirrored or other person's skeleton would flip it).
  if (seen(sa[0]) && seen(sa[1]) && Math.sign(pa[0]!.x - pa[1]!.x) !== Math.sign(sa[0]!.x - sa[1]!.x)) return res("ambiguous", "shoulder left/right ordering differs", ok.length, both.length);
  if (ok.length >= 3 && ok.some((i) => i < 2) && ok.some((i) => i >= 2)) return res("same", `${ok.length}/${both.length} torso anchors within the Phase 4 limits, on the patient crop`, ok.length, both.length);
  if (ok.length <= 1) return res("different", `${ok.length}/${both.length} torso anchors match`, ok.length, both.length);
  return res("ambiguous", `${ok.length}/${both.length} torso anchors match (partial: overlapping people or a bad crop)`, ok.length, both.length);
}

/** Pixel crop -> normalised crop. */
export const normRoi = (r: { x: number; y: number; width: number; height: number }, W: number, H: number): NormRoi => ({ x: r.x / W, y: r.y / H, width: r.width / W, height: r.height / H });
