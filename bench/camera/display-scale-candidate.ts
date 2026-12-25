// OFFLINE CANDIDATE, NOT USED BY THE APP. Drawing-only display smoother whose motion thresholds are expressed in the
// person's own body scale instead of raw normalised image units.
//
// The shipped DisplaySmoother (lib/motion-experimental/src/filters.ts) uses fixed thresholds (stationary band 0.007,
// follow speed 0.045/s, beta 12) on x (width units) and y (height units) separately. Consequences:
//  - a person far from the camera (small torso) moves few image units, so real movement stays in the "stationary"
//    band longer (more lag); a person close up has larger landmark noise, so noise leaves the band (more jitter);
//  - in a landscape frame one x unit spans `aspect` times more pixels than one y unit, so the same body movement is
//    treated differently along the two axes.
// This candidate multiplies displacements and speeds by k = T0 / torso (and by the aspect ratio for x) before they set
// the cutoff, so behaviour is the same at any distance and along both axes. Positions themselves are filtered exactly
// as before (no extrapolation, no gap fill); hidden, suspect or off-picture points reset their filters as before.
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { DISPLAY_SMOOTHING } from "../../lib/motion-experimental/src/filters.ts";

/** Reference torso length (shoulder midpoint to hip midpoint, image-height units) at which k = 1 on the y axis. */
export const REFERENCE_TORSO = Number(process.env.KX_T0 ?? 0.25);
// Variant A: K_MAX 2.5 (a far subject is smoothed less than now). Variant B: KX_KMAX=1 (never less than now).
const K_MIN = 0.4, K_MAX = Number(process.env.KX_KMAX ?? 2.5), SCALE_EMA = 0.1;

class DrawEuro {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;
  filter(x: number, tMs: number, k: number): number {
    if (!Number.isFinite(x)) return x;
    if (this.xPrev === null) { this.xPrev = x; this.tPrev = tMs; return x; }
    const dt = Math.max((tMs - this.tPrev) / 1000, 1e-3);
    const dx = (x - this.xPrev) / dt;
    const aD = alpha(1, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const speed = Math.abs(dxHat) * k;
    const motion = Math.min(1, Math.max(0, (Math.abs(x - this.xPrev) * k - .007) / .02));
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

/** Torso length in image-height units from usable shoulders and hips (visibility >= 0.5), or null. */
export function torsoLength(f: PoseFrame): number | null {
  const idx = [11, 12, 23, 24], q = idx.map((i) => f.image[i]);
  if (q.some((p, k) => !usable(p) || (p.visibility ?? 1) < 0.5 || f.suspect?.includes(idx[k]!))) return null;
  const [ls, rs, lh, rh] = q as Point3[];
  const ax = f.aspect || 1;
  const v = Math.hypot(((ls.x + rs.x) / 2 - (lh.x + rh.x) / 2) * ax, (ls.y + rs.y) / 2 - (lh.y + rh.y) / 2);
  return v > 0.02 ? v : null;
}

export class DisplaySmoother {
  private filters: (DrawEuro | undefined)[] = [];
  private torso: number | null = null;
  /** Last scale factors used, for reporting. */
  kx = 1; ky = 1;

  private f(key: number): DrawEuro {
    let v = this.filters[key];
    if (!v) { v = new DrawEuro(); this.filters[key] = v; }
    return v;
  }

  apply(frame: PoseFrame): PoseFrame {
    if (frame.reacquired) this.reset();
    const t = torsoLength(frame);
    if (t !== null) this.torso = this.torso === null ? t : this.torso + SCALE_EMA * (t - this.torso);
    const clamp = (v: number) => Math.min(K_MAX, Math.max(K_MIN, v));
    // Until a torso has been seen, behave exactly like the shipped smoother (k = 1 on both axes).
    this.ky = this.torso === null ? 1 : clamp(REFERENCE_TORSO / this.torso);
    this.kx = this.torso === null ? 1 : clamp((frame.aspect || 1) * REFERENCE_TORSO / this.torso);
    return {
      ...frame,
      image: frame.image.map((p, i) => {
        if (!usable(p) || (p.visibility ?? 1) < .3 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 || frame.suspect?.includes(i)) {
          this.filters[i * 2] = this.filters[i * 2 + 1] = undefined;
          return { ...p, visibility: 0 };
        }
        return { ...p, x: this.f(i * 2).filter(p.x, frame.t, this.kx), y: this.f(i * 2 + 1).filter(p.y, frame.t, this.ky) };
      }),
    };
  }

  reset(): void { this.filters.length = 0; this.torso = null; }
}
