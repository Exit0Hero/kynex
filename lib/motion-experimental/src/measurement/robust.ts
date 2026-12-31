/**
 * Sprint 3C (docs/sprint-3c/ACCEPTANCE-CRITERIA.md): noise handling and person-specific stillness for movement episodes.
 * Off by default (TrackerOptions.robustEpisodes). The angle is the exercise's own metric; counting never reads any of this.
 *
 * Why (measured on development data): a still limb's false "movements" are one-frame jumps of a joint, smeared by the live
 * filter into 70-240 ms bumps; and an angle worked out from shaky points near straight always reads bent, so noise must be
 * removed from the joint positions before the angle is worked out, not after.
 * 1. A joint that jumps for one frame and comes straight back is left out of that frame.
 * 2. Each joint is averaged evenly over the frames around it (no lag, which a live display cannot have); joints not clearly
 *    seen are never used and a hidden joint stays hidden. The peak uses a curve fit, which does not flatten it.
 *    The start value comes from the joints averaged over the whole still second before the movement.
 * 3. A movement must stay above half its size for half the exercise's shortest movement time.
 * 4. The smallest movement reported comes from the person's own standing still, measured before the first movement.
 * Engineering rules, not clinical thresholds.
 */
import type { Point3, PoseFrame } from "../types.ts";
import { CLEARLY_SEEN, EpisodeFinder, type EpisodeOptions, type MeasureSample } from "./episodes.ts";

/** Half-width of the centred average used to find movements, ms: under half of the quickest real march (about 700 ms). */
export const SMOOTH_HALF_MS = 300;
/** Half-width of the curve fit (peak), ms. */
export const FIT_HALF_MS = 170;
/** A movement shorter than this above half its size cannot be measured at 15 frames per second (fewer than 5 frames). */
export const MIN_HALF_HEIGHT_MS = 300;
/** Frames kept for the resting position, ms. */
const HISTORY_MS = 1500;
const REACH_MS = Math.max(SMOOTH_HALF_MS, FIT_HALF_MS);
/** Out and straight back by this far in one frame (metres): faster than a limb can turn round, whatever the frame rate. */
export const JOINT_JUMP_M = 0.1;
/** Standing still needed before a personal limit is accepted, ms, and the largest swing that still counts as standing still. */
export const STILL_MS = 8000;
export const STILL_MAX_SWING = 12;
/** The personal limit is this many times the person's own spread (SD) while standing still. The spread is used rather than
 * the largest swing because one 8-second maximum is itself a matter of luck. */
export const STILL_SDS = 4;

const dist = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** True where a joint left its place for one frame and came straight back. */
export function jointJump(a: Point3, x: Point3, b: Point3): boolean {
  const d = Math.min(dist(x, a), dist(x, b));
  return d >= JOINT_JUMP_M && d >= 3 * dist(a, b);
}

/** Weights at u = 0 of a least-squares quadratic through samples at times u (all 1/n when there are too few). */
function quadWeights(us: readonly number[]): number[] {
  const n = us.length;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  for (const u of us) { s1 += u; s2 += u * u; s3 += u ** 3; s4 += u ** 4; }
  const c0 = s2 * s4 - s3 * s3, c1 = s2 * s3 - s1 * s4, c2 = s1 * s3 - s2 * s2;
  const det = n * c0 + s1 * c1 + s2 * c2;
  if (n < 4 || Math.abs(det) < 1e-6) return us.map(() => 1 / n);
  return us.map((u) => (c0 + c1 * u + c2 * u * u) / det);
}

/** Holds the last few frames and hands each one back, slightly later, with every joint steadied by its neighbours in time. */
export class JointSteadier<T> {
  private buf: { f: PoseFrame; tag: T; fresh: boolean }[] = [];
  private next = 0;
  private readonly out: (f: PoseFrame, average: PoseFrame, fit: PoseFrame, tag: T) => void;
  constructor(out: (f: PoseFrame, average: PoseFrame, fit: PoseFrame, tag: T) => void) { this.out = out; }

  /** `fresh`: nothing before this frame may be mixed with it (identity doubt or a re-acquired person). */
  push(f: PoseFrame, tag: T, fresh: boolean): void { this.buf.push({ f, tag, fresh }); this.drain(false); }
  flush(): void { this.drain(true); }

  private drain(all: boolean): void {
    const last = this.buf.at(-1);
    if (!last) return;
    while (this.next < this.buf.length && (all || last.f.t - this.buf[this.next]!.f.t > REACH_MS)) {
      this.emit(this.next++);
      while (this.next > 0 && this.buf.length > 1 && (this.buf[this.next]?.f.t ?? last.f.t) - this.buf[0]!.f.t > HISTORY_MS) { this.buf.shift(); this.next--; }
    }
  }

  /** The joints averaged over a stretch in which the person was still; null with fewer than 8 frames there. */
  still(from: number, to: number): PoseFrame | null {
    let a = this.buf.findIndex((x) => x.f.t >= from), b = a;
    if (a < 0) return null;
    for (let k = a; k < this.buf.length && this.buf[k]!.f.t <= to; k++) { if (k > a && this.buf[k]!.fresh) a = k; b = k; }
    const run = this.buf.slice(a, b + 1).map((x) => x.f.unsmoothed ?? x.f);
    if (run.length < 8) return null;
    const c = this.buf[b]!.f, o = { image: [] as Point3[], world: [] as Point3[] };
    for (let j = 0; j < c.world.length; j++) {
      const use = run.filter((p, k) => (p.image[j]?.visibility ?? 0) >= CLEARLY_SEEN && (p.world[j]?.visibility ?? 1) > 0 && !(k > 0 && k < run.length - 1 && jointJump(run[k - 1]!.world[j]!, p.world[j]!, run[k + 1]!.world[j]!)));
      for (const space of ["image", "world"] as const) {
        if (use.length < run.length / 2) { o[space].push({ ...run.at(-1)![space][j]!, visibility: 0 }); continue; }
        let x = 0, y = 0, z = 0;
        for (const p of use) { x += p[space][j]!.x; y += p[space][j]!.y; z += p[space][j]!.z; }
        o[space].push({ ...use.at(-1)![space][j]!, x: x / use.length, y: y / use.length, z: z / use.length });
      }
    }
    return { ...c, ...o };
  }

  private emit(i: number): void {
    const c = this.buf[i]!, t = c.f.t;
    let a = i, b = i;
    const joined = (k: number) => !this.buf[k]!.fresh && this.buf[k]!.f.t - this.buf[k - 1]!.f.t <= 300;
    while (a > 0 && joined(a) && t - this.buf[a - 1]!.f.t <= REACH_MS) a--;
    while (b < this.buf.length - 1 && joined(b + 1) && this.buf[b + 1]!.f.t - t <= REACH_MS) b++;
    const run = this.buf.slice(a, b + 1).map((x) => ({ t: x.f.t, p: x.f.unsmoothed ?? x.f }));
    const mid = i - a, base = run[mid]!.p;
    const avg = { image: [] as Point3[], world: [] as Point3[] }, fit = { image: [] as Point3[], world: [] as Point3[] };
    for (let j = 0; j < base.world.length; j++) {
      const seen = (k: number) => (run[k]!.p.image[j]?.visibility ?? 0) >= CLEARLY_SEEN && (run[k]!.p.world[j]?.visibility ?? 1) > 0;
      if (!seen(mid)) { for (const o of [avg, fit]) { o.image.push(base.image[j]!); o.world.push(base.world[j]!); } continue; }
      const use: number[] = [];
      for (let k = 0; k < run.length; k++) {
        if (!seen(k)) continue;
        if (k > 0 && k < run.length - 1 && jointJump(run[k - 1]!.p.world[j]!, run[k]!.p.world[j]!, run[k + 1]!.p.world[j]!)) continue;
        use.push(k);
      }
      if (!use.length) use.push(mid);
      const near = use.map((k) => Math.max(0, 1 - (Math.abs(run[k]!.t - t) / (SMOOTH_HALF_MS + 1)) ** 2));
      const total = near.reduce((x, y) => x + y, 0);
      const wa = total > 0 ? near.map((w) => w / total) : use.map(() => 1 / use.length);
      const close = use.map((k) => Math.abs(run[k]!.t - t) <= FIT_HALF_MS), cw = quadWeights(use.filter((_, n) => close[n]).map((k) => (run[k]!.t - t) / FIT_HALF_MS));
      let ci = 0;
      const wf = close.some(Boolean) ? close.map((c) => (c ? cw[ci++]! : 0)) : wa;
      for (const [w, o] of [[wa, avg], [wf, fit]] as const) for (const space of ["image", "world"] as const) {
        let x = 0, y = 0, z = 0;
        for (let n = 0; n < use.length; n++) { const q = run[use[n]!]!.p[space][j]!; x += w[n]! * q.x; y += w[n]! * q.y; z += w[n]! * q.z; }
        o[space].push({ ...base[space][j]!, x, y, z });
      }
    }
    this.out(c.f, { ...c.f, ...avg }, { ...c.f, ...fit }, c.tag);
  }
}

export interface Stillness { accepted: boolean; spread: number | null; limit: number | null }

/** Episode finder on steadied values, with the person's own standing-still limit. */
export class RobustEpisodeFinder extends EpisodeFinder {
  private still: { t: number; v: number }[] = [];
  private stillness: Stillness = { accepted: false, spread: null, limit: null };

  constructor(side: "left" | "right", o: EpisodeOptions) {
    super(side, { noiseFloorMin: 1, ...o, minHalfHeightMs: Math.max(MIN_HALF_HEIGHT_MS, o.minMs / 2) });
  }

  get standingStill(): Stillness { return { ...this.stillness }; }
  override get minReliable(): number { return Math.max(super.minReliable, this.stillness.limit ?? 0); }

  override push(s: MeasureSample): void {
    if (!this.stillness.accepted && s.v !== null && s.reason === null) this.learnStillness(s.t, s.v);
    super.push(s);
  }

  private learnStillness(t: number, v: number): void {
    if (this.still.length && t - this.still.at(-1)!.t > 300) this.still = [];
    this.still.push({ t, v });
    while (t - this.still[0]!.t > STILL_MS) this.still.shift();
    if (t - this.still[0]!.t < STILL_MS - 200) return;
    const xs = this.still.map((x) => x.v).sort((x, y) => x - y), mid = xs[xs.length >> 1]!;
    const swing = Math.max(xs.at(-1)! - mid, mid - xs[0]!);
    if (swing > STILL_MAX_SWING) return;
    const mean = xs.reduce((x, y) => x + y, 0) / xs.length, spread = Math.sqrt(xs.reduce((x, y) => x + (y - mean) ** 2, 0) / xs.length);
    this.stillness = { accepted: true, spread, limit: STILL_SDS * spread };
  }

  protected override extraExclusions(): string[] { return this.stillness.accepted ? [] : ["no standing-still step before the movement"]; }
}
