import type { PoseFrame, Point3 } from "./types.ts";

/** Experimental diagnostics. No exercise thresholds, rep decisions or clinical claims. */
export type RegionName = "head-neck" | "upper-body" | "trunk-pelvis" | "lower-body";
export type RegionCrop = { x: number; y: number; width: number; height: number; clipped: boolean };
const GROUPS: Record<RegionName, readonly number[]> = {
  "head-neck": [0, 2, 5, 7, 8, 9, 10],
  "upper-body": [11, 12, 13, 14, 15, 16],
  "trunk-pelvis": [11, 12, 23, 24],
  "lower-body": [23, 24, 25, 26, 27, 28, 29, 30, 31, 32],
};
const ANCHORS: Record<RegionName, readonly number[]> = {
  "head-neck": [0, 7, 8], "upper-body": [11, 12], "trunk-pelvis": [11, 12, 23, 24], "lower-body": [23, 24, 25, 26],
};
const valid = (p: Point3 | undefined): p is Point3 => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 && typeof p.visibility === "number" && p.visibility >= 0.5 && p.visibility <= 1 && typeof p.presence === "number" && p.presence >= 0.5 && p.presence <= 1;
const deg = 180 / Math.PI;
const wrap = (v: number) => ((v + 180) % 360 + 360) % 360 - 180;

/** Conservative source-frame ROI. Reject missing anchors rather than inventing a crop.
 * A square is defined in pixels, not normalized coordinates. Returned crop may be clipped.
 * All measurements use unmirrored decoded-frame coordinates. */
export function regionCrop(f: PoseFrame, region: RegionName): RegionCrop | null {
  if (!Number.isFinite(f.aspect) || f.aspect <= 0 || !ANCHORS[region].every(i => valid(f.image[i]))) return null;
  const ps = GROUPS[region].map(i => f.image[i]).filter(valid);
  const xs = ps.map(p => p.x * f.aspect), ys = ps.map(p => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const span = Math.max(x1 - x0, y1 - y0);
  if (span < 0.025) return null;
  const side = span * (region === "head-neck" ? 1.8 : 1.3);
  const left = ((x0 + x1) / 2 - side / 2) / f.aspect, right = left + side / f.aspect;
  const top = (y0 + y1) / 2 - side / 2, bottom = top + side;
  const x = Math.max(0, left), y = Math.max(0, top);
  return { x, y, width: Math.min(1, right) - x, height: Math.min(1, bottom) - y, clipped: left < 0 || top < 0 || right > 1 || bottom > 1 };
}

/** Map a specialist model's crop-normalized 2D points back to the original frame.
 * Caller must undo any specialist resize/letterbox first. No z/depth conversion. */
export function fromRegion(crop: RegionCrop, p: { x: number; y: number }): { x: number; y: number } | null {
  if (![crop.x,crop.y,crop.width,crop.height,p.x,p.y].every(Number.isFinite) || crop.x < 0 || crop.y < 0 || crop.width <= 0 || crop.height <= 0 || crop.x + crop.width > 1 + 1e-9 || crop.y + crop.height > 1 + 1e-9 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return null;
  return { x: crop.x + p.x * crop.width, y: crop.y + p.y * crop.height };
}

function yaw(f: PoseFrame, l: number, r: number): number | null {
  const a = f.world[l], b = f.world[r];
  if (!valid(f.image[l]) || !valid(f.image[r]) || !a || !b || ![a.x,a.z,b.x,b.z].every(Number.isFinite)) return null;
  const dx = a.x - b.x, dz = a.z - b.z;
  if (Math.hypot(dx,dz) < 0.03) return null;
  return Math.atan2(dz, dx) * deg;
}
function tilt(f: PoseFrame, l: number, r: number): number | null {
  const a = f.image[l], b = f.image[r];
  if (!valid(a) || !valid(b)) return null;
  const dx = (a.x-b.x)*f.aspect, dy = a.y-b.y;
  if (Math.hypot(dx,dy) < 0.025) return null;
  // Axis tilt is periodic over 180 degrees. Avoid unstable nearly side-on estimates.
  if (Math.abs(dx) < 0.025) return null;
  return Math.atan2(dy * Math.sign(dx), Math.abs(dx)) * deg;
}
export interface NeckDiagnostic {
  relativeYawDeg: number | null;
  relativeImageTiltDeg: number | null;
  shoulderYawDeg: number | null;
  /** No independent cervical vertebra or absolute ROM measurement. */
  clinicallyValidated: false;
}
/** Head yaw minus shoulder yaw, not head yaw relative to the camera.
 * This removes common rigid yaw in the ideal geometry, but model depth bias remains.
 * Tilt is a frontal image-plane proxy, suppressed if estimated yaw is too oblique. */
export function neckDiagnostic(f: PoseFrame): NeckDiagnostic {
  const head = yaw(f,7,8), shoulder = yaw(f,11,12);
  const relative = head === null || shoulder === null ? null : wrap(head-shoulder);
  const frontal = head !== null && shoulder !== null && Math.abs(head) <= 30 && Math.abs(shoulder) <= 30 && Number.isFinite(f.aspect) && f.aspect > 0;
  const h = frontal ? tilt(f,7,8) : null, s = frontal ? tilt(f,11,12) : null;
  return { relativeYawDeg: relative, relativeImageTiltDeg: h === null || s === null ? null : ((h-s+90)%180+180)%180-90, shoulderYawDeg: shoulder, clinicallyValidated: false };
}
export function neckChange(current: NeckDiagnostic, neutral: NeckDiagnostic) {
  return { yawDeg: current.relativeYawDeg === null || neutral.relativeYawDeg === null ? null : wrap(current.relativeYawDeg-neutral.relativeYawDeg), tiltDeg: current.relativeImageTiltDeg === null || neutral.relativeImageTiltDeg === null ? null : ((current.relativeImageTiltDeg-neutral.relativeImageTiltDeg+90)%180+180)%180-90, clinicallyValidated: false as const };
}
