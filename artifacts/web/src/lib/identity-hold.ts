/**
 * EXPERIMENTAL, not wired into the app (H1, 28 Dec 2026; frozen design and criteria in
 * bench/results/2026-12-28-detector-hold/CRITERIA.md). A separate person detector used ONLY as an identity sensor:
 * while another person is near the patient, measurement is suspended (frames reach the tracker as misses), and after
 * 1.5 s with no one near, the existing re-placement readiness is required before counting resumes.
 *
 * It never picks, ranks or recognises anyone, and stores no face or body profile: who the patient is stays with
 * SubjectContinuity. Its only output is "suspend" or "carry on".
 */
import type { PoseFrame } from "@kynex/motion";
import { patientRegion, type DetectorResult, type PersonBox } from "./hybrid-gate.ts";

export const DH_SCORE = 0.3;
export const DH_SELF_IOU = 0.4;
export const DH_ENLARGE = 0.25;
export const DH_RELEASE_MS = 1500;
export const DH_MAX_AGE_MS = 400;

type Box = readonly [number, number, number, number];
const inter = (a: Box, b: readonly number[]) => Math.max(0, Math.min(a[2], b[2]!) - Math.max(a[0], b[0]!)) * Math.max(0, Math.min(a[3], b[3]!) - Math.max(a[1], b[1]!));
const area = (a: readonly number[]) => Math.max(0, a[2]! - a[0]!) * Math.max(0, a[3]! - a[1]!);
const iou = (a: Box, b: readonly number[]) => { const i = inter(a, b); const u = area(a) + area(b) - i; return u > 0 ? i / u : 0; };

export const DH_MAX_INSIDE = 0.5;
export const DH_MAX_CONTAINS = 0.8;
export const DH_MIN_HEIGHT = 0.5;

/**
 * Is someone other than the patient near the patient's picture box? Attempt 2 (CRITERIA-attempt2.md): a box counts only
 * if it is mostly outside the patient's box (not part of the same body), does not swallow the patient's box (not an
 * oversized box around the patient), and is at least half the patient's height (a person at a similar distance).
 */
export function someoneNear(patient: Box, boxes: readonly PersonBox[]): boolean {
  const w = patient[2] - patient[0], h = patient[3] - patient[1];
  const big: Box = [patient[0] - DH_ENLARGE * w, patient[1] - DH_ENLARGE * h, patient[2] + DH_ENLARGE * w, patient[3] + DH_ENLARGE * h];
  const pa = area(patient);
  return boxes.some((b) => {
    if (b[4] < DH_SCORE || iou(patient, b) >= DH_SELF_IOU || inter(big, b) <= 0) return false;
    const i = inter(patient, b), ba = area(b);
    if (ba > 0 && i / ba > DH_MAX_INSIDE) return false;
    if (pa > 0 && i / pa >= DH_MAX_CONTAINS) return false;
    return b[3] - b[1] >= DH_MIN_HEIGHT * h;
  });
}

export class DetectorIdentityHold {
  private latest: DetectorResult | null = null;
  private evaluated: DetectorResult | null = null;
  private lastNear: number | null = null;
  private holding = false;
  /** Set when a hold ends: the caller must require re-placement readiness before counting (then clear it). */
  needsReadiness = false;
  /** Diagnostics. */
  readonly stats = { holds: 0, heldFrames: 0, staleFrames: 0 };

  detector(r: DetectorResult): void {
    if (!this.latest || r.t >= this.latest.t) this.latest = r;
  }

  reset(): void {
    this.latest = this.evaluated = null;
    this.lastNear = null;
    this.holding = false;
    this.needsReadiness = false;
  }

  /** Called once per frame with the frame time and the pose today's chain accepted (or null). True = suspend. */
  hold(t: number, accepted: PoseFrame | null): boolean {
    const r = this.latest;
    const fresh = !!r && t - r.t <= DH_MAX_AGE_MS;
    if (!fresh) this.stats.staleFrames++;
    if (fresh && r !== this.evaluated) {
      const region = patientRegion(accepted);
      if (region && someoneNear(region.box, r!.boxes)) this.lastNear = t;
      this.evaluated = r;
    }
    const want = this.lastNear !== null && t - this.lastNear < DH_RELEASE_MS;
    if (want && !this.holding) this.stats.holds++;
    if (!want && this.holding) this.needsReadiness = true;
    this.holding = want;
    if (want) this.stats.heldFrames++;
    return want;
  }
}
