/**
 * 25 Dec 2026 (docs/camera-evidence/2026-12-25_quality-check-stall-criteria.md, switch asyncQuality): the once-a-second
 * FIX-02 picture-quality advice without stalling the frame. The 160 x 120 copy is made by an asynchronous, resizing
 * createImageBitmap (the GPU shrinks it off the frame path), so only the small copy is read back. The report itself is
 * the same assessQuality / greyOf code as before. Advice only: it never reaches counting or measurement.
 */
import { assessQuality, greyOf, QUALITY_H, QUALITY_W, type QualityReport } from "./image-quality.ts";

export interface SamplerDeps {
  shrink: (video: HTMLVideoElement) => Promise<{ close(): void } & CanvasImageSource>;
  read: (image: CanvasImageSource) => Uint8ClampedArray | null;
}

export const QUALITY_INTERVAL_MS = 1000;

export class AsyncQualitySampler {
  private pending = false;
  private last = -Infinity;
  private stopped = false;
  private readonly deps: SamplerDeps;
  private readonly onReport: (q: QualityReport) => void;
  constructor(onReport: (q: QualityReport) => void, deps: SamplerDeps = browserDeps()) { this.onReport = onReport; this.deps = deps; }
  /** Called on every frame; starts at most one copy a second, and never while one is pending. */
  tick(now: number, video: HTMLVideoElement): void {
    if (this.stopped || this.pending || !(now - this.last > QUALITY_INTERVAL_MS) || !video.videoWidth) return;
    this.last = now;
    this.pending = true;
    this.deps.shrink(video).then((image) => {
      try {
        const px = this.stopped ? null : this.deps.read(image);
        if (px) this.onReport(assessQuality(greyOf(px, QUALITY_W, QUALITY_H), QUALITY_W, QUALITY_H));
      } finally { image.close(); }
    }).catch(() => { /* the picture can't be copied this second: advice simply waits */ }).finally(() => { this.pending = false; });
  }
  stop(): void { this.stopped = true; }
}

function browserDeps(): SamplerDeps {
  let canvas: HTMLCanvasElement | null = null;
  return {
    shrink: (video) => createImageBitmap(video, { resizeWidth: QUALITY_W, resizeHeight: QUALITY_H, resizeQuality: "low" }),
    read: (image) => {
      canvas ??= Object.assign(document.createElement("canvas"), { width: QUALITY_W, height: QUALITY_H });
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(image, 0, 0, QUALITY_W, QUALITY_H);
      return ctx.getImageData(0, 0, QUALITY_W, QUALITY_H).data;
    },
  };
}
