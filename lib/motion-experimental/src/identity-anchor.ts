/**
 * Sprint 2, Days 2-3, candidate A, attempt 1 (30 Dec 2026): start-zone identity anchor. NO extra model, nothing stored
 * after the session, no face or appearance data. OFF unless a test switch turns it on; never on for regular patients.
 *
 * Idea (bench/sprint-2/anchor-study.ts): a patient doing an exercise stays near where they started, while a person
 * the camera wrongly follows (walking past, overlapping) drifts away from that spot. The patient's start position is
 * the median torso centre of the first second of measured frames after each (re)start. When the measured torso centre
 * moves further from it than the exercise allows (in torso lengths), measuring is suspended: frames are held (never
 * measured) and flagged as identity doubt, so the whole-rep check voids any rep in progress. Measuring resumes after
 * the torso has been back within RESUME_RATIO of the limit for RESUME_MS.
 *
 * Limits, frozen before scoring: 1.1 x the largest start distance seen per exercise on the development clips
 * (held-out clips excluded), at least MIN_LIMIT; exercises without development data use DEFAULT_LIMIT
 * (1.1 x the largest value over all exercises).
 */
import type { PoseFrame } from "./types.ts";

export const ANCHOR_WARM_MS = 1000;
export const ANCHOR_GAP_RESET_MS = 500;
export const RESUME_RATIO = 0.6;
export const RESUME_MS = 1000;
export const MIN_LIMIT = 0.75;
export const DEFAULT_LIMIT = 2.25;
/** Development-clip maxima (bench/sprint-2/anchor-study.ts, 30 Dec 2026) x 1.1, floor MIN_LIMIT. */
const DEV_MAX: Record<string, number> = {
  "calf-raise": 1.77, "elbow-flexion": 0.5, "forward-lunge": 2.03, "glute-bridge": 1.9, "neck-rotation": 0.4,
  "neck-side-bend": 0.07, "shoulder-abduction": 1.17, "shoulder-flexion": 1.4, squat: 1.51,
};
/**
 * Attempt 2 (frozen 30 Dec 2026, bench/sprint-2/IDENTITY-ATTEMPTS.md): sideways distance only. Development-clip maxima
 * of |x - start x| / start torso length, x 1.1, floor MIN_LIMIT; exercises without data DEFAULT_LIMIT_SIDEWAYS.
 */
export const DEFAULT_LIMIT_SIDEWAYS = 2.0;
const DEV_MAX_SIDEWAYS: Record<string, number> = {
  "calf-raise": 1.21, "elbow-flexion": 0.13, "forward-lunge": 1.81, "glute-bridge": 1.62, "neck-rotation": 0.39,
  "neck-side-bend": 0.02, "shoulder-abduction": 0.27, "shoulder-flexion": 0.53, squat: 0.64,
};
export type AnchorAxis = "full" | "sideways";
export function anchorLimit(exerciseId: string, axis: AnchorAxis = "full"): number {
  const m = (axis === "sideways" ? DEV_MAX_SIDEWAYS : DEV_MAX)[exerciseId];
  return m === undefined ? (axis === "sideways" ? DEFAULT_LIMIT_SIDEWAYS : DEFAULT_LIMIT) : Math.max(MIN_LIMIT, Math.round(m * 1.1 * 100) / 100);
}

function centre(f: PoseFrame): { x: number; y: number; len: number } {
  const i = f.image, a = f.aspect ?? 1;
  const sx = ((i[11]!.x + i[12]!.x) / 2) * a, sy = (i[11]!.y + i[12]!.y) / 2, hx = ((i[23]!.x + i[24]!.x) / 2) * a, hy = (i[23]!.y + i[24]!.y) / 2;
  return { x: (sx + hx) / 2, y: (sy + hy) / 2, len: Math.hypot(sx - hx, sy - hy) };
}
const median = (xs: number[]) => { const s = [...xs].sort((p, q) => p - q); return s[s.length >> 1]!; };

export interface AnchorDecision { hold: boolean; doubt: boolean; distance: number | null }

export class IdentityAnchor {
  readonly limit: number;
  private start: { x: number; y: number; len: number } | null = null;
  private warm: { t: number; x: number; y: number; len: number }[] = [];
  private lastT = -Infinity;
  private suspended = false;
  private backSince: number | null = null;
  readonly stats = { suspensions: 0, heldFrames: 0 };

  readonly axis: AnchorAxis;
  constructor(exerciseId: string, opts: { limit?: number; axis?: AnchorAxis } = {}) { this.axis = opts.axis ?? "full"; this.limit = opts.limit ?? anchorLimit(exerciseId, this.axis); }

  get isSuspended(): boolean { return this.suspended; }

  /** Call for every frame the identity guard accepted, in time order. A frame with hold = true must not be measured. */
  update(f: PoseFrame): AnchorDecision {
    if (f.t - this.lastT > ANCHOR_GAP_RESET_MS && !this.suspended) { this.start = null; this.warm = []; }
    this.lastT = f.t;
    const c = centre(f);
    if (!this.start) {
      this.warm.push({ t: f.t, ...c });
      if (f.t - this.warm[0]!.t >= ANCHOR_WARM_MS) this.start = { x: median(this.warm.map((w) => w.x)), y: median(this.warm.map((w) => w.y)), len: median(this.warm.map((w) => w.len)) };
      return { hold: false, doubt: false, distance: null };
    }
    const d = (this.axis === "sideways" ? Math.abs(c.x - this.start.x) : Math.hypot(c.x - this.start.x, c.y - this.start.y)) / (this.start.len || 1e-6);
    if (!this.suspended && d > this.limit) { this.suspended = true; this.backSince = null; this.stats.suspensions++; }
    if (this.suspended) {
      if (d <= this.limit * RESUME_RATIO) { this.backSince ??= f.t; if (f.t - this.backSince >= RESUME_MS) this.suspended = false; }
      else this.backSince = null;
    }
    if (this.suspended) { this.stats.heldFrames++; return { hold: true, doubt: true, distance: d }; }
    return { hold: false, doubt: false, distance: d };
  }
}
