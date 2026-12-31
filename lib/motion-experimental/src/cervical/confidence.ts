/** How far one measurement can be trusted, with every reason that lowered it. Engineering limits, not clinical ones. */
export type Confidence = "high" | "moderate" | "low" | "unavailable";
export type CervicalMethod = "3D_HEAD_TORSO" | "2D_FRONTAL" | "2D_SAGITTAL" | "UNAVAILABLE";
const ORDER: Confidence[] = ["unavailable", "low", "moderate", "high"];
export const worst = (...c: Confidence[]): Confidence => ORDER[Math.min(...c.map((x) => ORDER.indexOf(x)))]!;

export interface ConfidenceInput {
  method: CervicalMethod;
  validPercent: number;
  /** Typical visibility of the least visible landmark used. */
  visibility: number;
  /** How far the body is from the view the method needs, degrees; null = not known. */
  viewError: number | null;
  /** Neck movement out of the measured plane, degrees; null = not known. */
  outOfPlane: number | null;
  /** Ear line against eye line, and 2D against 3D, degrees; null = only one was available. */
  eyeEar: number | null;
  methods: number | null;
  /** Frame-to-frame scatter, degrees. */
  scatter: number;
  calibrationSpread: number;
  calibrationValid: boolean;
  /** The trunk's own movement in the measured plane could be seen. */
  trunkSeen: boolean;
  /** False = this method has not passed a known-angle check on real pictures for this movement (see PROVEN). */
  proven: boolean;
  light?: "good" | "poor";
  blur?: "good" | "poor";
}
/**
 * Only the face model's side bend passed a known-angle check on real pictures (docs/cervical/2026-12-31-crom-results.md).
 * The ear line reads low on real tilted heads; the shoulders' turn partly follows the head; nodding was never checked.
 * Everything else stays at low confidence, out of any comparison over time, until it is measured against an instrument.
 */
export const PROVEN: readonly string[] = ["3D_HEAD_TORSO/lateral-flexion"];
export interface ConfidenceResult { level: Confidence; reasons: string[] }

export function confidenceFor(i: ConfidenceInput): ConfidenceResult {
  if (i.method === "UNAVAILABLE") return { level: "unavailable", reasons: ["no-method"] };
  let level: Confidence = "high";
  const reasons: string[] = [];
  const at = (to: Confidence, why: string) => {
    level = worst(level, to);
    reasons.push(why);
  };
  /** Good up to a, moderate up to b, low up to c, then unavailable. */
  const grade = (v: number | null, a: number, b: number, c: number, why: string) => {
    if (v === null || v <= a) return;
    at(v <= b ? "moderate" : v <= c ? "low" : "unavailable", why);
  };
  if (!i.calibrationValid) at("unavailable", "calibration");
  grade(100 - i.validPercent, 10, 30, 50, "missing-frames");
  grade(1 - i.visibility, 0.2, 0.35, 0.5, "visibility");
  grade(i.viewError, 15, 25, 35, "camera-angle");
  grade(i.outOfPlane, 15, 25, i.method === "3D_HEAD_TORSO" ? Infinity : 40, "out-of-plane");
  grade(i.eyeEar, 6, 10, Infinity, "eyes-and-ears-disagree");
  grade(i.methods, 6, 10, Infinity, "methods-disagree");
  grade(i.scatter, 1.5, 3, 8, "unsteady");
  grade(i.calibrationSpread, 1.5, 3, 5, "calibration");
  if (!i.proven) at("low", "method-not-proven");
  if (!i.trunkSeen) at("low", "trunk-not-seen");
  if (i.light === "poor") at("low", "poor-light");
  if (i.blur === "poor") at("low", "blurred");
  // A flat picture is an approximation of a movement in space: never better than moderate.
  if (i.method !== "3D_HEAD_TORSO") at("moderate", "flat-picture");
  return { level, reasons };
}
