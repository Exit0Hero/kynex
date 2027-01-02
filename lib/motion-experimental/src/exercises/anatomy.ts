import { mid3, wld, wldS } from "../geometry.ts";
import { LM, type Side } from "../landmarks.ts";
import type { PoseFrame } from "../types.ts";
import { joint } from "./helpers.ts";

/**
 * The joint angle an exercise is NAMED after, in the body's own planes (degrees, 0 = standing straight), next to what the
 * counter measures. Reported only (observations.jointAngle, with TrackerOptions.exerciseIdentity); it never counts, refuses or changes a repetition.
 * Trunk axis: middle of the hips to middle of the shoulders. Left-right axis: the line of the hips, made square to it.
 * Positive is the exercise's own direction. Not a clinical measurement: see bench/results/2027-01-02-measurement-audit.
 */
type V = { x: number; y: number; z: number };
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V): V => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: V): V | null => { const n = Math.hypot(a.x, a.y, a.z); return n > 1e-6 ? { x: a.x / n, y: a.y / n, z: a.z / n } : null; };
const DEG = 180 / Math.PI;

/** Body axes from the shoulders and hips: down the trunk, out to the person's left, and forward. */
export function bodyAxes(f: PoseFrame, across: "hips" | "shoulders" = "hips"): { down: V; left: V; forward: V } | null {
  const lh = wld(f, LM.leftHip), rh = wld(f, LM.rightHip), ls = wld(f, LM.leftShoulder), rs = wld(f, LM.rightShoulder);
  const down = unit(sub(mid3(lh, rh), mid3(ls, rs))), line = across === "hips" ? sub(lh, rh) : sub(ls, rs);
  if (!down) return null;
  const k = dot(line, down), left = unit({ x: line.x - k * down.x, y: line.y - k * down.y, z: line.z - k * down.z });
  return left ? { down, left, forward: cross(down, left) } : null;
}

/** A limb segment's angle from "straight down the trunk": forward (+) or back (-), and out to its own side (+). */
export function limb(f: PoseFrame, side: Side, from: "Shoulder" | "Hip", to: "Elbow" | "Knee"): { forward: number; out: number; total: number } | null {
  const ax = bodyAxes(f, from === "Hip" ? "hips" : "shoulders"), v = unit(sub(wldS(f, side, to), wldS(f, side, from)));
  if (!ax || !v) return null;
  const d = dot(v, ax.down), l = dot(v, ax.left) * (side === "left" ? 1 : -1), fw = dot(v, ax.forward);
  return { forward: Math.atan2(fw, d) * DEG, out: Math.atan2(l, d) * DEG, total: Math.acos(Math.max(-1, Math.min(1, d))) * DEG };
}

/** How far a thigh is lifted out to its own side, measured from the line of the hips as a laboratory does (a hip that hikes is not leg lift). */
export function hipSide(f: PoseFrame, side: Side): number | null {
  const line = unit(sub(wld(f, LM.leftHip), wld(f, LM.rightHip))), v = unit(sub(wldS(f, side, "Knee"), wldS(f, side, "Hip")));
  return line && v ? Math.asin(Math.max(-1, Math.min(1, dot(line, v) * (side === "left" ? 1 : -1)))) * DEG : null;
}

export function anatomical(id: string, f: PoseFrame, side: Side): number | null {
  const hip = () => limb(f, side, "Hip", "Knee"), arm = () => limb(f, side, "Shoulder", "Elbow"), knee = (s: Side) => { const k = joint(f, s, "Hip", "Knee", "Ankle"); return k === null ? null : 180 - k; };
  switch (id) {
    case "marching": case "straight-leg-raise": return hip()?.forward ?? null;
    case "hip-extension": { const h = hip(); return h ? -h.forward : null; }
    case "hip-abduction": return hipSide(f, side);
    case "shoulder-abduction": case "shoulder-flexion": case "lower-traps-wall-band": return arm()?.total ?? null;
    case "squat": case "squats-foam-pad": { const a = knee("left"), b = knee("right"); return a === null || b === null ? null : (a + b) / 2; }
    case "sit-to-stand": case "ball-squats": case "seated-knee-extension": case "hamstring-curl": case "forward-lunge": return knee(side);
    default: return null;
  }
}
