import type { PoseFrame } from "@kynex/motion";

type Anchor = { x: number; y: number; scale: number; aspect: number; t: number };
const TORSO = [[11,23],[12,24]] as const;
const MAX_GAP_MS = 1000;

/** Spatial continuity only, not identity recognition. Never choose among multiple people.
 * Missing/ambiguous frames are withheld; a similar-looking replacement can still evade this guard. */
export class SubjectContinuity {
  private anchor: Anchor | null = null;
  private recovery = 0;
  private interrupted = false;

  select(frames: readonly PoseFrame[]): PoseFrame | null {
    if (frames.length !== 1) return this.reject();
    const frame = frames[0]!;
    const next = this.describe(frame);
    if (!next) return this.reject();
    const prev = this.anchor;
    if (!prev) { this.anchor = next; return frame; }
    if (next.t <= prev.t || Math.abs(next.aspect - prev.aspect) > .01) return this.reject();
    const ratio = next.scale / prev.scale;
    const displacement = Math.hypot(next.x-prev.x,next.y-prev.y) / Math.max(prev.scale,next.scale);
    // Allow normal torso movement and foreshortening; never expand the spatial gate after loss.
    if (ratio < .45 || ratio > 2.2 || displacement > .95) return this.reject();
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
