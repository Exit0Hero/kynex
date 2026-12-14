/**
 * Phase 6 (P6.9): regions of interest for the regional models, cut around this subject's pose landmarks, and the
 * exact mapping of crop-normalised model output back to full-frame normalised coordinates. Crops are axis-aligned
 * squares in PIXELS (so the model sees an undistorted patch) clamped to the frame.
 */
import type { PoseFrame } from "../types.ts";
import type { Pt } from "./graph.ts";

export interface Roi { x: number; y: number; width: number; height: number }

/** Map a point from crop-normalised coordinates to full-frame normalised coordinates (z kept, scaled to the frame width like MediaPipe's). */
export function cropToFrame(p: Pt, roi: Roi, frameW: number, frameH: number): Pt {
  return { x: (roi.x + p.x * roi.width) / frameW, y: (roi.y + p.y * roi.height) / frameH, ...(p.z !== undefined ? { z: (p.z * roi.width) / frameW } : {}), ...(p.visibility !== undefined ? { visibility: p.visibility } : {}) };
}
/** Inverse of cropToFrame (used by tests and by the overlay to show the crop). */
export function frameToCrop(p: Pt, roi: Roi, frameW: number, frameH: number): Pt {
  return { x: (p.x * frameW - roi.x) / roi.width, y: (p.y * frameH - roi.y) / roi.height };
}

const square = (cx: number, cy: number, side: number, W: number, H: number): Roi | null => {
  const s = Math.min(Math.round(side), W, H);
  if (s < 16) return null;
  const x = Math.round(Math.min(Math.max(cx - s / 2, 0), W - s)), y = Math.round(Math.min(Math.max(cy - s / 2, 0), H - s));
  return { x, y, width: s, height: s };
};
const vis = (p: Pt | undefined, min: number) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= min;

/**
 * Square crop for one hand: centred ahead of the wrist along the forearm (where the hand is), side = `scale` forearm
 * lengths (default 1.6), at least `minPx`. Null when the wrist or elbow is not visible.
 */
export function handRoi(pose: PoseFrame, side: "left" | "right", W: number, H: number, opts: { scale?: number; minPx?: number; minVisibility?: number } = {}): Roi | null {
  const { scale = 1.6, minPx = 96, minVisibility = 0.3 } = opts;
  const w = pose.image[side === "left" ? 15 : 16], e = pose.image[side === "left" ? 13 : 14];
  if (!vis(w, minVisibility) || !vis(e, minVisibility)) return null;
  const wx = w!.x * W, wy = w!.y * H, ex = e!.x * W, ey = e!.y * H;
  const fore = Math.hypot(wx - ex, wy - ey);
  if (!(fore > 0)) return null;
  // The hand extends ~0.45 forearm lengths beyond the wrist: centre the square there.
  const cx = wx + ((wx - ex) / fore) * fore * 0.35, cy = wy + ((wy - ey) / fore) * fore * 0.35;
  return square(cx, cy, Math.max(minPx, fore * scale), W, H);
}

/** Square crop for the face: centred on the nose, side = 2.2 x max(ear distance, 0.6 x shoulder width), at least `minPx`. */
export function faceRoi(pose: PoseFrame, W: number, H: number, opts: { minPx?: number; minVisibility?: number } = {}): Roi | null {
  const { minPx = 128, minVisibility = 0.3 } = opts;
  const n = pose.image[0];
  if (!vis(n, minVisibility)) return null;
  const d = (a: number, b: number) => (vis(pose.image[a], minVisibility) && vis(pose.image[b], minVisibility) ? Math.hypot((pose.image[a]!.x - pose.image[b]!.x) * W, (pose.image[a]!.y - pose.image[b]!.y) * H) : 0);
  const size = Math.max(d(7, 8), 0.6 * d(11, 12));
  if (!(size > 0)) return null;
  return square(n!.x * W, n!.y * H, Math.max(minPx, size * 2.2), W, H);
}
