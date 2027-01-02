import type { PoseFrame } from "./types.ts";

/**
 * Learned depth behind the pose model (bench/results/2027-01-02-depth). RESEARCH ONLY: nothing in the app loads it, the tracker
 * does not know it, and it never detects, counts or refuses a repetition. It reads the same body points as the tracker and
 * answers, for each picture, the joint bends as a laboratory would see them and how wrong it expects each of them to be.
 * Input is past pictures only. The weights were trained on COMFI and U-Limb/lower-limb marker recordings (CC BY 4.0) and are
 * handed in by the caller; they are not part of the app.
 */
const IN = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32] as const;
const OUT = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28] as const;
const FEATURES = IN.length * 6;
const WINDOW_MS = 2000; // body size comes from the last two seconds, as in training
/**
 * Only movements with laboratory recordings in the training data. On a movement it never saw (squat and sit-to-stand left out of
 * training) the network was no better than the pose model, 19 against 18 degrees, and still expected to be only 3 degrees wrong:
 * it cannot tell by itself that a movement is new to it. So the list decides, not the network.
 */
export const DEPTH_TRAINED_FOR: ReadonlySet<string> = new Set(["elbow-flexion", "shoulder-abduction", "squat", "sit-to-stand", "hip-abduction", "marching"]);
export const depthNetFor = (exerciseId: string, weights: DepthWeights): DepthNet | null => (DEPTH_TRAINED_FOR.has(exerciseId) ? new DepthNet(weights) : null);
export type DepthAngle = "elbow" | "knee" | "hip" | "arm";
const ORDER: readonly DepthAngle[] = ["elbow", "knee", "hip", "arm"];
export interface DepthReading { t: number; angle: Record<DepthAngle, [left: number, right: number]>; expectedError: Record<DepthAngle, [left: number, right: number]> }
/** Tensors by their training name, row-major. */
export type DepthWeights = { lagsMs: number[]; blocks: number; tensors: Record<string, { shape: number[]; data: Float32Array }> };

/** File: one JSON line (names, shapes, scales), newline, then int16 values. */
export function readDepthWeights(file: Uint8Array): DepthWeights {
  const end = file.indexOf(10);
  const head = JSON.parse(new TextDecoder().decode(file.subarray(0, end))) as { lagsMs: number[]; blocks: number; tensors: { name: string; shape: number[]; scale: number }[] };
  const view = new DataView(file.buffer, file.byteOffset + end + 1);
  const tensors: DepthWeights["tensors"] = {};
  let at = 0;
  for (const { name, shape, scale } of head.tensors) {
    const data = new Float32Array(shape.reduce((a, b) => a * b, 1));
    for (let i = 0; i < data.length; i++, at += 2) data[i] = view.getInt16(at, true) * scale;
    tensors[name] = { shape, data };
  }
  return { lagsMs: head.lagsMs, blocks: head.blocks, tensors };
}

const quantile = (values: number[], q: number) => {
  const s = [...values].sort((a, b) => a - b), x = q * (s.length - 1), i = Math.floor(x);
  return s[i]! + (x - i) * ((s[i + 1] ?? s[i]!) - s[i]!);
};
const silu = (v: Float32Array) => { for (let i = 0; i < v.length; i++) v[i] = v[i]! / (1 + Math.exp(-v[i]!)); return v; };
const between = (a: readonly number[], b: readonly number[]) =>
  Math.acos(Math.max(-1, Math.min(1, (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (Math.hypot(a[0]!, a[1]!, a[2]!) * Math.hypot(b[0]!, b[1]!, b[2]!) || 1)))) * (180 / Math.PI);

export class DepthNet {
  private past: { t: number; x: Float32Array; trunk3: number; trunk2: number }[] = [];
  private readonly w: DepthWeights;
  constructor(weights: DepthWeights) { this.w = weights; }

  private linear(name: string, v: Float32Array): Float32Array {
    const { shape, data } = this.w.tensors[`${name}.weight`]!, bias = this.w.tensors[`${name}.bias`]!.data, rows = shape[0]!, cols = shape[1]!, out = new Float32Array(rows);
    for (let r = 0; r < rows; r++) { let s = bias[r]!; const o = r * cols; for (let c = 0; c < cols; c++) s += data[o + c]! * v[c]!; out[r] = s; }
    return out;
  }
  private norm(name: string, v: Float32Array): Float32Array {
    const g = this.w.tensors[`${name}.weight`]!.data, b = this.w.tensors[`${name}.bias`]!.data, n = v.length, out = new Float32Array(n);
    let m = 0, s = 0;
    for (let i = 0; i < n; i++) m += v[i]! / n;
    for (let i = 0; i < n; i++) s += (v[i]! - m) ** 2 / n;
    const d = Math.sqrt(s + 1e-5);
    for (let i = 0; i < n; i++) out[i] = ((v[i]! - m) / d) * g[i]! + b[i]!;
    return out;
  }

  update(f: PoseFrame, aspect = 16 / 9): DepthReading | null {
    const W = f.world, P = f.image;
    if (!W || !P || W.length < 33 || P.length < 33) return null;
    const last = this.past[this.past.length - 1];
    if (last && (f.t <= last.t || f.t - last.t > 1000)) this.past = [];
    const mid = [(W[23]!.x + W[24]!.x) / 2, (W[23]!.y + W[24]!.y) / 2, (W[23]!.z + W[24]!.z) / 2] as const;
    const px = ((P[23]!.x + P[24]!.x) / 2) * aspect, py = (P[23]!.y + P[24]!.y) / 2;
    const now = { t: f.t, x: new Float32Array(FEATURES), trunk3: Math.hypot((W[11]!.x + W[12]!.x) / 2 - mid[0], (W[11]!.y + W[12]!.y) / 2 - mid[1], (W[11]!.z + W[12]!.z) / 2 - mid[2]), trunk2: Math.hypot(((P[11]!.x + P[12]!.x) / 2) * aspect - px, (P[11]!.y + P[12]!.y) / 2 - py) };
    this.past.push(now);
    while (this.past[0]!.t < f.t - WINDOW_MS) this.past.shift();
    const T = quantile(this.past.map((p) => p.trunk3), 0.5), S = quantile(this.past.map((p) => p.trunk2), 0.8);
    if (!(T > 0) || !(S > 0)) { this.past.pop(); return null; }
    IN.forEach((j, i) => now.x.set([(W[j]!.x - mid[0]) / T, (W[j]!.y - mid[1]) / T, (W[j]!.z - mid[2]) / T, (P[j]!.x * aspect - px) / S, (P[j]!.y - py) / S, P[j]!.visibility ?? 0], i * 6));
    const x = new Float32Array(FEATURES * this.w.lagsMs.length);
    this.w.lagsMs.forEach((lag, l) => { let best = this.past[0]!; for (const p of this.past) if (Math.abs(p.t - (f.t - lag)) < Math.abs(best.t - (f.t - lag))) best = p; x.set(best.x, l * FEATURES); });
    let h = silu(this.norm("n", this.linear("a", x)));
    for (let b = 0; b < this.w.blocks; b++) { const r = this.linear(`b.${b}.4`, silu(this.linear(`b.${b}.1`, this.norm(`b.${b}.0`, h)))); for (let i = 0; i < h.length; i++) r[i] = r[i]! + h[i]!; h = r; }
    const d = this.linear("o", h), u = this.linear("u", h);
    const at = (j: number) => { const i = OUT.indexOf(j as (typeof OUT)[number]), k = IN.indexOf(j as (typeof IN)[number]) * 6; return [now.x[k]! + d[i * 3]!, now.x[k + 1]! + d[i * 3 + 1]!, now.x[k + 2]! + d[i * 3 + 2]!]; };
    const sub = (a: number[], b: number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!], half = (a: number[], b: number[]) => [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2];
    const down = sub(half(at(23), at(24)), half(at(11), at(12))), bend = (a: number, b: number, c: number) => 180 - between(sub(at(a), at(b)), sub(at(c), at(b)));
    return {
      t: f.t,
      angle: { elbow: [bend(11, 13, 15), bend(12, 14, 16)], knee: [bend(23, 25, 27), bend(24, 26, 28)], hip: [bend(11, 23, 25), bend(12, 24, 26)], arm: [between(sub(at(13), at(11)), down), between(sub(at(14), at(12)), down)] },
      expectedError: Object.fromEntries(ORDER.map((k, i) => [k, [Math.exp(u[i * 2]!), Math.exp(u[i * 2 + 1]!)]])) as DepthReading["expectedError"],
    };
  }
}
