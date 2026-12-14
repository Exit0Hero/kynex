/**
 * Side-view synthetic skeletons for the Phase 3 EX tests (seated knee extension, glute bridge, forward lunge). SIMULATED:
 * a stick figure facing image right, in world metres (x forward, y down, z: right side toward the camera), projected
 * orthographically. It tests engine logic and timing only, not accuracy on real people.
 */
import { LM } from "../src/landmarks.ts";
import type { Point3, PoseFrame } from "../src/types.ts";

const RAD = Math.PI / 180;
type P2 = [number, number];
type SideName = "left" | "right";
export const THIGH = 0.45;
export const SHIN = 0.45;

/** Per side: hip, knee and ankle positions; shared: shoulder (both sides at the same x, y). */
export interface SidePose {
  shoulder: P2;
  hip: Record<SideName, P2>;
  knee: Record<SideName, P2>;
  ankle: Record<SideName, P2>;
}

/** Knee position for a two-link leg from hip to ankle, bent so the knee lies forward (+x) of the hip-ankle line. */
export function kneeFor(hip: P2, ankle: P2, forward = true): P2 {
  const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1];
  const d = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 1e-6);
  const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
  const ux = dx / d, uy = dy / d;
  const px = hip[0] + a * ux, py = hip[1] + a * uy;
  const k1: P2 = [px - h * uy, py + h * ux], k2: P2 = [px + h * uy, py - h * ux];
  return (k1[0] >= k2[0]) === forward ? k1 : k2;
}

export function sideFrame(t: number, s: SidePose): PoseFrame {
  const w: Point3[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.99 }));
  const put = (i: number, [x, y]: P2, z: number) => (w[i] = { x, y, z, visibility: 0.99 });
  const [sx, sy] = s.shoulder;
  // Head ahead of the ears (facing +x), above the shoulders; arms hang along the trunk.
  put(LM.nose, [sx + 0.1, sy - 0.22], 0);
  put(LM.leftEye, [sx + 0.08, sy - 0.25], 0.03);
  put(LM.rightEye, [sx + 0.08, sy - 0.25], -0.03);
  put(LM.leftEar, [sx, sy - 0.24], 0.08);
  put(LM.rightEar, [sx, sy - 0.24], -0.08);
  for (const [side, z] of [["left", 0.1], ["right", -0.1]] as const) {
    const hip = s.hip[side], knee = s.knee[side], ankle = s.ankle[side];
    put(LM[`${side}Shoulder`], s.shoulder, z * 1.8);
    const toward: P2 = [hip[0] - sx, hip[1] - sy];
    const len = Math.hypot(...toward) || 1;
    put(LM[`${side}Elbow`], [sx + (toward[0] / len) * 0.3, sy + (toward[1] / len) * 0.3], z * 2);
    put(LM[`${side}Wrist`], [sx + (toward[0] / len) * 0.55, sy + (toward[1] / len) * 0.55], z * 2);
    put(LM[`${side}Index`], [sx + (toward[0] / len) * 0.62, sy + (toward[1] / len) * 0.62], z * 2);
    put(LM[`${side}Hip`], hip, z);
    put(LM[`${side}Knee`], knee, z);
    put(LM[`${side}Ankle`], ankle, z);
    put(LM[`${side}Heel`], [ankle[0] - 0.05, ankle[1] + 0.04], z);
    put(LM[`${side}FootIndex`], [ankle[0] + 0.15, ankle[1] + 0.05], z);
  }
  // Field of view 2.4 m, the body centred.
  const image = w.map((q) => ({ x: 0.5 + (q.x - 0.3) / 2.4, y: 0.5 + (q.y + 0.4) / 2.4, z: q.z, visibility: q.visibility }));
  return { t, image, world: w, aspect: 1 };
}

const both = <T,>(l: T, r: T) => ({ left: l, right: r });

/** Seated, upright, thighs level: each knee's Hip-Knee-Ankle angle in degrees (90 = shin vertical, 180 = straight). */
export function seated(t: number, kneeL: number, kneeR: number): PoseFrame {
  const hip: P2 = [0, 0], knee: P2 = [THIGH, 0];
  const ank = (deg: number): P2 => [knee[0] - SHIN * Math.cos(deg * RAD), knee[1] + SHIN * Math.sin(deg * RAD)];
  return sideFrame(t, { shoulder: [0, -0.5], hip: both(hip, hip), knee: both(knee, knee), ankle: both(ank(kneeL), ank(kneeR)) });
}

/** Lying on the back, knees bent, feet flat: each hip lifted by `liftL` / `liftR` metres off the floor (floor y = 0). */
export function bridge(t: number, liftL: number, liftR: number): PoseFrame {
  const ankle: P2 = [0.95, -0.06];
  const hipAt = (lift: number): P2 => [0.5, -0.1 - lift];
  const hl = hipAt(liftL), hr = hipAt(liftR);
  return sideFrame(t, {
    shoulder: [0, -0.08],
    hip: both(hl, hr),
    knee: both(kneeUp(hl, ankle), kneeUp(hr, ankle)),
    ankle: both(ankle, ankle),
  });
}

/** Bridge knee: the two-link solution above the hip-ankle line (knees point up). */
function kneeUp(hip: P2, ankle: P2): P2 {
  const a = kneeFor(hip, ankle, true), b = kneeFor(hip, ankle, false);
  return a[1] <= b[1] ? a : b;
}

/** Standing side-on; `lead` steps forward by depth u (0 = standing, 1 = deepest lunge); the other foot steps back. */
export function lunge(t: number, lead: SideName, u: number): PoseFrame {
  const hipY = -(THIGH + SHIN) * (1 - 0.45 * u);
  const hip: P2 = [0, hipY];
  const front: P2 = [0.35 * u, 0], back: P2 = [-0.35 * u, 0];
  const ankle = lead === "left" ? both(front, back) : both(back, front);
  return sideFrame(t, {
    shoulder: [0, hipY - 0.5],
    hip: both(hip, hip),
    knee: { left: kneeFor(hip, ankle.left), right: kneeFor(hip, ankle.right) },
    ankle,
  });
}
