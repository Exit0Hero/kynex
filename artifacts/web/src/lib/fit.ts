/**
 * FIX-06 (camera remediation): full-screen camera without cutting off the body.
 *
 * The exercise picture used object-fit: contain inside a column with a fixed bottom bar, so a portrait phone showed the
 * camera as a letterboxed window. Filling the screen (cover) crops the picture's sides or top/bottom; that is only
 * acceptable while every body point the exercise needs, plus a margin, stays inside the visible part. This decides
 * the fit from the measured body box, with hysteresis (cover only after the body has fitted for a while; back to
 * contain at once when it would not). Overlay drawing uses the same mapping (mapPoint), so the skeleton stays aligned.
 */
export type Fit = "contain" | "cover";

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Visible part of the picture (0..1 picture coordinates) when shown with `fit` in a view of the given size. */
export function visibleRegion(videoW: number, videoH: number, viewW: number, viewH: number, fit: Fit): Box {
  if (fit === "contain" || !videoW || !videoH || !viewW || !viewH) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  const scale = Math.max(viewW / videoW, viewH / videoH);
  const shownW = viewW / (videoW * scale), shownH = viewH / (videoH * scale);
  return { x0: (1 - shownW) / 2, y0: (1 - shownH) / 2, x1: (1 + shownW) / 2, y1: (1 + shownH) / 2 };
}

/** Does the body box (picture coordinates) with `margin` (fraction of the box size, min 0.03) fit inside the region? */
export function fits(body: Box, region: Box, margin = 0.12): boolean {
  const mx = Math.max(0.03, (body.x1 - body.x0) * margin), my = Math.max(0.03, (body.y1 - body.y0) * margin);
  return body.x0 - mx >= region.x0 && body.x1 + mx <= region.x1 && body.y0 - my >= region.y0 && body.y1 + my <= region.y1;
}

/** Picture point (0..1) to view pixels for a fit (mirror = front camera). */
export function mapPoint(p: { x: number; y: number }, videoW: number, videoH: number, viewW: number, viewH: number, fit: Fit, mirror: boolean) {
  const scale = fit === "cover" ? Math.max(viewW / videoW, viewH / videoH) : Math.min(viewW / videoW, viewH / videoH);
  const dw = videoW * scale, dh = videoH * scale;
  const ox = (viewW - dw) / 2, oy = (viewH - dh) / 2;
  return { x: ox + (mirror ? 1 - p.x : p.x) * dw, y: oy + p.y * dh };
}

/** Hysteresis on top of `fits`. */
export class FitChooser {
  private fit: Fit = "contain";
  private okSince: number | null = null;
  private readonly enterMs: number;
  constructor(enterMs = 2000) {
    this.enterMs = enterMs;
  }
  get current(): Fit {
    return this.fit;
  }
  /** `body` null (no person / no reliable box) keeps contain. */
  update(body: Box | null, video: { w: number; h: number }, view: { w: number; h: number }, now: number): Fit {
    const ok = !!body && fits(body, visibleRegion(video.w, video.h, view.w, view.h, "cover"));
    if (!ok) {
      this.fit = "contain";
      this.okSince = null;
    } else {
      this.okSince ??= now;
      if (now - this.okSince >= this.enterMs) this.fit = "cover";
    }
    return this.fit;
  }
}

/** Box around the given landmarks that are seen (visibility >= 0.5); null if fewer than half are. */
export function bodyBox(points: { x: number; y: number; visibility?: number }[], ids: number[]): Box | null {
  const seen = ids.map((i) => points[i]).filter((p): p is { x: number; y: number; visibility?: number } => !!p && (p.visibility ?? 1) >= 0.5);
  if (seen.length < Math.max(2, ids.length / 2)) return null;
  return { x0: Math.min(...seen.map((p) => p.x)), y0: Math.min(...seen.map((p) => p.y)), x1: Math.max(...seen.map((p) => p.x)), y1: Math.max(...seen.map((p) => p.y)) };
}
