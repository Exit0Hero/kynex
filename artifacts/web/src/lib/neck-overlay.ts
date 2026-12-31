import type { PoseFrame } from "@kynex/motion";
import { mobility } from "@kynex/motion-experimental";

interface P { x: number; y: number }
export interface NeckView {
  frame: PoseFrame;
  now: number;
  /** Picture point in square units (x times aspect) to canvas pixels, mirrored like the video. */
  at: (p: P) => P;
  /** One design pixel in canvas pixels. */
  u: number;
  width: number;
  height: number;
  live: mobility.MobilityLive;
  neck: mobility.MobilityMeasurer["neckFrame"];
}

const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const LINE_IN_MS = 650;
/** The lever is drawn to about the chin, so nothing covers the face. */
const REACH = 0.55;
const SPAN = 50;
const white = (a: number) => `rgb(255 255 255 / ${a})`;
const shade = (a: number) => `rgb(10 18 30 / ${a})`;
const R = Math.PI / 180;

/**
 * The neck drawing (owner's design, 31 Dec 2026), all in white. First two pointers settle on the shoulders while the
 * person's own shoulder line is learned; the line then closes between them and the neck moves as a lever on a fine
 * scale. Positions are eased for the eye only: every number comes from the measurement, never from this file.
 */
export class NeckOverlay {
  private pts: { left: P; right: P; head: P } | null = null;
  private last = 0;
  private setAt: number | null = null;
  private readonly calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  draw(ctx: CanvasRenderingContext2D, v: NeckView): void {
    const { frame: f, now, u, live, neck } = v;
    if (![11, 12].every((i) => (f.image[i]?.visibility ?? 0) >= 0.5)) return;
    const raw = mobility.neckLever(f, neck?.line);
    if (!raw) return;
    const gap = now - this.last;
    this.last = now;
    const ease = (from: P, to: P, ms: number): P => {
      const k = 1 - Math.exp(-gap / ms);
      return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    };
    const old = gap < 400 ? this.pts : null;
    this.pts = { left: old ? ease(old.left, raw.left, 160) : raw.left, right: old ? ease(old.right, raw.right, 160) : raw.right, head: old ? ease(old.head, raw.head, 50) : raw.head };
    const left = v.at(this.pts.left), right = v.at(this.pts.right);
    if (live.setup === "shoulders") {
      this.setAt = null;
      this.pointers(ctx, left, right, u, live.hold);
      return;
    }
    this.setAt ??= now;
    const t = this.calm ? 1 : Math.min(1, (now - this.setAt) / LINE_IN_MS);
    const grow = 1 - (1 - t) ** 3;
    const mid = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
    ctx.lineCap = "round";
    for (const p of [left, right]) {
      this.stroke(ctx, p, { x: p.x + (mid.x - p.x) * grow, y: p.y + (mid.y - p.y) * grow }, u, 3);
      if (t < 1) this.ring(ctx, p, (14 + 34 * grow) * u, white(0.6 * (1 - t)), 2 * u);
      this.dot(ctx, p, (13 - 6 * grow) * u, u);
    }
    // Shoulders moving along: two calm rings show where the movement is.
    if (live.shouldersMoving) {
      const k = this.calm ? 0.5 : (now % 900) / 900;
      for (const p of [left, right]) this.ring(ctx, p, (14 + 26 * k) * u, white(0.95 * (1 - k)), 4 * u);
    }
    if (t < 1) return;
    this.lever(ctx, v, mid);
  }

  private pointers(ctx: CanvasRenderingContext2D, left: P, right: P, u: number, hold: number) {
    ctx.lineCap = "round";
    ctx.setLineDash([1 * u, 9 * u]);
    ctx.lineWidth = 3 * u;
    ctx.strokeStyle = white(0.55);
    this.path(ctx, left, right);
    ctx.setLineDash([]);
    for (const p of [left, right]) {
      this.dot(ctx, p, 13 * u, u);
      this.ring(ctx, p, 23 * u, white(0.3), 3 * u);
      if (hold > 0) this.ring(ctx, p, 23 * u, "#fff", 3 * u, hold);
    }
  }

  private lever(ctx: CanvasRenderingContext2D, v: NeckView, mid: P) {
    const { u, neck, live } = v;
    const pts = this.pts!;
    const left = v.at(pts.left), right = v.at(pts.right), head = v.at(pts.head);
    // The same base of the neck as the measurement, on the eased line; the picture is mirrored, so left is on the left.
    const half = Math.hypot(left.x - right.x, left.y - right.y) / 2;
    const ax = { x: (left.x - right.x) / (2 * half), y: (left.y - right.y) / (2 * half) };
    const up = ax.x < 0 ? { x: -ax.y, y: ax.x } : { x: ax.y, y: -ax.x };
    const base = { x: mid.x + up.x * mobility.NECK_BASE * 2 * half, y: mid.y + up.y * mobility.NECK_BASE * 2 * half };
    const long = Math.hypot(head.x - base.x, head.y - base.y), r = long * REACH;
    const dir = (deg: number) => ({ x: ax.x * Math.sin(deg * R) + up.x * Math.cos(deg * R), y: ax.y * Math.sin(deg * R) + up.y * Math.cos(deg * R) });
    const from = (o: P, deg: number, len: number) => ({ x: o.x + dir(deg).x * len, y: o.y + dir(deg).y * len });
    const angleOf = (deg: number) => Math.atan2(dir(deg).y, dir(deg).x);
    const hx = head.x - base.x, hy = head.y - base.y;
    const now = Math.atan2(hx * ax.x + hy * ax.y, hx * up.x + hy * up.y) / R;
    const zero = neck?.upright ?? now;

    // Right angles, one to each shoulder.
    const s = 11 * u;
    ctx.lineWidth = 1.5 * u;
    ctx.strokeStyle = white(0.7);
    for (const k of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(mid.x + ax.x * s * k, mid.y + ax.y * s * k);
      ctx.lineTo(mid.x + ax.x * s * k + up.x * s, mid.y + ax.y * s * k + up.y * s);
      ctx.lineTo(mid.x + up.x * s, mid.y + up.y * s);
      ctx.stroke();
    }
    this.stroke(ctx, mid, base, u, 2);

    if (neck?.upright !== null && neck?.upright !== undefined) {
      const clockwise = ax.x > 0;
      const arc = (a: number, b: number, radius: number) => ctx.arc(base.x, base.y, radius, angleOf(a), angleOf(b), (b > a) !== clockwise);
      const moved = Math.max(-SPAN, Math.min(SPAN, now - zero));
      if (Math.abs(moved) > 1) {
        const g = ctx.createRadialGradient(base.x, base.y, 0, base.x, base.y, r);
        g.addColorStop(0, white(0.05));
        g.addColorStop(1, white(0.55));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        arc(zero, zero + moved, r);
        ctx.closePath();
        ctx.fill();
      }
      for (const [w, colour] of [[4, shade(0.18)], [1.5, white(0.6)]] as const) {
        ctx.lineWidth = w * u;
        ctx.strokeStyle = colour;
        ctx.beginPath();
        arc(zero - SPAN, zero + SPAN, r);
        ctx.stroke();
      }
      for (let d = -SPAN; d <= SPAN; d += 10) {
        ctx.lineWidth = 1.5 * u;
        ctx.strokeStyle = white(d === 0 ? 0.95 : 0.6);
        this.path(ctx, from(base, zero + d, r), from(base, zero + d, r + (d === 0 ? 11 : 6) * u));
      }
      // The furthest so far on each side stays marked on the scale.
      for (const [side, k] of [["left", 1], ["right", -1]] as const) {
        const best = Math.max(0, ...live.tries.filter((x) => x.side === side).map((x) => x.angle));
        if (!best) continue;
        this.path(ctx, from(base, zero + best * k, r - 4 * u), from(base, zero + best * k, r + 12 * u), "#fff", 3.5 * u);
      }
      ctx.setLineDash([3 * u, 6 * u]);
      this.path(ctx, base, from(base, zero, r), white(0.7), 1.5 * u);
      ctx.setLineDash([]);
    }

    const tip = from(base, now, r);
    this.stroke(ctx, base, tip, u, 5);
    this.dot(ctx, base, 5 * u, u);
    this.dot(ctx, tip, 9 * u, u);

    if (live.angle === null || neck?.upright === null || neck?.upright === undefined) return;
    const signed = live.side === "right" ? -live.angle : live.angle;
    const text = (p: P, value: string, size: number, weight: number, alpha: number) => {
      ctx.font = `${weight} ${size * u}px ${FONT}`;
      ctx.shadowColor = shade(0.65);
      ctx.shadowBlur = 10 * u;
      ctx.fillStyle = white(alpha);
      ctx.fillText(value, Math.min(v.width - size * u, Math.max(size * u, p.x)), Math.min(v.height - size * u, Math.max(size * u, p.y)));
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
    };
    for (const k of [1, -1]) text({ x: mid.x + ax.x * half * 0.66 * k + up.x * 17 * u, y: mid.y + ax.y * half * 0.66 * k + up.y * 17 * u }, `${90 - signed * k}°`, 15, 600, 0.9);
    text({ x: mid.x + 6 * u, y: mid.y + 40 * u }, `${live.angle}°`, 52, 700, 1);
  }

  private path(ctx: CanvasRenderingContext2D, a: P, b: P, colour?: string, width?: number) {
    if (colour) ctx.strokeStyle = colour;
    if (width) ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  /** A white line with a soft glow, readable on light and dark clothes. */
  private stroke(ctx: CanvasRenderingContext2D, a: P, b: P, u: number, width: number) {
    this.path(ctx, a, b, shade(0.22), (width + 5) * u);
    this.path(ctx, a, b, white(0.14), (width + 8) * u);
    this.path(ctx, a, b, "#fff", width * u);
  }
  private ring(ctx: CanvasRenderingContext2D, p: P, r: number, colour: string, width: number, part = 1) {
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part);
    ctx.stroke();
  }
  private dot(ctx: CanvasRenderingContext2D, p: P, r: number, u: number) {
    const halo = r + 14 * u, g = ctx.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, halo);
    g.addColorStop(0, white(0.5));
    g.addColorStop(1, white(0));
    for (const [radius, fill] of [[halo, g], [r, "#fff"]] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
