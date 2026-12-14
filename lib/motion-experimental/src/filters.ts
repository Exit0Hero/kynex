import type { Point3, PoseFrame } from "./types.ts";

/**
 * One Euro filter (Casiez, Roussel & Vogel, CHI 2012): low jitter when still,
 * low lag when moving. Public-domain algorithm, implemented from the paper.
 */
class OneEuro {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;

  constructor(minCutoff: number, beta: number, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, tMs: number): number {
    if (!Number.isFinite(x)) return x;
    if (this.xPrev === null) {
      this.xPrev = x;
      this.tPrev = tMs;
      return x;
    }
    const dt = Math.max((tMs - this.tPrev) / 1000, 1e-3);
    const dx = (x - this.xPrev) / dt;
    const aD = OneEuro.alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = OneEuro.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = tMs;
    return xHat;
  }
}

/** Match the existing tracker visibility and presence floors. Do not teach a filter from hidden joints. */
function usable(p: Point3 | undefined): boolean {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) &&
    Number.isFinite(p.visibility ?? 1) && (p.visibility ?? 1) >= 0.2 &&
    Number.isFinite(p.presence ?? 1) && (p.presence ?? 1) >= 0.5;
}

function clearJoint(filters: Map<string, OneEuro>, key: string): void {
  for (const axis of ["x", "y", "z"]) filters.delete(key + axis);
}

export interface SmootherOptions {
  minCutoff?: number;
  beta?: number;
  /**
   * Camera switch "measurementSmoothing" off: return each usable landmark's raw coordinates. Hidden or unusable joints
   * are still marked visibility 0 exactly as when smoothing, so switching smoothing off never exposes a hidden joint.
   */
  passThrough?: boolean;
  /** Attach the gated, unsmoothed landmarks to each output frame (PoseFrame.unsmoothed) for rep peak refinement. */
  keepUnsmoothed?: boolean;
  /**
   * Phase 8 (docs/camera-evidence/2026-12-14_anatomical-reliability-v2-criteria.md): angle (degrees) between the raw
   * world torso up-vector and the accepted orientation above which the world skeleton is treated as flipped. A single
   * flipped frame is withheld; a flip confirmed by the next frame restarts every world filter. Default 90 (a > 1,300
   * deg/s torso rotation at 15 fps). 0 disables.
   */
  worldFlipDeg?: number;
}

/** Consecutive raw frames further apart than this are not compared for a world flip (the filters see a gap anyway). */
const FLIP_MAX_GAP_MS = 250;

/** Raw world torso up-vector (hip midpoint to shoulder midpoint), or null when any torso joint is not usable. */
function torsoUp(world: Point3[], image: Point3[]): [number, number, number] | null {
  for (const k of [11, 12, 23, 24]) if (!usable(world[k]) || !usable(image[k])) return null;
  const [a, b, c, d] = [world[11]!, world[12]!, world[23]!, world[24]!];
  const v: [number, number, number] = [(a.x + b.x - c.x - d.x) / 2, (a.y + b.y - c.y - d.y) / 2, (a.z + b.z - c.z - d.z) / 2];
  return Math.hypot(...v) > 1e-6 ? v : null;
}

/** Smooths every coordinate of every landmark of a pose stream. */
export class PoseSmoother {
  private filters = new Map<string, OneEuro>();
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly passThrough: boolean;
  private readonly keepUnsmoothed: boolean;
  private readonly flipCos: number | null;
  private refUp: { t: number; v: [number, number, number] } | null = null;
  private pendingUp: [number, number, number] | null = null;
  /** Diagnostics: single flipped frames withheld, and confirmed flips that restarted the world filters. */
  worldHeld = 0;
  worldResets = 0;

  constructor(opts: SmootherOptions = {}) {
    this.minCutoff = opts.minCutoff ?? 1.2;
    this.beta = opts.beta ?? 0.05;
    this.passThrough = opts.passThrough ?? false;
    this.keepUnsmoothed = opts.keepUnsmoothed ?? false;
    const deg = opts.worldFlipDeg ?? 90;
    this.flipCos = deg > 0 ? Math.cos((deg * Math.PI) / 180) : null;
  }

  private cosTo(a: [number, number, number], b: [number, number, number]): number {
    return (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
  }

  /** Classify this raw frame against the accepted world orientation and update the orientation state. */
  private worldFlip(frame: PoseFrame): "held" | "reset" | null {
    if (this.flipCos === null) return null;
    const v = torsoUp(frame.world, frame.image), ref = this.refUp;
    if (!v) { this.pendingUp = null; return null; }
    if (!ref || !(frame.t > ref.t) || frame.t - ref.t > FLIP_MAX_GAP_MS || this.cosTo(v, ref.v) >= this.flipCos) {
      this.refUp = { t: frame.t, v };
      this.pendingUp = null;
      return null;
    }
    // Flipped against the accepted orientation. Confirmed only when the previous frame flipped the same way.
    if (this.pendingUp && this.cosTo(v, this.pendingUp) >= this.flipCos) {
      this.refUp = { t: frame.t, v };
      this.pendingUp = null;
      return "reset";
    }
    this.pendingUp = v;
    this.refUp = { t: frame.t, v: ref.v };
    return "held";
  }

  private f(key: string): OneEuro {
    let v = this.filters.get(key);
    if (!v) {
      v = new OneEuro(this.minCutoff, this.beta);
      this.filters.set(key, v);
    }
    return v;
  }

  private smoothSet(prefix: string, pts: Point3[], t: number, image: Point3[]): Point3[] {
    return pts.map((p, i) => {
      if (!usable(p) || !usable(image[i])) {
        clearJoint(this.filters, `${prefix}${i}`);
        return { ...p, visibility: 0 };
      }
      if (this.passThrough) return { x: p.x, y: p.y, z: p.z, visibility: p.visibility, ...(p.presence !== undefined ? { presence: p.presence } : {}) };
      return {
      x: this.f(`${prefix}${i}x`).filter(p.x, t),
      y: this.f(`${prefix}${i}y`).filter(p.y, t),
      z: this.f(`${prefix}${i}z`).filter(p.z, t),
      visibility: p.visibility,
      // Fix 2.2: framing needs MediaPipe's presence score; it is passed through, never smoothed.
      ...(p.presence !== undefined ? { presence: p.presence } : {}),
      };
    });
  }

  apply(frame: PoseFrame): PoseFrame {
    // Never interpolate between two incompatible 3D configurations: withhold a single flipped frame's world landmarks,
    // and restart every world filter from the new orientation once the flip is confirmed.
    const flip = this.worldFlip(frame);
    if (flip === "reset") {
      for (const k of [...this.filters.keys()]) if (k.startsWith("w")) this.filters.delete(k);
      this.worldResets++;
    }
    if (flip === "held") this.worldHeld++;
    const withheld = (pts: Point3[]) => pts.map(() => ({ x: NaN, y: NaN, z: NaN, visibility: 0 }));
    const out: PoseFrame = {
      t: frame.t,
      aspect: frame.aspect,
      image: this.smoothSet("i", frame.image, frame.t, frame.image),
      world: flip === "held" ? withheld(frame.world) : this.smoothSet("w", frame.world, frame.t, frame.image),
      // P3.1: which hidden joints a guard marked suspect (metadata only; nothing smoothed or invented).
      ...(frame.suspect ? { suspect: frame.suspect } : {}),
      ...(flip ? { worldFlip: flip } : {}),
    };
    if (this.keepUnsmoothed) {
      // The same hidden-joint gate as the smoothed landmarks, with the model's own coordinates.
      const gate = (pts: Point3[]) => pts.map((p, i) => (usable(p) && usable(frame.image[i]) ? { ...p } : { ...p, visibility: 0 }));
      out.unsmoothed = { image: gate(frame.image), world: flip === "held" ? withheld(frame.world) : gate(frame.world) };
    }
    return out;
  }

  reset(): void {
    this.filters.clear();
    this.refUp = null;
    this.pendingUp = null;
  }
}

/**
 * Phase 2 fix 2.1 (CAMERA_ROADMAP.md): settings for the skeleton that is DRAWN on screen. Faster than PoseSmoother's
 * (min cutoff 1.2, beta 0.05), which made the drawn skeleton trail the pose model by 65-140 ms. Checked offline on a
 * development recording (Mendeley subject 001) outside the frozen Phase 2 cases. Attempt 1 (1.0 / 10) missed A1 on a slow
 * mover and A2 narrowly; attempt 2 raises both, chosen by a rule on subject 001 (lag <= 20 ms, hips <= 2%, jitter <= 85% of raw).
 */
export const DISPLAY_SMOOTHING = { minCutoff: 2.0, beta: 20 } as const;

/**
 * Smooths image landmarks for drawing only. Never feed its output to ExerciseTracker or any other movement evaluation:
 * counting, form checks and framing keep using PoseSmoother. World landmarks pass through unchanged (not drawn).
 */
export class DisplaySmoother {
  private filters = new Map<string, OneEuro>();

  private f(key: string): OneEuro {
    let v = this.filters.get(key);
    if (!v) {
      v = new OneEuro(DISPLAY_SMOOTHING.minCutoff, DISPLAY_SMOOTHING.beta);
      this.filters.set(key, v);
    }
    return v;
  }

  apply(frame: PoseFrame): PoseFrame {
    return {
      ...frame,
      image: frame.image.map((p, i) => {
        if (!usable(p)) {
          clearJoint(this.filters, `${i}`);
          return { ...p, visibility: 0 };
        }
        return { ...p, x: this.f(`${i}x`).filter(p.x, frame.t), y: this.f(`${i}y`).filter(p.y, frame.t) };
      }),
    };
  }

  reset(): void {
    this.filters.clear();
  }
}
