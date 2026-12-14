/**
 * Movement Intelligence V1, day 4D: measurement-level comparison of the primary (MediaPipe) and an associated secondary
 * (MoveNet) model. Experimental. It records angular disagreement only; it claims no accuracy and promotes neither model.
 *  - Same frame, and only when association decided "same" (day 4C).
 *  - Image-plane (2D) points only, aspect-corrected to pixels. 3D estimates are never compared with 2D.
 *  - Observed points only (uncertain points skip the measurement).
 *  - The viewpoint must suit the measurement's plane: flexion in a side view, shoulder inclination in a front view,
 *    torso inclination in either (with its plane named). An unknown viewpoint skips everything.
 *  - Approximate landmark definitions (COCO vs MediaPipe) are listed on each record. Measurements built on the
 *    association anchors (shoulders, hips) are flagged, because association already required those to be close.
 */
import type { AnatomicalObservation, AnatomicalPoint } from "./anatomy.ts";
import type { AssociationResult } from "./association.ts";

export type View = "front" | "side" | "unknown";
export interface MeasureRecord {
  measure: "knee-flexion" | "elbow-flexion" | "shoulder-inclination" | "torso-inclination";
  side: "left" | "right" | "midline";
  plane: "sagittal" | "frontal";
  status: "compared" | "skipped";
  reason?: string;
  primaryDeg?: number;
  secondaryDeg?: number;
  differenceDeg?: number;
  approximate: string[];
  usesAssociationAnchors: boolean;
}

type Px = { x: number; y: number };
const DEG = 180 / Math.PI;
/** Interior angle at b, in degrees, clamped. */
export function angleAt(a: Px, b: Px, c: Px): number | null {
  const u = { x: a.x - b.x, y: a.y - b.y }, v = { x: c.x - b.x, y: c.y - b.y };
  const n = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y);
  if (!(n > 0)) return null;
  return Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / n))) * DEG;
}
/** Angle of the line a->b from horizontal, degrees in (-90, 90]. */
const incline = (a: Px, b: Px) => { let d = Math.atan2(b.y - a.y, b.x - a.x) * DEG; if (d > 90) d -= 180; if (d <= -90) d += 180; return d; };
const ANCHORS = new Set(["body.left_shoulder", "body.right_shoulder", "body.left_hip", "body.right_hip"]);

export function compareMeasurements(primary: AnatomicalObservation, secondary: AnatomicalObservation, association: AssociationResult | undefined, view: View): MeasureRecord[] {
  const specs: { measure: MeasureRecord["measure"]; side: MeasureRecord["side"]; plane: MeasureRecord["plane"]; ids: string[] }[] = [];
  for (const s of ["left", "right"] as const) {
    specs.push({ measure: "knee-flexion", side: s, plane: "sagittal", ids: [`body.${s}_hip`, `body.${s}_knee`, `body.${s}_ankle`] });
    specs.push({ measure: "elbow-flexion", side: s, plane: "sagittal", ids: [`body.${s}_shoulder`, `body.${s}_elbow`, `body.${s}_wrist`] });
  }
  specs.push({ measure: "shoulder-inclination", side: "midline", plane: "frontal", ids: ["body.left_shoulder", "body.right_shoulder"] });
  specs.push({ measure: "torso-inclination", side: "midline", plane: view === "front" ? "frontal" : "sagittal", ids: ["body.left_shoulder", "body.right_shoulder", "body.left_hip", "body.right_hip"] });
  const W = primary.imageWidth, H = primary.imageHeight;
  const pick = (o: AnatomicalObservation, id: string) => o.points.find((p) => p.id === id && p.space === "image-normalized" && p.status === "observed");
  return specs.map(({ measure, side, plane, ids }) => {
    const base = { measure, side, plane, approximate: [] as string[], usesAssociationAnchors: ids.some((i) => ANCHORS.has(i)) };
    const skip = (reason: string): MeasureRecord => ({ ...base, status: "skipped", reason });
    if (secondary.frameId !== primary.frameId || secondary.t !== primary.t) return skip("different frames");
    if (secondary.imageWidth !== W || secondary.imageHeight !== H) return skip("different image sizes");
    if (association?.decision !== "same") return skip(`person association ${association?.decision ?? "absent"}`);
    if (view === "unknown") return skip("viewpoint unknown");
    if (measure !== "torso-inclination" && (plane === "sagittal" ? view !== "side" : view !== "front")) return skip(`${plane}-plane measurement needs a ${plane === "sagittal" ? "side" : "front"} view`);
    const P = ids.map((i) => pick(primary, i)), S = ids.map((i) => pick(secondary, i));
    if (P.some((p) => !p)) return skip("primary point uncertain or missing");
    if (S.some((p) => !p)) return skip("secondary point uncertain or missing");
    const px = (p: AnatomicalPoint): Px => ({ x: p.x * W, y: p.y * H });
    const val = (pts: AnatomicalPoint[]): number | null => {
      const q = pts.map(px);
      if (measure === "knee-flexion" || measure === "elbow-flexion") { const a = angleAt(q[0]!, q[1]!, q[2]!); return a === null ? null : 180 - a; }
      if (measure === "shoulder-inclination") return incline(q[1]!, q[0]!);
      const ms = { x: (q[0]!.x + q[1]!.x) / 2, y: (q[0]!.y + q[1]!.y) / 2 }, mh = { x: (q[2]!.x + q[3]!.x) / 2, y: (q[2]!.y + q[3]!.y) / 2 };
      return Math.atan2(ms.x - mh.x, mh.y - ms.y) * DEG; // from vertical, + leaning toward image right
    };
    const a = val(P as AnatomicalPoint[]), b = val(S as AnatomicalPoint[]);
    if (a === null || b === null) return skip("degenerate geometry");
    const approximate = ids.filter((_, k) => P[k]!.correspondence === "approximate" || S[k]!.correspondence === "approximate");
    return { ...base, approximate, status: "compared", primaryDeg: a, secondaryDeg: b, differenceDeg: b - a };
  });
}
