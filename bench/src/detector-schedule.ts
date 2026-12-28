// Bench-only detector scheduler (29 Dec 2026, bench/results/2026-12-28-detector-hold/CRITERIA-schedule.md).
// Decides on which frames the person detector runs: periodic ("P<n>") optionally plus triggers ("+T"), or "every".
// Usage per frame k: const run = s.decide(k, accepted, { reacquired, holding }); if run, the frame's boxes are delivered
// to the hold at frame k + delay, as with every-frame detection.
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

export const SCHEDULE_TORSO_MOVE = 0.06;
export const SCHEDULE_TORSO_SCALE = 0.15;

function torso(f: PoseFrame): { x: number; y: number; h: number } | null {
  const i = f.image;
  const p = [i[11], i[12], i[23], i[24]];
  if (p.some((q) => !q)) return null;
  const x = (p[0]!.x + p[1]!.x + p[2]!.x + p[3]!.x) / 4, y = (p[0]!.y + p[1]!.y + p[2]!.y + p[3]!.y) / 4;
  const h = Math.abs((p[2]!.y + p[3]!.y) / 2 - (p[0]!.y + p[1]!.y) / 2);
  return { x, y, h };
}

export class DetectorSchedule {
  readonly every: number;
  readonly triggers: boolean;
  private last = -Infinity;
  private prev: { x: number; y: number; h: number } | null = null;
  private hadNone = false;
  readonly stats = { frames: 0, runs: 0, triggered: { loss: 0, reacquired: 0, jump: 0, holding: 0 } };

  constructor(spec: string) {
    if (spec === "every") { this.every = 1; this.triggers = false; return; }
    const m = spec.match(/^P(\d+)(\+T)?$/);
    if (!m) throw new Error(`bad schedule ${spec} (every | P<n> | P<n>+T)`);
    this.every = Number(m[1]);
    this.triggers = !!m[2];
  }

  decide(k: number, accepted: PoseFrame | null, ctx: { reacquired: boolean; holding: boolean }): boolean {
    this.stats.frames++;
    let why: keyof DetectorSchedule["stats"]["triggered"] | null = null;
    const tc = accepted ? torso(accepted) : null;
    if (this.triggers) {
      if (ctx.holding) why = "holding";
      else if (ctx.reacquired) why = "reacquired";
      else if (accepted && this.hadNone) why = "loss";
      else if (tc && this.prev && (Math.hypot(tc.x - this.prev.x, tc.y - this.prev.y) > SCHEDULE_TORSO_MOVE || (this.prev.h > 0 && Math.abs(tc.h - this.prev.h) / this.prev.h > SCHEDULE_TORSO_SCALE))) why = "jump";
    }
    if (accepted) { this.hadNone = false; this.prev = tc; } else { this.hadNone = true; }
    const periodic = k - this.last >= this.every;
    const run = periodic || why !== null;
    if (run) { this.last = k; this.stats.runs++; if (!periodic && why) this.stats.triggered[why]++; }
    return run;
  }
}
