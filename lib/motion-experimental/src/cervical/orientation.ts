/**
 * Head and torso orientation. Frame, signs, rotation order: docs/cervical/2026-12-31-crom-spec.md section 4.
 * X = patient's left, Y = up, Z = forward. MediaPipe world (x right, y down, z away) becomes (x, -y, -z).
 */
import { facing, img, mid2, RAD, visibility, wrap, yaw as lineYaw, type V2 } from "../geometry.ts";
import { idx, LM, type Side } from "../landmarks.ts";
import type { Point3, PoseFrame } from "../types.ts";

/** Unit quaternion w, x, y, z. */
export type Quat = readonly [number, number, number, number];
/** Degrees. roll: side bend, left +. pitch: flexion +. yaw: rotation, left +. */
export interface Angles { roll: number; pitch: number; yaw: number }

export const IDENTITY: Quat = [1, 0, 0, 0];
export const mul = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
export const inverse = (q: Quat): Quat => [q[0], -q[1], -q[2], -q[3]];
const unit = (q: readonly number[]): Quat | null => {
  const n = Math.hypot(...q);
  return n > 1e-9 && Number.isFinite(n) ? [q[0]! / n, q[1]! / n, q[2]! / n, q[3]! / n] : null;
};
const about = (axis: 0 | 1 | 2, deg: number): Quat => {
  const h = deg / RAD / 2, q = [Math.cos(h), 0, 0, 0];
  q[axis + 1] = Math.sin(h);
  return q as unknown as Quat;
};
/** Ry(yaw) x Rx(pitch) x Rz(-roll): leaning left turns the top of the head toward +X. */
export const fromAngles = (a: Angles): Quat => mul(mul(about(1, a.yaw), about(0, a.pitch)), about(2, -a.roll));
export function toAngles([w, x, y, z]: Quat): Angles {
  const m12 = 2 * (y * z - w * x), m02 = 2 * (x * z + w * y), m22 = 1 - 2 * (x * x + y * y), m10 = 2 * (x * y + w * z), m11 = 1 - 2 * (x * x + z * z);
  return { pitch: Math.asin(Math.max(-1, Math.min(1, -m12))) * RAD, yaw: Math.atan2(m02, m22) * RAD, roll: -Math.atan2(m10, m11) * RAD };
}
/** Smallest turn between two orientations, degrees. */
export const between = (a: Quat, b: Quat): number => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * RAD;

/** From a rotation matrix given by its rows. */
export function fromRows(m: readonly (readonly number[])[]): Quat | null {
  const [a, b, c] = m as [number[], number[], number[]];
  const t = a[0]! + b[1]! + c[2]!;
  const q = t > 0 ? [t + 1, c[1]! - b[2]!, a[2]! - c[0]!, b[0]! - a[1]!]
    : a[0]! > b[1]! && a[0]! > c[2]! ? [c[1]! - b[2]!, 1 + a[0]! - b[1]! - c[2]!, a[1]! + b[0]!, a[2]! + c[0]!]
    : b[1]! > c[2]! ? [a[2]! - c[0]!, a[1]! + b[0]!, 1 + b[1]! - a[0]! - c[2]!, b[2]! + c[1]!]
    : [b[0]! - a[1]!, a[2]! + c[0]!, b[2]! + c[1]!, 1 + c[2]! - a[0]! - b[1]!];
  return unit(q);
}
/** Mean orientation without outliers, or null. */
export function averageQuat(qs: readonly Quat[]): Quat | null {
  const mean = (v: readonly Quat[]) => {
    const s = [0, 0, 0, 0];
    for (const q of v) {
      const k = q[0] * v[0]![0] + q[1] * v[0]![1] + q[2] * v[0]![2] + q[3] * v[0]![3] < 0 ? -1 : 1;
      for (let i = 0; i < 4; i++) s[i]! += k * q[i]!;
    }
    return unit(s);
  };
  const first = qs.length ? mean(qs) : null;
  if (!first) return null;
  const off = qs.map((q) => between(q, first)), cut = Math.max(1, 3 * median(off)!);
  return mean(qs.filter((_, i) => off[i]! <= cut));
}
export function median(v: readonly number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * Head orientation from the face model's 4x4 matrix (column-major). Its axes are not documented; measured on real
 * pictures (bench/cervical): the face's x runs to picture right, y up, z to the camera, i.e. the anatomical frame above.
 */
export function headFromFaceMatrix(m: readonly number[]): Quat | null {
  if (m.length !== 16 || !m.every(Number.isFinite)) return null;
  const col = (c: number) => {
    const v = [m[c * 4]!, m[c * 4 + 1]!, m[c * 4 + 2]!], n = Math.hypot(...v);
    return n > 1e-6 ? v.map((x) => x / n) : null;
  };
  const x = col(0), y = col(1), z = col(2);
  return x && y && z ? fromRows([0, 1, 2].map((r) => [x[r]!, y[r]!, z[r]!])) : null;
}

const SEEN = 0.5;
export const seenAll = (f: PoseFrame, ids: number[]): boolean => ids.every((i) => visibility(f, [i]) >= SEEN);
const SHOULDERS = [LM.leftShoulder, LM.rightShoulder], HIPS = [LM.leftHip, LM.rightHip];

/** Slope of the picture line from the patient's right to left, positive when the left end is lower (a lean to the left). */
const slope = (right: V2, left: V2): number => Math.atan2(left.y - right.y, left.x - right.x) * RAD;

export interface TorsoReading extends Angles {
  /** False when the hips are not seen: forward lean is then unknown (pitch is 0 and must not be used). */
  pitchKnown: boolean;
  /** Lean of the trunk line (hips to shoulders), left +; null without hips. Separates a trunk bend from a shoulder shrug. */
  trunk: number | null;
  q: Quat;
}
/** The upper torso: roll from the shoulder line in the picture, turn from the shoulders' depth, forward lean from the hips. */
export function torsoOf(f: PoseFrame): TorsoReading | null {
  if (!seenAll(f, SHOULDERS)) return null;
  const roll = slope(img(f, LM.rightShoulder), img(f, LM.leftShoulder));
  const ls = f.world[LM.leftShoulder]!, rs = f.world[LM.rightShoulder]!;
  const yaw = wrap(lineYaw(ls, rs));
  if (!Number.isFinite(roll) || !Number.isFinite(yaw)) return null;
  let pitch = 0, trunk: number | null = null;
  const pitchKnown = seenAll(f, HIPS);
  if (pitchKnown) {
    const lh = f.world[LM.leftHip]!, rh = f.world[LM.rightHip]!;
    const up = -(ls.y + rs.y - lh.y - rh.y), fwdX = ls.x + rs.x - lh.x - rh.x, fwdZ = -(ls.z + rs.z - lh.z - rh.z);
    pitch = Math.atan2(fwdX * Math.sin(yaw / RAD) + fwdZ * Math.cos(yaw / RAD), up) * RAD;
    const s = mid2(img(f, LM.leftShoulder), img(f, LM.rightShoulder)), h = mid2(img(f, LM.leftHip), img(f, LM.rightHip));
    trunk = Math.atan2(s.x - h.x, h.y - s.y) * RAD;
  }
  return { roll, pitch, yaw, pitchKnown, trunk, q: fromAngles({ roll, pitch, yaw }) };
}

/** 2D frontal: head roll against the shoulder line, from the ears and (as a cross-check) from the eyes. Left +. */
export function frontalOf(f: PoseFrame): { ears: number; eyes: number | null } | null {
  if (!seenAll(f, [LM.leftEar, LM.rightEar, ...SHOULDERS])) return null;
  const torso = slope(img(f, LM.rightShoulder), img(f, LM.leftShoulder));
  const ears = wrap(slope(img(f, LM.rightEar), img(f, LM.leftEar)) - torso);
  if (!Number.isFinite(ears)) return null;
  const eyes = seenAll(f, [LM.leftEye, LM.rightEye]) ? wrap(slope(img(f, LM.rightEye), img(f, LM.leftEye)) - torso) : null;
  return { ears, eyes };
}

/** 2D side view: ear-to-nose line against the trunk. Flexion +. Needs the near ear, nose, shoulder and hip. */
export function sagittalOf(f: PoseFrame): { angle: number; trunk: number; ahead: number; side: Side } | null {
  // Side-on, the patient's left faces the camera when they look to picture left.
  const side: Side = facing(f) < 0 ? "left" : "right";
  const ids = [idx(side, "Ear"), idx(side, "Shoulder"), idx(side, "Hip")];
  if (!seenAll(f, [LM.nose, ...ids])) return null;
  const [ear, sh, hip] = ids.map((i) => img(f, i)) as [V2, V2, V2], nose = img(f, LM.nose);
  const d = side === "left" ? -1 : 1;
  const trunk = Math.atan2((sh.x - hip.x) * d, hip.y - sh.y) * RAD, length = Math.hypot(sh.x - hip.x, sh.y - hip.y);
  const head = Math.atan2(nose.y - ear.y, (nose.x - ear.x) * d) * RAD;
  if (!(length > 0) || !Number.isFinite(head)) return null;
  // How far the ear is ahead of the shoulder, square to the trunk, in trunk lengths.
  const tx = ((sh.x - hip.x) * d) / length, ty = (hip.y - sh.y) / length;
  const ahead = (((ear.x - sh.x) * d) * ty - (sh.y - ear.y) * tx) / length;
  return { angle: wrap(head - trunk), trunk, ahead, side };
}

/** Rough head turn from the picture (nose between the ears), degrees without sign; a warning only, never a result. */
export function headTurnHint(f: PoseFrame): number | null {
  if (!seenAll(f, [LM.nose]) || !f.image[LM.leftEar] || !f.image[LM.rightEar]) return null;
  const l = img(f, LM.leftEar), r = img(f, LM.rightEar), n = img(f, LM.nose), m = mid2(l, r), w = Math.hypot(l.x - r.x, l.y - r.y);
  if (!(w > 0)) return null;
  const off = Math.abs((n.x - m.x) * (l.x - r.x) + (n.y - m.y) * (l.y - r.y)) / (w * w / 2);
  return Math.atan(off / 1.4) * RAD;
}

/** Each shoulder's height above the hips along the trunk, in shoulder widths; null without hips. */
export function shoulderHeights(f: PoseFrame): { left: number; right: number } | null {
  if (!seenAll(f, [...SHOULDERS, ...HIPS])) return null;
  const l = img(f, LM.leftShoulder), r = img(f, LM.rightShoulder), h = mid2(img(f, LM.leftHip), img(f, LM.rightHip)), s = mid2(l, r);
  const w = Math.hypot(l.x - r.x, l.y - r.y), n = Math.hypot(s.x - h.x, s.y - h.y);
  if (!(w > 0) || !(n > 0)) return null;
  const up = (p: V2) => ((p.x - h.x) * (s.x - h.x) + (p.y - h.y) * (s.y - h.y)) / (n * w);
  return { left: up(l), right: up(r) };
}
export const shoulderWidth = (f: PoseFrame): number => {
  const l = img(f, LM.leftShoulder), r = img(f, LM.rightShoulder);
  return Math.hypot(l.x - r.x, l.y - r.y);
};

const PAIRS: [number, number][] = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], ...Array.from({ length: 11 }, (_, i) => [11 + 2 * i, 12 + 2 * i] as [number, number])];
/** Undoes a mirrored source: flips across the picture and gives left and right their own names back. */
export function unmirror(f: PoseFrame): PoseFrame {
  const swap = (v: Point3[], flip: (x: number) => number) => {
    const out = v.map((p) => ({ ...p, x: flip(p.x) }));
    for (const [a, b] of PAIRS) if (out[a] && out[b]) [out[a], out[b]] = [out[b]!, out[a]!];
    return out;
  };
  return { ...f, image: swap(f.image, (x) => 1 - x), world: swap(f.world, (x) => -x) };
}
/** The same for a head orientation taken from a mirrored picture. */
export const unmirrorQuat = (q: Quat): Quat => [q[0], q[1], -q[2], -q[3]];
