/**
 * EXPERIMENTAL (switch hybridDetector): main-thread client of person-detector.worker.ts. One slot: a frame is offered
 * only when the worker is idle (newest picture wins), so the detector never queues work behind MediaPipe.
 * Any failure is reported once through `onFail`; the caller then keeps today's two-person path for the session.
 */
import type { DetectorResult } from "./hybrid-gate.ts";
import { DET_SIZE } from "./person-detector-core.ts";

export class PersonDetector {
  private worker: Worker | null = null;
  private busy = true; // until ready
  private dead = false;
  threads = 0;
  checks = 0;
  lastMs = 0;
  constructor(private readonly onResult: (r: DetectorResult) => void, private readonly onFail: (why: string) => void, private readonly onReady: () => void = () => {}) {}

  start(): void {
    try {
      this.worker = new Worker(new URL("./person-detector.worker.ts", import.meta.url), { type: "module" });
    } catch (e) { this.die(`worker: ${e instanceof Error ? e.message : String(e)}`); return; }
    this.worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; threads?: number; t?: number; boxes?: DetectorResult["boxes"]; ms?: number; message?: string };
      if (m.type === "ready") { this.threads = m.threads ?? 1; this.busy = false; this.onReady(); }
      else if (m.type === "result") { this.busy = false; this.checks++; this.lastMs = m.ms ?? 0; this.onResult({ t: m.t!, boxes: m.boxes ?? [] }); }
      else if (m.type === "error") this.die(m.message ?? "error");
    };
    this.worker.onerror = (e) => this.die(`worker: ${e.message}`);
    this.worker.postMessage({ type: "init", base: location.origin });
  }

  /** Offer the current video picture (frame time t); ignored while the worker is busy. */
  offer(video: HTMLVideoElement, t: number): void {
    if (this.dead || this.busy || !this.worker || typeof createImageBitmap !== "function") return;
    this.busy = true;
    const w = this.worker;
    createImageBitmap(video, { resizeWidth: DET_SIZE, resizeHeight: DET_SIZE, resizeQuality: "low" }).then(
      (bitmap) => { if (this.dead || this.worker !== w) { bitmap.close(); return; } w.postMessage({ type: "frame", bitmap, t }, [bitmap]); },
      (e) => this.die(`bitmap: ${e instanceof Error ? e.message : String(e)}`),
    );
  }

  private die(why: string): void {
    if (this.dead) return;
    this.dead = true;
    this.stop();
    this.onFail(why);
  }

  stop(): void { this.worker?.terminate(); this.worker = null; }
}
