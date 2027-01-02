import { idx, type Side } from "./landmarks.ts";
import type { Point3, PoseFrame } from "./types.ts";

/**
 * Elbow bend with the lost depth put back. Against laboratory joint centres the pose model's picture positions are good,
 * but its depth is not: in mid-curl the forearm comes too little towards the camera, and in a full curl the elbow is put
 * behind the shoulder, so a real 150 degree bend reads about 90 (bench/results/2027-01-02-angle-benchmark).
 * A person's forearm and upper arm do not change length. Their lengths are learned from the pictures seen so far, and the
 * depth is what is left over after the part seen in the picture. No fixed number of degrees, no changed limit.
 * Hand below the elbow: forearm depth from its own length, upper arm as the model has it. Hand well above the elbow:
 * the elbow is no longer trusted to be behind. Only the 3D wrist point is rewritten; picture positions never change.
 */
const NEED = 30; // pictures before anything is corrected
const RISE: readonly [number, number] = [80, 110]; // degrees of bend told only by how far the hand came up along the upper arm
const KEPT: readonly [number, number] = [0.95, 0.8]; // share of its own length: nothing added above the first, everything below the second
const MOST = 150; // an elbow does not bend further
const BIN = 0.002;

/** Running share of a stream of lengths: no future pictures, no growing list. */
class Share {
  private n = new Uint32Array(500);
  count = 0;
  add(v: number): void { if (v > 0) { const i = Math.min(499, Math.floor(v / BIN)); this.n[i] = this.n[i]! + 1; this.count++; } }
  at(p: number): number { let c = 0; for (let i = 0; i < 500; i++) { c += this.n[i]!; if (c > p * this.count) return (i + 0.5) * BIN; } return 0; }
}
type Arm = { fore3: Share; fore2: Share; upper3: Share; upper2: Share };
const arm = (): Arm => ({ fore3: new Share(), fore2: new Share(), upper3: new Share(), upper2: new Share() });
const DEG = 180 / Math.PI;
const bend = (ux: number, uy: number, uz: number, wx: number, wy: number, wz: number) => 180 - Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz) || 1)))) * DEG;

export class ElbowDepth {
  private arms: Record<Side, Arm> = { left: arm(), right: arm() };

  reset(): void { this.arms = { left: arm(), right: arm() }; }

  apply(f: PoseFrame): PoseFrame {
    const world = this.points(f, f.image, f.world, true), raw = f.unsmoothed && this.points(f, f.unsmoothed.image, f.unsmoothed.world, false);
    return world || raw ? { ...f, ...(world ? { world } : {}), ...(raw ? { unsmoothed: { image: f.unsmoothed!.image, world: raw } } : {}) } : f;
  }

  private points(f: PoseFrame, im: Point3[], w3: Point3[], learn: boolean): Point3[] | null {
    const mid = (p: Point3[], a: number, b: number, sx: number) => ({ x: ((p[a]!.x + p[b]!.x) / 2) * sx, y: (p[a]!.y + p[b]!.y) / 2 });
    const si = mid(im, 11, 12, f.aspect), hi = mid(im, 23, 24, f.aspect), sw = mid(w3, 11, 12, 1), hw = mid(w3, 23, 24, 1);
    const scale = Math.hypot(si.x - hi.x, si.y - hi.y) / Math.hypot(sw.x - hw.x, sw.y - hw.y); // picture units per metre at the trunk
    if (!Number.isFinite(scale) || scale <= 0) return null;
    let out: Point3[] | null = null;
    for (const side of ["left", "right"] as const) {
      const S = idx(side, "Shoulder"), E = idx(side, "Elbow"), W = idx(side, "Wrist");
      if ([S, E, W].some((i) => (im[i]!.visibility ?? 1) < 0.5)) continue;
      const flat = (a: number) => [((im[a]!.x - im[E]!.x) * f.aspect) / scale, (im[a]!.y - im[E]!.y) / scale] as const, deep = (a: number) => [w3[a]!.x - w3[E]!.x, w3[a]!.y - w3[E]!.y, w3[a]!.z - w3[E]!.z] as const;
      const [ux, uy] = flat(S), [wx, wy] = flat(W), u = deep(S), w = deep(W), A = this.arms[side], uf = Math.hypot(ux, uy), wf = Math.hypot(wx, wy);
      if (learn) { A.fore3.add(Math.hypot(...w)); A.fore2.add(wf); A.upper3.add(Math.hypot(...u)); A.upper2.add(uf); }
      if (A.fore3.count < NEED || !(uf > 0)) continue;
      const fore = Math.max(A.fore3.at(0.8), A.fore2.at(0.95)), upper = Math.max(A.upper3.at(0.8), A.upper2.at(0.95)), way = w[2] < 0 ? -1 : 1;
      const wz = way * Math.sqrt(Math.max(0, fore * fore - wf * wf)), uz = way * Math.sqrt(Math.max(0, upper * upper - uf * uf));
      const rise = 180 - Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy) / uf / fore))) * DEG, k = Math.max(0, Math.min(1, (rise - RISE[0]) / (RISE[1] - RISE[0]))), g = k * k * (3 - 2 * k);
      // A forearm that already has its own length has lost no depth: leave it, so a hanging arm still reads as hanging.
      const short = Math.max(0, Math.min(1, (KEPT[0] - Math.hypot(...w) / fore) / (KEPT[0] - KEPT[1]))), model = bend(...u, ...w);
      const low = model + (bend(ux, uy, u[2], wx, wy, wz) - model) * short, high = (bend(ux, uy, 0, wx, wy, wz) + bend(ux, uy, uz, wx, wy, wz)) / 2, angle = Math.min(Math.max(model, MOST), low + (high - low) * g);
      // Put the wrist where the model's own upper arm and plane of bending give exactly this angle.
      const un = Math.hypot(...u), h = u.map((v) => v / un), along = w[0] * h[0]! + w[1] * h[1]! + w[2] * h[2]!, side3 = w.map((v, i) => v - along * h[i]!), sn = Math.hypot(...side3);
      if (!(un > 0) || !(sn > 1e-4) || !Number.isFinite(angle)) continue;
      const a = (180 - angle) / DEG, to = h.map((v, i) => fore * (Math.cos(a) * v + (Math.sin(a) * side3[i]!) / sn));
      out ??= [...w3];
      out[W] = { ...w3[W]!, x: w3[E]!.x + to[0]!, y: w3[E]!.y + to[1]!, z: w3[E]!.z + to[2]! };
    }
    return out;
  }
}
