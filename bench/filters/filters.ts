/**
 * Landmark filters compared in the measurement-filter study. All work per coordinate, at the same place in the pipeline
 * as the engine's PoseSmoother (model output -> filter -> tracker), and all apply the engine's hidden-joint gate: a
 * joint with visibility < 0.2 or presence < 0.5 is marked visibility 0 and its filter state is cleared, so no filter
 * ever carries a hidden joint forward or presents it as observed. None of them reconstructs a joint.
 *
 * Research code: nothing here is used by the app. A filter moves into lib/motion-experimental only after the study's
 * evaluation and a physical check.
 */
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import type { FrameFilter } from "../src/pipeline.ts";

const usable = (p: Point3 | undefined) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) &&
  (p.visibility ?? 1) >= 0.2 && (p.presence ?? 1) >= 0.5;

/** Per-coordinate scalar filter: value, time (ms), confidence 0..1, body scale (units per body length). */
interface Scalar { step(x: number, tMs: number, conf: number, scale: number): number }

/** Runs one Scalar per landmark coordinate (image x, y; world x, y, z) with the hidden-joint gate. */
class PerCoordinate implements FrameFilter {
  private st = new Map<string, Scalar>();
  private scaleImg = NaN;
  private scaleW = NaN;
  private readonly make: (space: "i" | "w", axis: string) => Scalar;
  private readonly smoothImageZ: boolean;
  constructor(make: (space: "i" | "w", axis: string) => Scalar, smoothImageZ = false) {
    this.make = make;
    this.smoothImageZ = smoothImageZ;
  }
  reset() { this.st.clear(); this.scaleImg = NaN; this.scaleW = NaN; }
  private get(k: string, space: "i" | "w", axis: string): Scalar {
    let s = this.st.get(k);
    if (!s) { s = this.make(space, axis); this.st.set(k, s); }
    return s;
  }
  private drop(prefix: string) { for (const a of ["x", "y", "z"]) this.st.delete(prefix + a); }
  /** Torso length (shoulder-mid to hip-mid), slowly tracked: the body's own scale, for distance-invariant tuning. */
  private updateScale(f: PoseFrame) {
    const torso = (pts: Point3[], ax: number) => {
      const [a, b, c, d] = [pts[11], pts[12], pts[23], pts[24]];
      if (![a, b, c, d].every(usable)) return NaN;
      return Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2, ax === 0 ? 0 : 0);
    };
    const ti = torso(f.image, f.aspect || 1), tw = torso(f.world, 1);
    if (Number.isFinite(ti) && ti > 0.02) this.scaleImg = Number.isFinite(this.scaleImg) ? 0.95 * this.scaleImg + 0.05 * ti : ti;
    if (Number.isFinite(tw) && tw > 0.1) this.scaleW = Number.isFinite(this.scaleW) ? 0.95 * this.scaleW + 0.05 * tw : tw;
  }
  apply(f: PoseFrame): PoseFrame {
    this.updateScale(f);
    const si = Number.isFinite(this.scaleImg) ? this.scaleImg : 0.2, sw = Number.isFinite(this.scaleW) ? this.scaleW : 0.5;
    const one = (space: "i" | "w", pts: Point3[]) => pts.map((p, i) => {
      if (!usable(p) || !usable(f.image[i])) { this.drop(`${space}${i}`); return { ...p, visibility: 0 }; }
      const conf = Math.min(1, Math.max(0, f.image[i]!.visibility ?? 1));
      const s = space === "i" ? si : sw;
      return {
        ...p,
        x: this.get(`${space}${i}x`, space, "x").step(p.x, f.t, conf, s),
        y: this.get(`${space}${i}y`, space, "y").step(p.y, f.t, conf, s),
        z: space === "w" || this.smoothImageZ ? this.get(`${space}${i}z`, space, "z").step(p.z, f.t, conf, s) : p.z,
      };
    });
    return { ...f, image: one("i", f.image), world: one("w", f.world) };
  }
}

/* ------------------------------------------------------------------ */

/** Unfiltered baseline: raw coordinates, hidden-joint gate only. */
export const raw = (): FrameFilter => new PerCoordinate(() => ({ step: (x) => x }));

/** The engine's current measurement smoother, unchanged (One Euro 1.2 Hz / beta 0.05 on every coordinate). */
export const currentOneEuro = (): FrameFilter => new PoseSmoother();

const alpha = (cutoffHz: number, dtS: number) => 1 / (1 + 1 / (2 * Math.PI * cutoffHz * dtS));

/**
 * One Euro (Casiez et al. 2012), scale-invariant: speed is measured in body lengths per second (torso as the ruler), so
 * one beta means the same for image coordinates, world metres, near and far subjects. The engine's version applies one
 * beta to both unit systems, which in practice makes it a fixed ~1.2 Hz low-pass. Optional confidence scaling lowers the
 * cutoff for low-visibility joints (conf^k), and an optional innovation gate holds a one-off jump (> gate x the running
 * residual scale) for at most two frames instead of following it.
 */
export interface OneEuroParams { minCutoff: number; beta: number; dCutoff?: number; confPower?: number; gate?: number }
export const oneEuro = (pImg: OneEuroParams, pW: OneEuroParams = pImg): FrameFilter => new PerCoordinate((space) => {
  const P = space === "i" ? pImg : pW;
  let x: number | null = null, dx = 0, t = 0, resid = NaN, held = 0;
  return {
    step(v, tMs, conf, scale) {
      if (x === null) { x = v; t = tMs; return v; }
      const dt = Math.max((tMs - t) / 1000, 1e-3);
      if (P.gate && Number.isFinite(resid) && Math.abs(v - x) > P.gate * Math.max(resid, 1e-4 * scale) && held < 2) {
        held++; t = tMs; return x; // hold through a one-off jump; a sustained change is followed after 2 frames
      }
      held = 0;
      const rawDx = (v - x) / dt;
      const aD = alpha(P.dCutoff ?? 1, dt);
      dx = aD * rawDx + (1 - aD) * dx;
      let cutoff = P.minCutoff + P.beta * Math.abs(dx) / scale;
      if (P.confPower) cutoff *= Math.pow(Math.max(conf, 0.05), P.confPower);
      const a = alpha(cutoff, dt);
      const nx = a * v + (1 - a) * x;
      const r = Math.abs(v - nx);
      resid = Number.isFinite(resid) ? 0.9 * resid + 0.1 * r : r;
      x = nx; t = tMs;
      return nx;
    },
  };
});

/**
 * Velocity-adaptive low-pass: cutoff moves between fMin (still) and fMax (moving) according to the measured speed
 * relative to the noise-level speed (|v| / (c x noise speed)), both from the signal itself. Different mechanism from One
 * Euro: the switch point adapts to each joint's own noise instead of a fixed beta.
 */
export interface VelocityParams { fMin: number; fMax: number; c: number }
export const velocityAdaptive = (P: VelocityParams): FrameFilter => new PerCoordinate(() => {
  let x: number | null = null, t = 0, v = 0, noiseV = NaN, prevRaw = 0;
  return {
    step(z, tMs) {
      if (x === null) { x = z; t = tMs; prevRaw = z; return z; }
      const dt = Math.max((tMs - t) / 1000, 1e-3);
      const rv = (z - prevRaw) / dt;
      prevRaw = z;
      const aV = alpha(2, dt);
      v = aV * rv + (1 - aV) * v; // smoothed speed (signal)
      const n = Math.abs(rv - v); // speed residual ~ noise
      noiseV = Number.isFinite(noiseV) ? 0.98 * noiseV + 0.02 * n : n;
      const k = Math.min(1, Math.abs(v) / (P.c * Math.max(noiseV, 1e-6)));
      const a = alpha(P.fMin + (P.fMax - P.fMin) * k, dt);
      x = a * z + (1 - a) * x; t = tMs;
      return x;
    },
  };
});

/**
 * Constant-velocity Kalman filter per coordinate, white-noise acceleration q (units / s^2, in body lengths), measurement
 * noise r (body lengths) inflated for low visibility (r / conf^2), and an innovation gate (Mahalanobis > gate: the
 * measurement is skipped, at most 3 in a row, then the state is reset to the measurement).
 */
export interface KalmanParams { q: number; r: number; gate?: number }
export const kalmanCV = (pImg: KalmanParams, pW: KalmanParams = pImg): FrameFilter => new PerCoordinate((space) => {
  const P = space === "i" ? pImg : pW;
  let x = NaN, v = 0, p00 = 1, p01 = 0, p11 = 1, t = 0, skipped = 0;
  return {
    step(z, tMs, conf, scale) {
      if (!Number.isFinite(x)) { x = z; v = 0; p00 = (P.r * scale) ** 2; p01 = 0; p11 = (scale * 2) ** 2; t = tMs; return z; }
      const dt = Math.max((tMs - t) / 1000, 1e-3);
      t = tMs;
      // predict
      x += v * dt;
      const q = (P.q * scale) ** 2;
      const n00 = p00 + dt * (2 * p01 + dt * p11) + (q * dt ** 4) / 4;
      const n01 = p01 + dt * p11 + (q * dt ** 3) / 2;
      const n11 = p11 + q * dt * dt;
      p00 = n00; p01 = n01; p11 = n11;
      // update
      const R = (P.r * scale) ** 2 / Math.max(conf, 0.05) ** 2;
      const S = p00 + R;
      const y = z - x;
      if (P.gate && (y * y) / S > P.gate * P.gate) {
        if (++skipped <= 3) return x;
        x = z; v = 0; p00 = R; p01 = 0; p11 = (scale * 2) ** 2; skipped = 0; return z;
      }
      skipped = 0;
      const k0 = p00 / S, k1 = p01 / S;
      x += k0 * y; v += k1 * y;
      p11 -= k1 * p01; p01 -= k0 * p01; p00 -= k0 * p00;
      return x;
    },
  };
});
