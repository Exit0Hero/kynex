import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { PoseFrame } from "@kynex/motion";
import { cervical } from "@kynex/motion-experimental";
import type { CervicalData } from "@kynex/api-client-react";
import { loadWithDiagnosis } from "./models/model-assets.ts";

/**
 * Research measurement of neck side bend beside the approved mobility test (switch cervicalRom, off for everyone).
 * It draws nothing and changes nothing on the screen. The camera picture is analysed on the device, never uploaded.
 * docs/cervical/2026-12-31-crom-spec.md
 */
const FACE_FILE = "/models/regional/face_landmarker.task";
/** The face model may take this share of the time between camera pictures. */
const SHARE = 0.1;
/** Fewer than five looks a second would miss the top of a movement and leave too few for the neutral position. */
const LONGEST_MS = 200;

/** Look at the face on every nth picture, from what one look costs and how far apart the pictures are. */
export function faceEvery(costMs: number, gapMs: number): number {
  if (!(costMs >= 0) || !(gapMs > 0)) return 3;
  return Math.max(1, Math.min(Math.floor(LONGEST_MS / gapMs), Math.max(2, Math.ceil(costMs / (SHARE * gapMs)))));
}

async function loadFace(): Promise<FaceLandmarker> {
  const { FilesetResolver, FaceLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  return loadWithDiagnosis([[FACE_FILE, "task"]], () =>
    // On the processor: in the app a look took 25 ms there against 35 ms on the graphics chip, which the body model
    // needs, and the camera lost a quarter of its pictures (docs/cervical/2026-12-31-crom-results.md, C7).
    FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: FACE_FILE, delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1, outputFacialTransformationMatrixes: true }),
  );
}

/** The face model works on 256-dot pictures; a larger one only costs time. */
const LOOK_SIZE = 320;

export class CervicalRun {
  private small: HTMLCanvasElement | null = null;
  private readonly engine = new cervical.CervicalEngine(cervical.cervicalConfig("lateral-flexion", { exerciseId: "mobility-neck" }));
  private face: FaceLandmarker | null = null;
  private settled = false;
  private closed = false;
  private n = 0;
  private lastAt: number | null = null;
  private firstAt: number | null = null;
  private lastTs = 0;
  private cost = 8;
  private gap = 33;

  constructor(load: () => Promise<FaceLandmarker> = loadFace) {
    load().then(
      (f) => {
        if (this.closed) return f.close();
        this.face = f;
        this.settled = true;
      },
      // Without the face model the ear line is used, and the result says so (low confidence).
      () => void (this.settled = true),
    );
  }
  /** One camera picture. A failure here must never disturb the approved test. */
  frame(frame: PoseFrame | null, video: HTMLVideoElement, now: number): void {
    if (this.closed || !this.settled) return;
    try {
      this.firstAt ??= now;
      if (this.lastAt !== null) this.gap += (Math.min(200, now - this.lastAt) - this.gap) * 0.1;
      this.lastAt = now;
      let head: cervical.Quat | null | undefined;
      if (this.face && this.n++ % faceEvery(this.cost, this.gap) === 0) {
        const t = performance.now();
        this.lastTs = Math.max(this.lastTs + 1, Math.round(now));
        const m = this.face.detectForVideo(this.shrink(video), this.lastTs).facialTransformationMatrixes[0]?.data;
        head = m ? cervical.headFromFaceMatrix([...m]) : null;
        this.cost += (performance.now() - t - this.cost) * 0.2;
      }
      const live = this.engine.update(frame, head === undefined ? {} : { head }, now);
      // The person or the phone moved to a new place: ask for a new neutral openly; the repetitions before it are kept.
      if (live.phase === "calibration-invalid") this.engine.recalibrate();
    } catch {
      this.close();
    }
  }
  private shrink(video: HTMLVideoElement): HTMLCanvasElement {
    const c = (this.small ??= document.createElement("canvas")), k = Math.min(1, LOOK_SIZE / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    c.getContext("2d", { willReadFrequently: true })!.drawImage(video, 0, 0, w, h);
    return c;
  }
  /** What to store, or null when nothing was measured. */
  data(timestamp = new Date().toISOString()): CervicalData | null {
    const reps = this.engine.repetitions, from = this.firstAt ?? 0;
    if (!reps.length) return null;
    return {
      results: this.engine.results(timestamp),
      repetitions: reps.slice(-40).map((r) => ({
        direction: r.direction, startedAtMs: Math.round(r.startedAt - from), endedAtMs: Math.round(r.endedAt - from), romDegrees: r.romDegrees, neckLeverDegrees: r.neckLeverDegrees, completed: r.completed,
        compensations: r.compensations, validFramePercentage: r.validPercent, confidenceLevel: r.confidence.level, confidenceReasons: r.confidence.reasons,
      })),
    };
  }
  close(): void {
    this.closed = true;
    this.face?.close();
    this.face = null;
  }
}
