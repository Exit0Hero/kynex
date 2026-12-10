/**
 * Synthetic side-view poses for the forward lunge, calf raise and single-leg balance (camera remediation). World units are
 * metres; the person faces image right (+x) by default; the near side (toward the camera) is `near`. Two-link legs are
 * solved from hip and ankle positions so knee angles are consistent with the picture (unlike a metric-only simulation).
 * SIMULATED: geometry only. Far-side landmarks get `farVis` visibility to model the occlusion of a side view.
 */
import { LM, type Side } from "../src/landmarks.ts";
import type { Point3, PoseFrame } from "../src/types.ts";

const THIGH = 0.45, SHIN = 0.45, FOOT = 0.2;

function p(x: number, y: number, z = 0, visibility = 0.95): Point3 {
  return { x, y, z, visibility };
}

/** Knee for a two-link leg from hip h to ankle a (x-y plane), bent toward +x (forward). */
function knee(h: { x: number; y: number }, a: { x: number; y: number }): { x: number; y: number } {
  const dx = a.x - h.x, dy = a.y - h.y;
  const d = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 1e-6);
  const along = (d * d + THIGH * THIGH - SHIN * SHIN) / (2 * d);
  const off = Math.sqrt(Math.max(0, THIGH * THIGH - along * along));
  const ux = dx / d, uy = dy / d;
  // perpendicular pointing forward (+x)
  let nx = -uy, ny = ux;
  if (nx < 0) { nx = -nx; ny = -ny; }
  return { x: h.x + ux * along + nx * off, y: h.y + uy * along + ny * off };
}

export interface SideParams {
  /** Forward lunge: lead leg, step length (m, ankle ahead of / behind the hip), depth 0..1 (hip drop up to 0.38 m). */
  lead?: Side;
  step?: number;
  depth?: number;
  /** Calf raise: heel lift (m) for both feet. */
  heelLift?: number;
  /** Balance: lifted foot and how high (m). */
  liftSide?: Side;
  lift?: number;
  /** Hands reaching forward to a support (wall / door) at shoulder-ish height. */
  holdSupport?: boolean;
  /** Which side faces the camera, and visibility of the far side's landmarks. */
  near?: Side;
  farVis?: number;
  /** Heel / toe visibility (footwear, socks, floor clutter) and their noise in metres. */
  footVis?: number;
  /** Slipper left on the floor: the model's heel point follows the slipper sole, not the heel (stays down). */
  heelPinned?: boolean;
  /** 1 = facing image right, -1 = image left. */
  dir?: 1 | -1;
}

export function sideFrame(t: number, o: SideParams = {}): PoseFrame {
  const dir = o.dir ?? 1;
  const near = o.near ?? "left";
  const farVis = o.farVis ?? 0.9;
  const w: Point3[] = Array.from({ length: 33 }, () => p(0, 0));
  const drop = 0.38 * (o.depth ?? 0);
  const heel = o.heelLift ?? 0;
  const hipY = -heel + drop; // y points down: the hips drop by `drop`, a heel raise lifts the body
  const groundY = THIGH + SHIN;
  const zOf = (s: Side) => (s === near ? -0.1 : 0.1);
  const visOf = (s: Side, v = 0.95) => (s === near ? v : Math.min(v, farVis));
  for (const s of ["left", "right"] as const) {
    let ax = 0, ay = groundY - heel;
    if (o.lead) ax = s === o.lead ? (o.step ?? 0) : -(o.step ?? 0);
    if (o.liftSide === s) ay = groundY - (o.lift ?? 0);
    const h = { x: 0, y: hipY };
    const k = knee(h, { x: ax, y: ay });
    const z = zOf(s);
    w[LM[`${s}Hip`]] = p(h.x, h.y, z, visOf(s));
    w[LM[`${s}Knee`]] = p(k.x, k.y, z, visOf(s));
    w[LM[`${s}Ankle`]] = p(ax, ay, z, visOf(s));
    const fv = o.footVis ?? 0.9;
    // Heel behind the ankle, toes ahead; a raised heel tilts the foot (toes stay on the floor).
    w[LM[`${s}Heel`]] = p(ax - 0.05, (o.heelPinned ? groundY : ay) + 0.05, z, visOf(s, fv));
    w[LM[`${s}FootIndex`]] = p(ax + FOOT, groundY + 0.05 - (o.liftSide === s ? o.lift ?? 0 : 0), z, visOf(s, fv));
  }
  // Trunk upright above the hips.
  const shY = hipY - 0.5;
  for (const s of ["left", "right"] as const) {
    const z = zOf(s);
    w[LM[`${s}Shoulder`]] = p(0, shY, z, visOf(s));
    if (o.holdSupport) {
      // Arms reaching forward to a wall at ~0.45 m in front, hands about chest height, fixed in space.
      const hand = { x: 0.48, y: -0.45 - 0 };
      w[LM[`${s}Elbow`]] = p((0 + hand.x) / 2 + 0.03, (shY + hand.y) / 2 + 0.05, z, visOf(s));
      w[LM[`${s}Wrist`]] = p(hand.x, hand.y, z, visOf(s));
      w[LM[`${s}Index`]] = p(hand.x + 0.07, hand.y, z, visOf(s));
    } else {
      w[LM[`${s}Elbow`]] = p(0.02, shY + 0.3, z, visOf(s));
      w[LM[`${s}Wrist`]] = p(0.04, shY + 0.57, z, visOf(s));
      w[LM[`${s}Index`]] = p(0.05, shY + 0.65, z, visOf(s));
    }
  }
  const headY = shY - 0.25;
  w[LM.nose] = p(0.1, headY, 0, 0.95);
  w[LM.leftEar] = p(-0.02, headY - 0.02, -0.08, near === "left" ? 0.95 : farVis);
  w[LM.rightEar] = p(-0.02, headY - 0.02, 0.08, near === "right" ? 0.95 : farVis);
  w[LM.leftEye] = p(0.08, headY - 0.03, -0.03, 0.95);
  w[LM.rightEye] = p(0.08, headY - 0.03, 0.03, 0.95);
  // Facing direction in the picture.
  const world = w.map((q) => ({ ...q, x: q.x * dir }));
  // Orthographic projection, 2.4 m field of view (as test/synthetic.ts), person centred.
  const image = world.map((q) => ({ x: 0.5 + q.x / 2.4, y: 0.5 + q.y / 2.4, z: q.z, visibility: q.visibility }));
  // MediaPipe world coordinates are hip-centred, y down, z toward the camera negative: the 3D side view is the picture
  // rotated so that x is depth. For angles only the shape matters, so keep the same frame.
  return { t, image, world, aspect: 1 };
}

/** Frames at `fps` from a function of time. */
export function sideRun(durationMs: number, params: (t: number) => SideParams, fps = 30): PoseFrame[] {
  const out: PoseFrame[] = [];
  for (let t = 0; t <= durationMs; t += 1000 / fps) out.push(sideFrame(t, params(t)));
  return out;
}

/** Smooth 0 -> 1 -> 0 over `ms`. */
export const bump = (u: number, ms: number) => (u < 0 || u > ms ? 0 : 0.5 - 0.5 * Math.cos((u / ms) * 2 * Math.PI));

/**
 * Forward lunges: stand 2 s, then per rep: step out (600 ms), down and up (`downUpMs`), step back (600 ms), pause 800 ms.
 * `leads` gives the lead leg of each rep (alternating, or one side). `depth` 0..1.
 */
export function lunges(leads: Side[], o: { depth?: number; step?: number; downUpMs?: number; near?: Side; farVis?: number; dir?: 1 | -1; trunk?: number } = {}): PoseFrame[] {
  const downUp = o.downUpMs ?? 2000, step = o.step ?? 0.38, depth = o.depth ?? 1;
  const per = 600 + downUp + 600 + 800;
  return sideRun(2000 + per * leads.length + 1500, (t) => {
    const u = t - 2000;
    const i = Math.floor(u / per);
    if (u < 0 || i >= leads.length) return { near: o.near, farVis: o.farVis, dir: o.dir };
    const v = u - i * per;
    const st = v < 600 ? v / 600 : v < 600 + downUp ? 1 : v < 1200 + downUp ? 1 - (v - 600 - downUp) / 600 : 0;
    const d = v >= 600 && v < 600 + downUp ? depth * bump(v - 600, downUp) : 0;
    return { lead: leads[i], step: step * st, depth: d, near: o.near, farVis: o.farVis, dir: o.dir };
  });
}
