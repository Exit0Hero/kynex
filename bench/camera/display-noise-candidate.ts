// OFFLINE CANDIDATE, NOT USED BY THE APP (attempt 2 of 2 on display smoothing, 22 Dec 2026).
// Drawing-only smoother identical to the shipped DisplaySmoother (lib/motion-experimental/src/filters.ts) except for
// one thing: the stationary band. The shipped filter treats any step larger than 0.007 (normalised units) as real
// movement and opens its cutoff; a joint whose landmark noise exceeds that (wrists, ankles, poorly lit limbs) passes
// its noise straight through. Here each filter (one joint, one axis) estimates its own noise online from the raw
// input's second difference, and the band starts at max(0.007, K * noise). A clean joint keeps the shipped behaviour
// exactly; there is no prediction, extrapolation or gap fill, and hidden/suspect points reset as before.
//
// Noise estimate: for white noise of std s, x_t - 2x_{t-1} + x_{t-2} has std sqrt(6) s and mean absolute value
// sqrt(6) s sqrt(2/pi). An exponential mean of |second difference|, with each sample clipped to 3x the current
// estimate so that real accelerations do not inflate it, gives s. K = 2.5, frozen before any evaluation.
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { DISPLAY_SMOOTHING } from "../../lib/motion-experimental/src/filters.ts";

export const NOISE_K = Number(process.env.KX_NOISE_K ?? 2.5);
const NOISE_EMA = 0.05, NOISE_TO_STD = 1 / (Math.sqrt(6) * Math.sqrt(2 / Math.PI)), WARMUP = 10;

class NoiseEuro {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;
  private r1: number | null = null; private r2: number | null = null; // last two raw inputs
  private noise = 0; private n = 0;
  /** Current noise std estimate (normalised units). */
  get sigma(): number { return this.n >= WARMUP ? this.noise * NOISE_TO_STD : 0; }
  filter(x: number, tMs: number): number {
    if (!Number.isFinite(x)) return x;
    if (this.r1 !== null && this.r2 !== null) {
      const d2 = Math.abs(x - 2 * this.r1 + this.r2);
      const sample = this.n >= WARMUP ? Math.min(d2, 3 * this.noise) : d2;
      this.noise = this.n === 0 ? sample : this.noise + (this.n < WARMUP ? 1 / (this.n + 1) : NOISE_EMA) * (sample - this.noise);
      this.n++;
    }
    this.r2 = this.r1; this.r1 = x;
    if (this.xPrev === null) { this.xPrev = x; this.tPrev = tMs; return x; }
    const dt = Math.max((tMs - this.tPrev) / 1000, 1e-3);
    const dx = (x - this.xPrev) / dt;
    const aD = alpha(1, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const speed = Math.abs(dxHat);
    const band = Math.max(.007, NOISE_K * this.sigma);
    const motion = Math.min(1, Math.max(0, (Math.abs(x - this.xPrev) - band) / .02));
    const follow = dx * this.dxPrev > 0 ? Math.min(18, 100 * Math.max(0, speed - .045)) : 0;
    const cutoff = DISPLAY_SMOOTHING.minCutoff + DISPLAY_SMOOTHING.beta * speed + follow + 32 * motion * motion * (3 - 2 * motion);
    const a = alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat; this.dxPrev = dxHat; this.tPrev = tMs;
    return xHat;
  }
}
function alpha(cutoff: number, dt: number): number { return 1 / (1 + 1 / (2 * Math.PI * cutoff) / dt); }

function usable(p: Point3 | undefined): p is Point3 {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) &&
    Number.isFinite(p.visibility ?? 1) && (p.visibility ?? 1) >= 0.2 &&
    Number.isFinite(p.presence ?? 1) && (p.presence ?? 1) >= 0.5;
}

export class DisplaySmoother {
  private filters: (NoiseEuro | undefined)[] = [];
  /** Share of filter updates in which the noise band exceeded the shipped 0.007 (for reporting). */
  widened = 0; updates = 0;
  private f(key: number): NoiseEuro {
    let v = this.filters[key];
    if (!v) { v = new NoiseEuro(); this.filters[key] = v; }
    return v;
  }
  apply(frame: PoseFrame): PoseFrame {
    if (frame.reacquired) this.reset();
    return {
      ...frame,
      image: frame.image.map((p, i) => {
        if (!usable(p) || (p.visibility ?? 1) < .3 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 || frame.suspect?.includes(i)) {
          this.filters[i * 2] = this.filters[i * 2 + 1] = undefined;
          return { ...p, visibility: 0 };
        }
        const fx = this.f(i * 2), fy = this.f(i * 2 + 1);
        const out = { ...p, x: fx.filter(p.x, frame.t), y: fy.filter(p.y, frame.t) };
        this.updates += 2; this.widened += (NOISE_K * fx.sigma > .007 ? 1 : 0) + (NOISE_K * fy.sigma > .007 ? 1 : 0);
        return out;
      }),
    };
  }
  reset(): void { this.filters.length = 0; }
}
