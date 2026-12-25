/**
 * Scene sentinel (24 Dec 2026, docs/camera-evidence/2026-12-24_scene-sentinel-criteria.md): decides whether the rest of
 * the picture is still enough to look for one person only. It compares a small greyscale copy of each frame with the
 * previous one outside the patient's region. Any movement there (someone entering, a reflection moving, a TV, camera
 * shake, a light change) asks for full two-person inference. No model, no landmark is inferred; research switch only.
 */
export const SENTINEL_W = 72, SENTINEL_H = 64;
export const SENTINEL_STEP = 14;
export const SENTINEL_SHARE = 0.004;
export const SENTINEL_MARGIN = 0.25;
export const SENTINEL_QUIET_MS = 2000;
export const SENTINEL_BACKSTOP_MS = 3000;
/** Attempt 2 (25 Dec 2026): the patient's region is the union of their boxes over this many frames (1 s at 15 fps). */
export const SENTINEL_HISTORY = 15;
/** Attempt 2: a share above this on a single frame counts at once; smaller changes need two consecutive frames. */
export const SENTINEL_SUDDEN = 0.05;

/** Normalised [x0, y0, x1, y1] of the patient's body box in the frame. */
export type Region = readonly [number, number, number, number];

export interface SentinelReading { share: number; moving: boolean }

/** Pixel comparison only: `moving` when more than SENTINEL_SHARE of the pixels outside the expanded region changed by more than SENTINEL_STEP. */
export class SceneSentinel {
  private prev: Uint8Array | null = null;
  private regions: Region[] = [];
  private over = false;
  readonly w: number;
  readonly h: number;
  constructor(w = SENTINEL_W, h = SENTINEL_H) { this.w = w; this.h = h; }
  reset(): void { this.prev = null; this.regions = []; this.over = false; }
  update(luma: Uint8Array, region: Region | null): SentinelReading {
    if (luma.length !== this.w * this.h) throw new Error("sentinel frame size");
    const prev = this.prev;
    this.prev = luma.slice();
    if (region) { this.regions.push(region); if (this.regions.length > SENTINEL_HISTORY) this.regions.shift(); } else this.regions = [];
    if (!prev) return { share: 1, moving: true };
    if (region) region = this.regions.reduce((u, r) => [Math.min(u[0], r[0]), Math.min(u[1], r[1]), Math.max(u[2], r[2]), Math.max(u[3], r[3])] as const, region);
    let x0 = -1, y0 = -1, x1 = -1, y1 = -1;
    if (region) {
      const mw = (region[2] - region[0]) * SENTINEL_MARGIN, mh = (region[3] - region[1]) * SENTINEL_MARGIN;
      x0 = Math.floor((region[0] - mw) * this.w); x1 = Math.ceil((region[2] + mw) * this.w);
      y0 = Math.floor((region[1] - mh) * this.h); y1 = Math.ceil((region[3] + mh) * this.h);
    }
    let outside = 0, changed = 0;
    for (let y = 0; y < this.h; y++) {
      const inRows = y >= y0 && y < y1;
      for (let x = 0; x < this.w; x++) {
        if (inRows && x >= x0 && x < x1) continue;
        outside++;
        const i = y * this.w + x;
        if (Math.abs(luma[i]! - prev[i]!) > SENTINEL_STEP) changed++;
      }
    }
    // The patient fills almost the whole picture: too little outside to judge, so never claim stillness.
    if (outside < 0.1 * this.w * this.h) return { share: 1, moving: true };
    const share = changed / outside;
    const over = share > SENTINEL_SHARE, moving = share > SENTINEL_SUDDEN || (over && this.over);
    this.over = over;
    return { share, moving };
  }
}

/** Mode decision for one frame (pure): one-person only when established, without doubt, quiet long enough and within the backstop. */
export class SentinelSchedule {
  private quietSince: number | null = null;
  private lastTwo = -Infinity;
  /** `established`: the guard holds the patient with no doubt (and two-person mode has confirmed one candidate). */
  decide(t: number, reading: SentinelReading, established: boolean): "one" | "two" {
    if (!established || reading.moving) this.quietSince = null;
    else this.quietSince ??= t;
    const one = this.quietSince !== null && t - this.quietSince >= SENTINEL_QUIET_MS && t - this.lastTwo < SENTINEL_BACKSTOP_MS;
    if (!one) this.lastTwo = t;
    return one ? "one" : "two";
  }
  /** Two-person mode saw more than one candidate: start the quiet period again. */
  doubt(): void { this.quietSince = null; }
}

/** Box of a pose's visible points (visibility > 0.3), normalised; null if too few points. */
export function poseRegion(points: readonly ({ x: number; y: number; visibility?: number } | undefined)[]): Region | null {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0, n = 0;
  for (const p of points) {
    if (!p || (p.visibility ?? 1) <= 0.3 || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); n++;
  }
  return n >= 6 && x1 > x0 && y1 > y0 ? [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)] : null;
}
