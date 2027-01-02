/**
 * Is this the right movement? One question per picture, decided by majority over the deep part of a repetition (RepRule.proof).
 * true = yes, false = another movement, null = cannot tell here. It can only refuse a count (the repetition becomes "uncertain").
 * Limits and evidence: bench/results/2027-01-02-right-movement/. Draft engineering margins, not clinical thresholds.
 */
import { wld } from "../geometry.ts";
import { idx, LM, otherSide, type Side } from "../landmarks.ts";
import type { ExerciseDefinition, PoseFrame, RepProof } from "../types.ts";
import { bodyAxes, limb } from "./anatomy.ts";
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

/* ---------- TrackerOptions.exerciseIdentity (2 Jan 2027, off for everyone): the exercises the first set left out. Limits: bench/results/2027-01-02-exercise-identity/ ---------- */
const all = (...xs: (boolean | null)[]): boolean | null => (xs.some((x) => x === false) ? false : xs.some((x) => x === null) ? null : true);
const at = (v: number | null, ok: (v: number) => boolean): boolean | null => (v === null || !Number.isFinite(v) ? null : ok(v));
const elbow = (f: PoseFrame, s: Side) => joint(f, s, "Shoulder", "Elbow", "Wrist");
const both = (g: (s: Side) => boolean | null) => all(g("left"), g("right"));
/** The leg the person stands on is straight, and within `lean` degrees of upright (hip over ankle). */
const standsOn = (f: PoseFrame, s: Side, lean = 90): boolean | null => {
  const a = wld(f, idx(s, "Hip")), b = wld(f, idx(s, "Ankle")), off = (Math.atan2(Math.hypot(b.x - a.x, b.z - a.z), b.y - a.y) * 180) / Math.PI;
  return all(at(knee(f, s), (k) => k <= 35), at(off, (o) => o <= lean));
};
/** Chest toward the ceiling (+1) or the floor (-1); near 0 when upright or on the side. */
const chestUp = (f: PoseFrame): number | null => { const ax = bodyAxes(f, "shoulders"); return ax ? -ax.forward.y : null; };

const MORE: Record<string, RepProof> = {
  "sit-to-stand": { label: "one foot is clearly ahead or in the air: not standing up from a chair", test: (f) => all(aheadSide(f) === null, at(leftFootUp(f), (u) => Math.abs(u) < 0.2)) },
  "hamstring-curl": { label: "the thigh came forward or the other leg is bent: not a standing knee bend", test: (f, s) => all(standsOn(f, otherSide(s)), at(hip(f, s), (h) => h <= 40)) },
  "seated-knee-extension": { label: "the hips are straight: not sitting", test: (f) => both((s) => at(hip(f, s), (h) => h >= 40)) },
  "hip-extension": { label: "the trunk tipped or the standing leg is bent: the leg did not go back", test: (f, s) => all(standsOn(f, otherSide(s)), at(limb(f, s, "Hip", "Knee")?.forward ?? null, (a) => a <= 5)) },
  "hip-abduction": { label: "the standing leg is bent, or the leg went forward or back with a bent knee: not a side leg raise", test: (f, s) => {
    const h = limb(f, s, "Hip", "Knee"); // genuine raises: standing leg slants up to 19 degrees and bends up to 30; the lifted thigh may drift forward
    return h === null ? null : all(standsOn(f, otherSide(s), 25), at(knee(f, s), (k) => k <= 60), h.out >= Math.abs(h.forward) * 0.577);
  } },
  "calf-raise": { label: "one foot rose without the other: a step", test: (f) => at(leftFootUp(f), (u) => Math.abs(u) < 0.08) },
  "shoulder-shrug": { label: "the arms are raised or the body leans: not a shrug", test: (f) => all(both((s) => at(armElevation(f, s), (a) => a <= 45)), at(trunk(f)?.tilt ?? null, (v) => v <= 15)) },
  "shoulder-flexion": { label: "the arm went out to the side, not in front", test: (f, s) => {
    const up = armElevation(f, s), a = limb(f, s, "Shoulder", "Elbow"); if (up === null || !a || up < 60 || up > 125) return null;
    const v = wld(f, idx(s, "Elbow")), o = wld(f, idx(s, "Shoulder")), ax = bodyAxes(f, "shoulders"); if (!ax) return null;
    const d = { x: v.x - o.x, y: v.y - o.y, z: v.z - o.z }, fw = d.x * ax.forward.x + d.y * ax.forward.y + d.z * ax.forward.z, out = Math.abs(d.x * ax.left.x + d.y * ax.left.y + d.z * ax.left.z);
    return fw >= out * 0.577;
  } },
  "elbow-flexion": { label: "the upper arm is raised: not a curl", test: (f, s) => at(armElevation(f, s), (a) => a <= 50) },
  "wall-push-ups": { label: "the upper arms hang down: not pushing against a wall", test: (f, s) => at(armElevation(f, s), (a) => a >= 35) },
  "rows-medium-band": { label: "the elbow is straight: not a row", test: (f, s) => at(elbow(f, s), (e) => e <= 145) },
  "lats-light-band": { label: "the elbow is bent: not a straight-arm pull", test: (f, s) => at(elbow(f, s), (e) => e >= 130) },
  "lower-traps-wall-band": { label: "the knees are bent: not standing at the wall", test: (f) => both((s) => at(knee(f, s), (k) => k <= 35)) },
  "trunk-rotation": { label: "an arm is stretched out: a reach or a punch", test: (f) => both((s) => at(elbow(f, s), (e) => e <= 135)) },
  "forward-bend": { label: "the trunk did not tip forward", test: (f, s) => { const h = hip(f, s), v = trunk(f); return h === null || !v ? null : v.tilt >= 0.5 * h; } },
  "side-walking": { label: "the knees are bent: a squat, not a side step", test: (f) => both((s) => at(knee(f, s), (k) => k <= 80)) }, // band walks are done with soft knees
  "ball-squats": { label: "only one knee bent", test: (f) => { const a = knee(f, "left"), b = knee(f, "right"); return a === null || b === null ? null : Math.min(a, b) >= 0.5 * Math.max(a, b); } },
};
const faces = (up: boolean): RepProof => ({ label: up ? "not lying on the back" : "not face down", test: (f) => at(chestUp(f), (c) => (up ? c : -c) > 0) });
for (const id of ["glute-bridge", "straight-leg-raise"]) MORE[id] = faces(true);
for (const id of ["bird-dog", "glutes-all-fours-foam-pads", "lower-traps-ball"]) MORE[id] = faces(false);

/** Timed exercises: is this position the right one? Time does not run while the answer is no. */
export const HOLD_PROOFS: Record<string, RepProof> = {
  "corner-stretch": { label: "not leaning forward with straight hips", test: (f) => { const ax = trunk(f), t3 = bodyAxes(f); return !ax || !t3 ? null : all(ax.tilt <= 60, -t3.down.x * hipsFront(f).x - t3.down.z * hipsFront(f).z > 0, both((s) => at(hip(f, s), (h) => h <= 35))); } },
  "hamstring-stretch-belt": faces(true),
};
/** The way the hips face, level with the floor. */
function hipsFront(f: PoseFrame): { x: number; z: number } { const l = wld(f, LM.leftHip), r = wld(f, LM.rightHip), x = l.x - r.x, z = l.z - r.z, n = Math.hypot(x, z) || 1; return { x: z / n, z: -x / n }; }

export const identityProofsFor = (def: ExerciseDefinition): RepProof[] => (MORE[def.id] ? [MORE[def.id]!] : []);
/** Sit-to-stand: how far the hips rose above the seat, as a share of the seated hip height. */
export const hipRise = {
  label: "hips rising from the seat",
  reference: (f: PoseFrame): number | null => (aheadSide(f) === null ? hipHeight(f) : null), // the low point of a lunge is not a seat
  measure: (f: PoseFrame, seated: number): number | null => { const h = hipHeight(f); return h === null || !(seated > 0) ? null : h / seated - 1; },
  required: () => 0.25,
};
function hipHeight(f: PoseFrame): number | null { const h = mid(f, LM.leftHip, LM.rightHip), a = mid(f, LM.leftAnkle, LM.rightAnkle), d = a.y - h.y; return d > 0.05 ? d : null; }
