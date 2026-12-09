/**
 * Secondary-model output adapters. Ported unchanged in behaviour from feat/multi-model-movement-engine @ e66cdd5
 * (artifacts/web/src/lib/movenet-adapter.ts and rtm-adapter.ts, which pass their tests), moved here so the arbitration
 * core can use them without a browser. Every secondary point is 2D: z is NaN (no invented depth), and a landmark the
 * secondary model does not define stays unavailable (visibility 0, coordinates NaN).
 */
import type { Point3 } from "../types.ts";

/** COCO-17 keypoint i -> MediaPipe-33 index. */
export const COCO_TO_MEDIAPIPE = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28] as const;

export interface Letterbox { size: number; x: number; y: number; width: number; height: number }

export function letterbox(width: number, height: number, size: number): Letterbox {
  if (![width, height, size].every((n) => Number.isFinite(n) && n > 0)) throw Error("Invalid image geometry");
  const scale = Math.min(size / width, size / height);
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  return { size, x: Math.floor((size - w) / 2), y: Math.floor((size - h) / 2), width: w, height: h };
}

const empty = (): Point3 => ({ x: NaN, y: NaN, z: NaN, visibility: 0 });

/** MoveNet single-pose output: 17 triples (y, x, score) normalised to the padded square. */
export function decodeMoveNet(values: ArrayLike<number>, box: Letterbox): Point3[] {
  if (values.length !== 51) throw Error("Unexpected MoveNet output");
  const out = Array.from({ length: 33 }, empty);
  for (let i = 0; i < 17; i++) {
    const y = (Number(values[i * 3]) * box.size - box.y) / box.height;
    const x = (Number(values[i * 3 + 1]) * box.size - box.x) / box.width;
    const score = Number(values[i * 3 + 2]);
    if (![x, y, score].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1 || score < 0 || score > 1) continue;
    out[COCO_TO_MEDIAPIPE[i]!] = { x, y, z: NaN, visibility: score };
  }
  return out;
}

export type RTMKind = "rtmpose" | "rtmw";
export const RTM_WIDTH = 192, RTM_HEIGHT = 256;
export const RTM_COUNT: Record<RTMKind, number> = { rtmpose: 17, rtmw: 133 };
export const WHOLEBODY_REGIONS = { body: [0, 17], feet: [17, 23], face: [23, 91], leftHand: [91, 112], rightHand: [112, 133] } as const;
export interface RTMPoint { x: number; y: number; response: number }
export interface SimCC { dims: readonly number[]; data: ArrayLike<number> }
export interface Crop { x: number; y: number; width: number; height: number }

function peak(data: ArrayLike<number>, offset: number, n: number): { index: number; value: number } | null {
  let index = -1, value = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = data[offset + i]!;
    if (!Number.isFinite(v)) return null;
    if (v > value) { index = i; value = v; }
  }
  return index >= 0 && value > 0 ? { index, value } : null;
}

/** SimCC axis outputs are raw responses, not calibrated probabilities. Axes are identified by shape. */
export function decodeRTM(kind: RTMKind, outputs: readonly SimCC[], roi: Crop): Array<RTMPoint | null> {
  const n = RTM_COUNT[kind], nx = RTM_WIDTH * 2, ny = RTM_HEIGHT * 2;
  if (![roi.x, roi.y, roi.width, roi.height].every(Number.isFinite) || roi.width <= 0 || roi.height <= 0) throw Error("Invalid RTM crop");
  if (outputs.length !== 2) throw Error("Expected two SimCC axes");
  const axis = (bins: number) => {
    const m = outputs.filter((o) => o.dims.join(",") === "1," + n + "," + bins && o.data.length === n * bins);
    if (m.length !== 1) throw Error("Unexpected RTM SimCC output shape");
    return m[0]!.data;
  };
  const x = axis(nx), y = axis(ny);
  return Array.from({ length: n }, (_, i) => {
    const a = peak(x, i * nx, nx), b = peak(y, i * ny, ny);
    if (!a || !b) return null;
    const u = roi.x + (a.index / nx) * roi.width, v = roi.y + (b.index / ny) * roi.height;
    return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { x: u, y: v, response: Math.min(a.value, b.value) } : null;
  });
}

/** Exact body correspondences only, response >= 0.6; never invents depth. */
export function projectRTM(points: readonly (RTMPoint | null)[]): Point3[] {
  if (points.length !== 17 && points.length !== 133) throw Error("Unexpected landmark count");
  const out = Array.from({ length: 33 }, empty);
  for (let i = 0; i < 17; i++) {
    const p = points[i];
    if (p && Number.isFinite(p.response) && p.response >= 0.6) out[COCO_TO_MEDIAPIPE[i]!] = { x: p.x, y: p.y, z: NaN, visibility: Math.min(1, p.response) };
  }
  return out;
}
