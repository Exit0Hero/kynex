/**
 * EXPERIMENTAL (switch hybridDetector, off by default): NanoDet-Plus + MediaPipe Full hybrid, frozen design in
 * docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md.
 *
 * The separate person detector answers ONE question: is it safe to run the cheaper one-person model on this frame?
 * It never chooses, ranks or identifies a person. Size, nearness and box size are never used to pick the patient.
 * Identity stays with SubjectContinuity (two-person frames: select; one-person frames: selectPrimaryOnly).
 * Two-person every frame (today's camera) is the default and the fallback for any doubt.
 */
import type { PoseFrame } from "@kynex/motion";

/** One person box from the detector, picture-normalised [x1, y1, x2, y2, score]. */
export type PersonBox = readonly [number, number, number, number, number];
/** One detector result: `t` is the frame time of the picture it analysed (the same clock as PoseFrame.t). */
export interface DetectorResult { readonly t: number; readonly boxes: readonly PersonBox[] }

export const HY_MAX_AGE_MS = 400; // G2
export const HY_WINDOW_MS = 1000; // G3
export const HY_MIN_RESULTS = 2; // G3
export const HY_SCORE = 0.3; // G3: a faint second person still counts as doubt
export const HY_IOU = 0.4; // G4
export const HY_BACKSTOP_MS = 2000; // G5
export const HY_QUIET_MS = 1000; // G6
export const HY_DEAD_MS = 2000; // permanent fallback when the detector goes silent (counted from when it is ready)
export const HY_LOAD_MS = 20000; // permanent fallback when the detector is not ready this long after the first frame
export const HY_MATCH_MS = 150; // attempt 2: a box is compared with the accepted pose within 150 ms of its own frame
export const HY_HISTORY_MS = 2000; // attempt 2: accepted poses kept

export type HybridDecision = "one" | "two";

const iou = (a: readonly number[], b: readonly number[]): number => {
  const ix = Math.max(0, Math.min(a[2]!, b[2]!) - Math.max(a[0]!, b[0]!)), iy = Math.max(0, Math.min(a[3]!, b[3]!) - Math.max(a[1]!, b[1]!));
  const inter = ix * iy, u = (a[2]! - a[0]!) * (a[3]! - a[1]!) + (b[2]! - b[0]!) * (b[3]! - b[1]!) - inter;
  return u > 0 ? inter / u : 0;
};

/** The patient's picture box (points seen with visibility >= 0.5, 10 % margin) and torso centre, or null. */
export function patientRegion(f: PoseFrame | null): { box: [number, number, number, number]; torso: [number, number] } | null {
  if (!f || f.image.length < 25) return null;
  const seen = f.image.filter((p) => (p.visibility ?? 0) >= 0.5);
  if (seen.length < 6) return null;
  const xs = seen.map((p) => p.x), ys = seen.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const mx = (x1 - x0) * 0.1, my = (y1 - y0) * 0.1;
  x0 -= mx; x1 += mx; y0 -= my; y1 += my;
  const i = f.image;
  const torso: [number, number] = [(i[11]!.x + i[12]!.x + i[23]!.x + i[24]!.x) / 4, (i[11]!.y + i[12]!.y + i[23]!.y + i[24]!.y) / 4];
  return { box: [x0, y0, x1, y1], torso };
}

export class HybridGate {
  private results: DetectorResult[] = [];
  private started: number | null = null;
  /** 25 Dec 2026 fix (integration test): frame time when the detector became ready; silence counts from here. */
  private readyAt: number | null = null;
  private lastTwo = -Infinity;
  private lastDoubt = -Infinity;
  /** Attempt 2: the patient's accepted poses of the last 2 s (frame time, region). */
  private poses: { t: number; region: NonNullable<ReturnType<typeof patientRegion>> }[] = [];
  /** True once the detector failed or went silent: two-person every frame for the rest of the session. */
  fallen = false;
  fallenWhy: string | null = null;
  lastReason = "start";

  /** A detector result arrived (any order; older than the newest one kept is ignored). */
  detector(r: DetectorResult): void {
    if (this.fallen) return;
    const newest = this.results.at(-1);
    if (newest && r.t <= newest.t) return;
    this.results.push(r);
    while (this.results.length && this.results[0]!.t < r.t - HY_WINDOW_MS - HY_MAX_AGE_MS) this.results.shift();
  }

  /** The detector finished loading (pass the current frame time, or null to use the next frame's). */
  ready(t: number | null = null): void { if (this.readyAt === null) this.readyAt = t ?? -1; }

  /** The detector failed to load, crashed or timed out: existing architecture for the rest of the session. */
  fail(why: string): void { if (!this.fallen) { this.fallen = true; this.fallenWhy = why; this.results = []; } }

  /** The identity guard accepted this frame as the patient (either model). */
  accepted(f: PoseFrame): void {
    const region = patientRegion(f);
    if (!region) return;
    const newest = this.poses.at(-1);
    if (newest && f.t <= newest.t) return;
    this.poses.push({ t: f.t, region });
    while (this.poses.length && this.poses[0]!.t < f.t - HY_HISTORY_MS) this.poses.shift();
  }

  /** Attempt 2: the accepted pose nearest in time to frame time t, if within HY_MATCH_MS. */
  private poseAt(t: number) {
    let best: (typeof this.poses)[number] | null = null;
    for (const p of this.poses) if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    return best && Math.abs(best.t - t) <= HY_MATCH_MS ? best.region : null;
  }

  /** A two-person frame ran at time t (whatever the reason). */
  ranTwo(t: number): void { this.lastTwo = Math.max(this.lastTwo, t); }

  /** A one-person frame was refused by selectPrimaryOnly: doubt, so two-person and a new quiet time. */
  refused(t: number): void { this.lastDoubt = Math.max(this.lastDoubt, t); this.lastReason = "refused"; }

  decide(t: number, ctx: { needsVerification: boolean }): HybridDecision {
    if (this.started === null) this.started = t;
    const two = (why: string, doubt = true): HybridDecision => { this.lastReason = why; if (doubt) this.lastDoubt = t; return "two"; };
    if (this.fallen) return two(`fallen:${this.fallenWhy}`, false);
    const newest = this.results.at(-1);
    if (this.readyAt === null) {
      if (t - this.started > HY_LOAD_MS) { this.fail("load-timeout"); return two("fallen:load-timeout", false); }
      return two("loading", false);
    }
    if (this.readyAt < 0) this.readyAt = t;
    if ((newest ? t - newest.t : t - this.readyAt) > HY_DEAD_MS) { this.fail("silent"); return two("fallen:silent", false); }
    if (ctx.needsVerification) return two("guard"); // G1
    if (!newest || t - newest.t > HY_MAX_AGE_MS) return two("stale"); // G2
    const recent = this.results.filter((r) => r.t > t - HY_WINDOW_MS && r.t <= t);
    if (recent.length < HY_MIN_RESULTS) return two("few-results"); // G3
    for (const r of recent) {
      const region = this.poseAt(r.t); // attempt 2: like with like
      if (!region) return two("no-patient");
      const people = r.boxes.filter((b) => b[4] >= HY_SCORE);
      if (people.length === 0) return two("no-box");
      if (people.length > 1) return two("several"); // G3
      const b = people[0]!;
      const [tx, ty] = region.torso;
      if (tx < b[0] || tx > b[2] || ty < b[1] || ty > b[3] || iou(b, region.box) < HY_IOU) return two("not-patient"); // G4
    }
    if (t - this.lastTwo > HY_BACKSTOP_MS) return two("backstop", false); // G5
    if (t - this.lastDoubt < HY_QUIET_MS) { this.lastReason = "quiet"; return "two"; } // G6
    this.lastReason = "one";
    return "one";
  }
}
