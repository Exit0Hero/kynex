/**
 * Fix 2.5 (CAMERA_ROADMAP.md): Google's MediaPipe pose model in a Web Worker, so the 25-35 ms model run per camera frame
 * no longer blocks the page. Same model file and options as the main-thread path in pose.ts. Every received frame is
 * closed after use. Movement logic stays on the main thread: this file only returns landmarks.
 */
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

export type ToWorker =
  | { type: "init"; base: string; delegate: "GPU" | "CPU"; numPoses?: 1 | 2; failInit?: boolean; failAfter?: number | null }
  | { type: "frame"; id: number; image: VideoFrame | ImageBitmap; ts: number };

export type FromWorker =
  | { type: "ready" }
  | { type: "init-error"; message: string }
  | { type: "result"; id: number; inferMs: number; poses: { image: Float32Array; world: Float32Array }[] }
  | { type: "frame-error"; id: number; message: string };

const ctx = self as unknown as { onmessage: ((e: MessageEvent<ToWorker>) => void) | null; postMessage(m: FromWorker, transfer?: Transferable[]): void };
let model: PoseLandmarker | null = null;
let frames = 0;
let failAfter: number | null = null;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** x, y, z, visibility, presence per landmark (presence -1 when the model gives none). */
const pack = (pts: { x: number; y: number; z: number; visibility?: number; presence?: number }[]) => {
  const a = new Float32Array(pts.length * 5);
  pts.forEach((p, i) => a.set([p.x, p.y, p.z, p.visibility ?? 0, p.presence ?? -1], i * 5));
  return a;
};

ctx.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      if (m.failInit) throw new Error("forced start-up failure (test switch)");
      failAfter = m.failAfter ?? null;
      const fileset = await FilesetResolver.forVisionTasks(`${m.base}/mediapipe/wasm`);
      model = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${m.base}/models/pose_landmarker_full.task`, delegate: m.delegate },
        ...(m.delegate === "GPU" ? { canvas: new OffscreenCanvas(1, 1) } : {}),
        runningMode: "VIDEO",
        numPoses: m.numPoses ?? 2,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      ctx.postMessage({ type: "ready" });
    } catch (err) {
      ctx.postMessage({ type: "init-error", message: message(err) });
    }
    return;
  }
  try {
    if (!model) throw new Error("pose model not ready");
    if (failAfter !== null && ++frames > failAfter) throw new Error("forced model failure (test switch)");
    const t0 = performance.now();
    const poses: { image: Float32Array; world: Float32Array }[] = [];
    model.detectForVideo(m.image, m.ts, (res) => {
      for (let i = 0; i < res.landmarks.length; i++) {
        const a = res.landmarks[i];
        const w = res.worldLandmarks[i];
        // Keep malformed candidates visible to the ambiguity gate, rather than silently dropping one.
        poses.push({ image: pack(a ?? []), world: pack(w ?? []) });
      }
    });
    const transfer = poses.flatMap(p => [p.image.buffer, p.world.buffer]);
    ctx.postMessage({ type: "result", id: m.id, inferMs: performance.now() - t0, poses }, transfer);
  } catch (err) {
    ctx.postMessage({ type: "frame-error", id: m.id, message: message(err) });
  } finally {
    m.image.close();
  }
};
