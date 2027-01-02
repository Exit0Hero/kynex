/**
 * Is this the right movement? One question per picture, decided by majority over the deep part of a repetition (RepRule.proof).
 * true = yes, false = another movement, null = cannot tell here. It can only refuse a count (the repetition becomes "uncertain").
 * Limits and evidence: bench/results/2027-01-02-right-movement/. Draft engineering margins, not clinical thresholds.
 */
import { wld } from "../geometry.ts";
import { idx, LM, type Side } from "../landmarks.ts";
import type { ExerciseDefinition, PoseFrame, RepProof } from "../types.ts";
import { armElevation, joint } from "./helpers.ts";
import { aheadSide } from "./lower.ts";

const mid = (f: PoseFrame, a: number, b: number) => { const p = wld(f, a), q = wld(f, b); return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 }; };
/** Trunk in 3D: its length, and its angle from upright (0 standing, 90 lying). */
function trunk(f: PoseFrame): { len: number; tilt: number } | null {
  const s = mid(f, LM.leftShoulder, LM.rightShoulder), h = mid(f, LM.leftHip, LM.rightHip), len = Math.hypot(s.x - h.x, s.y - h.y, s.z - h.z);
  return len > 0 ? { len, tilt: (Math.acos(Math.max(-1, Math.min(1, (h.y - s.y) / len))) * 180) / Math.PI } : null;
}
/** How much higher the left foot is than the right (lowest point of each), in trunk lengths. */
function leftFootUp(f: PoseFrame): number | null {
  const low = (s: Side) => Math.max(...(["Ankle", "Heel", "FootIndex"] as const).map((j) => wld(f, idx(s, j)).y)), t = trunk(f), d = low("right") - low("left");
  return t && Number.isFinite(d) ? d / t.len : null;
}
const knee = (f: PoseFrame, s: Side) => { const a = joint(f, s, "Hip", "Knee", "Ankle"); return a === null ? null : 180 - a; };
const hip = (f: PoseFrame, s: Side) => { const a = joint(f, s, "Shoulder", "Hip", "Knee"); return a === null ? null : 180 - a; };

/** One foot in the air over a straight standing leg: a step on the spot, not a lunge. */
export function oneLegStand(f: PoseFrame): boolean | null {
  const up = leftFootUp(f); if (up === null) return null;
  if (Math.abs(up) < 0.25) return false;
  const k = knee(f, up > 0 ? "right" : "left"); return k === null ? null : k < 40;
}
export const lungeProof: RepProof = { label: "one foot is in the air: a step, not a lunge", test: (f) => { const one = oneLegStand(f); return one === null ? null : !one; } };
export const marchProof: RepProof = { label: "the lifted knee is straight: a leg raise, not a marching step", test: (f, s) => { const k = knee(f, s), h = hip(f, s); return k === null || h === null ? null : k >= 0.5 * h; } };

const OWN: Record<string, RepProof> = {
  "side-walking": { label: "one foot is in the air: a leg raise, not a side step", test: (f) => { const u = leftFootUp(f); return u === null ? null : Math.abs(u) < 0.2; } },
  "hip-abduction": { label: "the foot stayed on the floor", test: (f, s) => {
    const u = leftFootUp(f), t = trunk(f), a = wld(f, idx(s, "Hip")), b = wld(f, idx(s, "Ankle")); if (u === null || !t) return null;
    const out = Math.hypot(b.x - a.x, b.z - a.z), leg = Math.hypot(out, b.y - a.y); // a straight leg this far out has its foot this high
    return (s === "left" ? u : -u) >= (0.5 * (leg - Math.abs(b.y - a.y))) / t.len;
  } },
  "shoulder-abduction": { label: "the arm went up in front or with a folded elbow, not out to the side", test: (f, s) => {
    const up = armElevation(f, s), e = joint(f, s, "Shoulder", "Elbow", "Wrist"); if (up === null || e === null || up < 60 || up > 125) return null;
    const a = wld(f, idx(s, "Shoulder")), o = wld(f, s === "left" ? LM.rightShoulder : LM.leftShoulder), b = wld(f, idx(s, "Elbow"));
    const ax = a.x - o.x, az = a.z - o.z, vx = b.x - a.x, vz = b.z - a.z, side = vx * ax + vz * az, front = Math.abs(vx * az - vz * ax);
    return e >= 120 && side >= front * 0.577; // at least 30 degrees out from straight ahead
  } },
};
const feetLevel: RepProof = { label: "one foot is clearly ahead: a lunge, not a squat", test: (f) => aheadSide(f) === null };
for (const id of ["squat", "squats-foam-pad", "ball-squats"]) OWN[id] = feetLevel;

/** The trunk must be upright for a standing or sitting exercise, and near level for one on the floor. Bending exercises are left out. */
function position(def: ExerciseDefinition): RepProof | null {
  if (def.id === "forward-bend" || def.id === "back-extension") return null;
  const floor = def.position !== "standing" && def.position !== "seated";
  return { label: floor ? "the body is upright, not on the floor" : "the body is on the floor, not upright", test: (f) => { const t = trunk(f); return t && (floor ? t.tilt >= 45 : t.tilt <= 65); } };
}
/** Every check for this exercise with TrackerOptions.rightMovement. */
export const proofsFor = (def: ExerciseDefinition): RepProof[] => [position(def), OWN[def.id] ?? null].filter((p): p is RepProof => p !== null);
