import type { PoseFrame } from "@kynex/motion";

type Anchor = { x: number; y: number; scale: number; aspect: number; t: number };
const TORSO = [[11,23],[12,24]] as const;
const MAX_GAP_MS = 1000;

/**
 * With continuity selection, how long after the last accepted frame a lock may still be resumed while another person is
 * in view (e.g. after someone walked past in front of the patient). Longer gaps need the patient alone again.
 */
export const MULTI_RECOVERY_MS = 2000;
/** Separation, in torso lengths of the larger body, below which two candidates overlap (one may occlude the other). */
export const OVERLAP = 0.6;
/** A runner-up whose continuity score is within this of the best makes the choice ambiguous: the frame is withheld. */
export const AMBIGUITY_MARGIN = 0.35;

export interface SubjectOptions {
  /**
   * What to do when the model reports more than one person while a subject is already locked:
   * - "withhold" (default, the behaviour before this option): withhold the frame.
   * - "continuity" (camera switch continuitySelection): keep the candidate that is spatially continuous with the locked
   *   subject, if exactly one is and it is clearly closer than any other and not overlapping another person;
   *   otherwise withhold. Never used to acquire a subject: locking still needs exactly one person.
   */
  multiple?: "withhold" | "continuity";
}

/** Spatial continuity only, not identity recognition: it does not recognise who anyone is.
 * It never chooses among people at acquisition. Missing/ambiguous frames are withheld; a similar-looking person who
 * takes the patient's exact place (same position and size) can still evade this guard. */
export class SubjectContinuity {
  private anchor: Anchor | null = null;
  private recovery = 0;
  private interrupted = false;
  private readonly multiple: "withhold" | "continuity";
  /** Diagnostics: why the last multi-person frame was decided as it was. */
  lastDecision: "single" | "kept-continuous" | "ambiguous" | "overlap" | "none-continuous" | "acquire-multiple" | null = null;

  constructor(opts: SubjectOptions = {}) {
    this.multiple = opts.multiple ?? "withhold";
  }

  /** Continuity of a candidate with the anchor: null when outside the gate, else a score (lower = more continuous). */
  private continuity(prev: Anchor, next: Anchor): number | null {
    if (next.t <= prev.t || Math.abs(next.aspect - prev.aspect) > .01) return null;
    const ratio = next.scale / prev.scale;
    const displacement = Math.hypot(next.x-prev.x,next.y-prev.y) / Math.max(prev.scale,next.scale);
    // Allow normal torso movement and foreshortening; never expand the spatial gate after loss.
    if (ratio < .45 || ratio > 2.2 || displacement > .95) return null;
    return displacement + Math.abs(Math.log(ratio));
  }

  private pick(frames: readonly PoseFrame[]): PoseFrame | null {
    const prev = this.anchor;
    if (!prev) { this.lastDecision = "acquire-multiple"; return null; }
    const described = frames.map((f) => ({ f, a: this.describe(f) }));
    // A malformed candidate could be anyone, including an occluder: never decide around it.
    if (described.some((d) => !d.a)) { this.lastDecision = "ambiguous"; return null; }
    const scored = described.map((d) => ({ ...d, s: this.continuity(prev, d.a!) })).sort((x, y) => (x.s ?? Infinity) - (y.s ?? Infinity));
    const best = scored[0]!, second = scored[1]!;
    if (best.s === null) { this.lastDecision = "none-continuous"; return null; }
    if (second.s !== null && second.s - best.s < AMBIGUITY_MARGIN) { this.lastDecision = "ambiguous"; return null; }
    for (const o of scored.slice(1)) {
      const sep = Math.hypot(o.a!.x - best.a!.x, o.a!.y - best.a!.y) / Math.max(o.a!.scale, best.a!.scale);
      if (sep < OVERLAP) { this.lastDecision = "overlap"; return null; }
    }
    this.lastDecision = "kept-continuous";
    return best.f;
  }

  select(frames: readonly PoseFrame[]): PoseFrame | null {
    let frame: PoseFrame;
    if (frames.length === 1) { frame = frames[0]!; this.lastDecision = "single"; }
    else if (frames.length > 1 && this.multiple === "continuity" && this.canPickAmongMany(frames[0]!.t)) {
      const chosen = this.pick(frames);
      if (!chosen) return this.reject();
      frame = chosen;
    } else return this.reject();
    const next = this.describe(frame);
    if (!next) return this.reject();
    const prev = this.anchor;
    if (!prev) { this.anchor = next; return frame; }
    if (this.continuity(prev, next) === null) return this.reject();
    if (next.t-prev.t >= MAX_GAP_MS) this.interrupted = true;
    if (this.interrupted) {
      // Require three successive accepted observations before resuming measurement.
      this.recovery++;
      this.anchor = next;
      if (this.recovery < 3) return null;
      this.interrupted = false;
      this.recovery = 0;
    } else this.anchor = next;
    return frame;
  }

  /**
   * Multi-person frames may be decided only while the lock is fresh: not interrupted, or interrupted (e.g. by an overlap)
   * for less than MULTI_RECOVERY_MS since the last accepted frame. Resuming still takes three consecutive accepted frames,
   * each continuous with the last accepted position and clearly closer to it than anyone else.
   */
  private canPickAmongMany(t: number): boolean {
    if (!this.anchor) return true; // pick() refuses acquisition itself
    return !this.interrupted || (Number.isFinite(t) && t - this.anchor.t < MULTI_RECOVERY_MS);
  }

  private reject(): null {
    this.interrupted = this.anchor !== null;
    this.recovery = 0;
    return null;
  }

  private describe(f: PoseFrame): Anchor | null {
    if (!Number.isFinite(f.t) || !Number.isFinite(f.aspect) || f.aspect <= 0 ||
        f.image.length !== 33 || f.world.length !== 33) return null;
    // Nonfinite geometry must not enter smoothing, metric or drawing state.
    if (![...f.image,...f.world].every(p => p && Number.isFinite(p.x) &&
        Number.isFinite(p.y) && Number.isFinite(p.z))) return null;
    const visible = (i: number) => {
      const p = f.image[i] as (typeof f.image[number] & { presence?: number }) | undefined;
      return p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 &&
        Number.isFinite(p.visibility ?? 1) && (p.visibility ?? 1) >= .2 &&
        Number.isFinite(p.presence ?? 1) && (p.presence ?? 1) >= .5 ? p : null;
    };
    const pairs = TORSO.flatMap(([s,h]) => {
      const shoulder = visible(s), hip = visible(h);
      return shoulder && hip ? [{ sx:shoulder.x*f.aspect, sy:shoulder.y,
        hx:hip.x*f.aspect, hy:hip.y }] : [];
    });
    // A side-on exercise may expose only one shoulder/hip pair.
    if (!pairs.length) return null;
    const mean = (key: "sx"|"sy"|"hx"|"hy") => pairs.reduce((n,p)=>n+p[key],0)/pairs.length;
    const sx=mean("sx"), sy=mean("sy"), hx=mean("hx"), hy=mean("hy");
    const scale=Math.hypot(sx-hx,sy-hy);
    if (!Number.isFinite(scale) || scale < .025) return null;
    return {x:(sx+hx)/2,y:(sy+hy)/2,scale,aspect:f.aspect,t:f.t};
  }
}
