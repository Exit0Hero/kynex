/**
 * Phase 7 (P7.3): device performance tiers for the Movement Lab. A tier changes only HOW OFTEN regional models run and
 * how much is drawn; it never switches the pose model (that would change measurement definitions inside a session).
 * ADAPTIVE decides from measured runtime numbers (sustained fps, primary inference p95, long-task share, memory
 * pressure), with hysteresis, and every change is logged by the caller.
 */
export type Tier = "low" | "standard" | "high" | "adaptive";
export type FixedTier = Exclude<Tier, "adaptive">;
export interface TierConfig {
  /** Multiplies the regional models' minimum dispatch interval. */
  regionalScale: number;
  draw3d: boolean;
  /** Draw derived points on the video (estimated stay opt-in in every tier). */
  derivedOverlay: boolean;
  /** Panel refresh rate (Hz). */
  panelHz: number;
  /** MoveNet verification recommended on this tier (the toggle stays the tester's; never switched silently). */
  verificationRecommended: boolean;
  label: string;
}
export const TIER_CONFIG: Record<FixedTier, TierConfig> = {
  low: { regionalScale: 2, draw3d: false, derivedOverlay: false, panelHz: 2, verificationRecommended: false, label: "Low: half-rate regional models, no 3D drawing, minimal overlay" },
  standard: { regionalScale: 1, draw3d: true, derivedOverlay: true, panelHz: 5, verificationRecommended: true, label: "Standard" },
  high: { regionalScale: 0.75, draw3d: true, derivedOverlay: true, panelHz: 5, verificationRecommended: true, label: "High: regional models more often" },
};
export interface RuntimeSample { fps: number; inferP95Ms: number; longTaskShare: number; heapUsedRatio: number | null }

/**
 * Adaptive tier with hysteresis: LOW when the device clearly struggles (fps < 12, inference p95 > 120 ms, main thread
 * blocked > 70% of the time, or heap > 85% of its limit); HIGH when it has clear headroom (fps >= 24, p95 < 45 ms,
 * long tasks < 30%); STANDARD otherwise. A change needs two consecutive evaluations agreeing.
 */
export class AdaptiveTier {
  current: FixedTier = "standard";
  private pending: FixedTier | null = null;
  propose(s: RuntimeSample): FixedTier {
    const struggling = s.fps < 12 || s.inferP95Ms > 120 || s.longTaskShare > 0.7 || (s.heapUsedRatio !== null && s.heapUsedRatio > 0.85);
    const headroom = s.fps >= 24 && s.inferP95Ms < 45 && s.longTaskShare < 0.3 && (s.heapUsedRatio === null || s.heapUsedRatio < 0.6);
    return struggling ? "low" : headroom ? "high" : "standard";
  }
  /** Returns the new tier when it changes, else null. */
  update(s: RuntimeSample): FixedTier | null {
    const p = this.propose(s);
    if (p === this.current) { this.pending = null; return null; }
    if (this.pending === p) { this.current = p; this.pending = null; return p; }
    this.pending = p;
    return null;
  }
}
