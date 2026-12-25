/**
 * EXPERIMENTAL (switch hybridDetector): NanoDet-Plus-m 320 (RangiLyu/nanodet, Apache-2.0, COCO) pre- and post-processing.
 * Output tensor [1, 2125, 112]: per anchor 80 class scores (sigmoid already applied) + 4 x 8 distance logits, strides
 * 8/16/32/64 over a 320 x 320 input. Only the COCO "person" class (index 0) is used. Pure code, unit-tested.
 */
import type { PersonBox } from "./hybrid-gate.ts";

export const DET_SIZE = 320;
const STRIDES = [8, 16, 32, 64] as const, REG = 8, ROW = 112;
const MEAN = [103.53, 116.28, 123.675] as const, STD = [57.375, 57.12, 58.395] as const; // BGR, config nanodet-plus-m_320.yml

/** RGBA pixels of a 320 x 320 picture -> the model's BGR planar float input. */
export function preprocessNanodet(rgba: Uint8ClampedArray | Uint8Array): Float32Array {
  const n = DET_SIZE * DET_SIZE, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    out[i] = (rgba[4 * i + 2]! - MEAN[0]) / STD[0];
    out[n + i] = (rgba[4 * i + 1]! - MEAN[1]) / STD[1];
    out[2 * n + i] = (rgba[4 * i]! - MEAN[2]) / STD[2];
  }
  return out;
}

function expected(d: ArrayLike<number>, o: number): number {
  let mx = -Infinity;
  for (let k = 0; k < REG; k++) mx = Math.max(mx, d[o + k]!);
  let sum = 0, e = 0;
  for (let k = 0; k < REG; k++) { const w = Math.exp(d[o + k]! - mx); sum += w; e += w * k; }
  return e / sum;
}

const iou = (a: PersonBox, b: PersonBox): number => {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = ix * iy, u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return u > 0 ? inter / u : 0;
};

/** Person boxes, picture-normalised, score >= thr, after NMS (IoU 0.5), at most 6. */
export function decodeNanodet(d: ArrayLike<number>, thr = 0.25): PersonBox[] {
  const boxes: PersonBox[] = [];
  let row = 0;
  for (const s of STRIDES) {
    const w = Math.ceil(DET_SIZE / s);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++, row++) {
      const o = row * ROW, score = d[o]!;
      if (!(score >= thr)) continue;
      const cx = x * s, cy = y * s, r = o + 80;
      const l = expected(d, r) * s, t = expected(d, r + REG) * s, rr = expected(d, r + 2 * REG) * s, b = expected(d, r + 3 * REG) * s;
      boxes.push([Math.max(0, (cx - l) / DET_SIZE), Math.max(0, (cy - t) / DET_SIZE), Math.min(1, (cx + rr) / DET_SIZE), Math.min(1, (cy + b) / DET_SIZE), score]);
    }
  }
  boxes.sort((a, b) => b[4] - a[4]);
  const keep: PersonBox[] = [];
  for (const b of boxes) { if (keep.every((k) => iou(k, b) < 0.5)) keep.push(b); if (keep.length >= 6) break; }
  return keep;
}

/** Rows the model produces for a 320 input (1600 + 400 + 100 + 25). */
export const NANODET_ROWS = STRIDES.reduce((a, s) => a + Math.ceil(DET_SIZE / s) ** 2, 0);
