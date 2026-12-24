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
  private readonly adaptive: boolean;
  private readonly drawing: boolean;

  constructor(minCutoff: number, beta: number, dCutoff = 1, adaptive = false, drawing = false) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.adaptive = adaptive;
    this.drawing = drawing;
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
    // Accelerate only sustained motion. Bound the added gain and avoid
    // following isolated jumps or increasing the cutoff on stationary noise.
    const speed = Math.abs(dxHat);
    const boost = this.adaptive && dx * this.dxPrev > 0 && dt <= .15
      ? Math.min(4, 5 * Math.max(0, Math.min(speed, Math.abs(this.dxPrev)) - .22)) : 0;
    // Display only. Ease out of the stationary noise band as the joint moves.
    // A bounded response follows observed positions without extrapolation.
    const motion = this.drawing ? Math.min(1,Math.max(0,(Math.abs(x-this.xPrev)-.007)/.02)) : 0;
    const follow = this.drawing && dx * this.dxPrev > 0 ? Math.min(18, 100 * Math.max(0, speed - .045)) : 0;
    const cutoff = this.minCutoff + this.beta * speed + boost + follow + 32*motion*motion*(3-2*motion);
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

export interface SmootherOptions {
  minCutoff?: number;
  beta?: number;
  adaptiveMeasurement?: boolean;
  /**
   * Camera switch "measurementSmoothing" off: return each usable landmark's raw coordinates. Hidden or unusable joints
   * are still marked visibility 0 exactly as when smoothing, so switching smoothing off never exposes a hidden joint.
   */
  passThrough?: boolean;
  /** Attach the gated, unsmoothed landmarks to each output frame (PoseFrame.unsmoothed) for rep peak refinement. */
  keepUnsmoothed?: boolean;
}

/** Smooths every coordinate of every landmark of a pose stream. */
export class PoseSmoother {
  private filters: (OneEuro | undefined)[] = [];
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly adaptiveMeasurement: boolean;
  private readonly passThrough: boolean;
  private readonly keepUnsmoothed: boolean;

  constructor(opts: SmootherOptions = {}) {
    this.minCutoff = opts.minCutoff ?? 1.2;
    this.beta = opts.beta ?? 0.05;
    this.adaptiveMeasurement = opts.adaptiveMeasurement ?? false;
    this.passThrough = opts.passThrough ?? false;
    this.keepUnsmoothed = opts.keepUnsmoothed ?? false;
  }

  private f(key: number): OneEuro {
    let v = this.filters[key];
    if (!v) {
      v = new OneEuro(this.minCutoff, this.beta, 1, this.adaptiveMeasurement);
      this.filters[key] = v;
    }
    return v;
  }

  private smoothSet(offset: number, pts: Point3[], t: number, image: Point3[], suspect?: readonly number[]): Point3[] {
    return pts.map((p, i) => {
      // Six independent axis slots per landmark, image at 0–2 and world at 3–5.
      const key = i * 6 + offset;
      if (suspect?.includes(i) || !usable(p) || !usable(image[i])) {
        this.filters[key] = this.filters[key + 1] = this.filters[key + 2] = undefined;
        return { ...p, visibility: 0 };
      }
      if (this.passThrough) return { x: p.x, y: p.y, z: p.z, visibility: p.visibility, ...(p.presence !== undefined ? { presence: p.presence } : {}) };
      return {
      x: this.f(key).filter(p.x, t),
      y: this.f(key + 1).filter(p.y, t),
      z: this.f(key + 2).filter(p.z, t),
      visibility: p.visibility,
      // Fix 2.2: framing needs MediaPipe's presence score; it is passed through, never smoothed.
      ...(p.presence !== undefined ? { presence: p.presence } : {}),
      };
    });
  }

  apply(frame: PoseFrame): PoseFrame {
    if (frame.reacquired) this.reset();
    const out: PoseFrame = {
      ...(frame.reacquired ? { reacquired: true } : {}),
      t: frame.t,
      aspect: frame.aspect,
      image: this.smoothSet(0, frame.image, frame.t, frame.image, frame.suspect),
      world: this.smoothSet(3, frame.world, frame.t, frame.image, frame.suspect),
      // P3.1: which hidden joints a guard marked suspect (metadata only; nothing smoothed or invented).
      ...(frame.suspect ? { suspect: frame.suspect } : {}),
    };
    if (this.keepUnsmoothed) {
      // The same hidden-joint gate as the smoothed landmarks, with the model's own coordinates.
      const gate = (pts: Point3[]) => pts.map((p, i) => (!frame.suspect?.includes(i) && usable(p) && usable(frame.image[i]) ? { ...p } : { ...p, visibility: 0 }));
      out.unsmoothed = { image: gate(frame.image), world: gate(frame.world) };
    }
    return out;
  }

  reset(): void {
    this.filters.length = 0;
  }
}

/** Drawing only. Lower steady-state gain with extra response to displacement
 * and sustained motion. Synthetic comparison in bench/phase13. */
export const DISPLAY_SMOOTHING = { minCutoff: 1.2, beta: 12 } as const;

/**
 * Smooths image landmarks for drawing only. Never feed its output to ExerciseTracker or any other movement evaluation:
 * counting, form checks and framing keep using PoseSmoother. World landmarks pass through unchanged (not drawn).
 */
export class DisplaySmoother {
  private filters: (OneEuro | undefined)[] = [];
  private readonly minCutoff: number;
  private readonly beta: number;
  /** Defaults are the shipped DISPLAY_SMOOTHING; other values are for display experiments (24 Dec 2026 criteria). */
  constructor(opts: { minCutoff?: number; beta?: number } = {}) {
    this.minCutoff = opts.minCutoff ?? DISPLAY_SMOOTHING.minCutoff;
    this.beta = opts.beta ?? DISPLAY_SMOOTHING.beta;
  }

  private f(key: number): OneEuro {
    let v = this.filters[key];
    if (!v) {
      v = new OneEuro(this.minCutoff, this.beta, 1, false, true);
      this.filters[key] = v;
    }
    return v;
  }

  apply(frame: PoseFrame): PoseFrame {
    if (frame.reacquired) this.reset();
    return {
      ...frame,
      image: frame.image.map((p, i) => {
        // A point the overlay cannot draw must not pull its next visible position.
        if (!usable(p) || (p.visibility ?? 1) < .3 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ||
            frame.suspect?.includes(i)) {
          this.filters[i * 2] = this.filters[i * 2 + 1] = undefined;
          return { ...p, visibility: 0 };
        }
        return { ...p, x: this.f(i * 2).filter(p.x, frame.t), y: this.f(i * 2 + 1).filter(p.y, frame.t) };
      }),
    };
  }

  reset(): void {
    this.filters.length = 0;
  }
}

