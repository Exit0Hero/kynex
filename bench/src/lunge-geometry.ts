// Offline engineering observations only. No exercise classifier, clinical limits or
// production imports. A projected distance cannot establish a real 3D floor distance.
import { dist2, img } from "../../lib/motion-experimental/src/geometry.ts";
import { idx, otherSide, type Side } from "../../lib/motion-experimental/src/landmarks.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

export type FacingDirection = "image-left" | "image-right";
export type StandingReference = { projectedLegLength: number; aspect: number };
export type LungeObservation = {
  ankleSeparationLegLengths: number | null;
  lead: Side | null;
  rear: Side | null;
  rearKneeAboveToeLegLengths: number | null;
  unavailable: string[];
};

const MIN_OBSERVATION = 0.5;
const ROLE_RESOLUTION = 0.01; // engineering reporting resolution, not a form/count threshold

function usable(f: PoseFrame, i: number): boolean {
  const p = f.image[i], raw = f.unsmoothed ? f.unsmoothed.image[i] : p;
  const observed = (q: typeof p) => !!q &&
    Number.isFinite(q.x) && Number.isFinite(q.y) && q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1 &&
    (q.visibility ?? 0) >= MIN_OBSERVATION && (q.presence === undefined || q.presence >= MIN_OBSERVATION);
  return !f.reacquired && !f.suspect?.includes(i) && observed(p) && observed(raw);
}

function validAspect(f: PoseFrame): boolean {
  return Number.isFinite(f.aspect) && f.aspect > 0;
}

/** Both legs visible in a separately annotated, fixed-camera standing frame. Not a physical length. */
export function standingLungeReference(f: PoseFrame): StandingReference | null {
  if (!validAspect(f)) return null;
  const lengths: number[] = [];
  for (const side of ["left", "right"] as const) {
    const ids = [idx(side, "Hip"), idx(side, "Knee"), idx(side, "Ankle")];
    if (!ids.every(i => usable(f, i))) return null;
    const [hip, knee, ankle] = ids.map(i => img(f, i));
    const thigh = dist2(hip!, knee!), shin = dist2(knee!, ankle!);
    if (!(thigh > 0 && shin > 0)) return null;
    lengths.push(thigh + shin);
  }
  const projectedLegLength = (lengths[0]! + lengths[1]!) / 2;
  return Number.isFinite(projectedLegLength) && projectedLegLength > 0
    ? { projectedLegLength, aspect: f.aspect } : null;
}

/** Facing is an independent image annotation, not derived from a potentially hidden nose/ear.
 * Rear knee-to-toe is only a vertical image separation; foot contact and floor plane are unverified. */
export function observeLungeGeometry(f: PoseFrame, reference: StandingReference | null, facing: FacingDirection): LungeObservation {
  const result: LungeObservation = {
    ankleSeparationLegLengths: null, lead: null, rear: null, rearKneeAboveToeLegLengths: null, unavailable: [],
  };
  if (!reference || !(reference.projectedLegLength > 0) || !Number.isFinite(reference.projectedLegLength) ||
      !validAspect(f) || reference.aspect !== f.aspect) {
    result.unavailable.push("invalid-standing-reference-or-aspect"); return result;
  }
  if (!usable(f, idx("left", "Ankle")) || !usable(f, idx("right", "Ankle"))) {
    result.unavailable.push("ankles-not-observed"); return result;
  }
  const left = img(f, idx("left", "Ankle")).x;
  const right = img(f, idx("right", "Ankle")).x;
  const signed = (left - right) / reference.projectedLegLength;
  if (!Number.isFinite(signed)) { result.unavailable.push("invalid-projection"); return result; }
  result.ankleSeparationLegLengths = Math.abs(signed);
  if (Math.abs(signed) <= ROLE_RESOLUTION || (facing !== "image-left" && facing !== "image-right")) {
    result.unavailable.push("lead-direction-unresolved"); return result;
  }
  result.lead = signed * (facing === "image-right" ? 1 : -1) > 0 ? "left" : "right";
  result.rear = otherSide(result.lead);
  const knee = idx(result.rear, "Knee"), toe = idx(result.rear, "FootIndex");
  if (!usable(f, knee) || !usable(f, toe)) {
    result.unavailable.push("rear-knee-or-toe-not-observed"); return result;
  }
  const gap = (img(f, toe).y - img(f, knee).y) / reference.projectedLegLength;
  if (Number.isFinite(gap)) result.rearKneeAboveToeLegLengths = gap;
  else result.unavailable.push("invalid-projection");
  return result;
}
