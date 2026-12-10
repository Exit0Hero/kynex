/**
 * Phase 6 (P6.2-P6.3, P6.9): ONE persistent worker for the experimental regional models (MediaPipe Hand Landmarker
 * and Face Landmarker), loaded and unloaded on demand. It receives already-cropped bitmaps and returns crop-normalised
 * landmarks; the main thread maps them back to the full frame (lib/motion-experimental extended/crop.ts). IMAGE mode:
 * crops move between calls, so the models' own video tracking is not used. On-device only; every bitmap is closed.
 */
import { FaceLandmarker, FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

export type RegionalKind = "mp-hand" | "mp-face";
export type ToRegional =
  | { type: "load"; kind: RegionalKind; base: string; delegate: "CPU" | "GPU" }
  | { type: "unload"; kind: RegionalKind }
  /**
   * `track` (Phase 7, hands only): run the VIDEO-mode instance on a full frame with a monotonically increasing `ts`, so
   * MediaPipe tracks the hand between calls (landmark model on its own previous region; palm detector only to acquire).
   */
  | { type: "infer"; id: number; kind: RegionalKind; images: ImageBitmap[]; numHands?: number; track?: boolean; ts?: number };
export interface PackedHand { image: Float32Array; world: Float32Array | null; handedness: "Left" | "Right"; score: number }
export type FromRegional =
  | { type: "loaded"; kind: RegionalKind; ms: number }
  | { type: "load-error"; kind: RegionalKind; message: string }
  | { type: "unloaded"; kind: RegionalKind }
  | { type: "result"; id: number; kind: RegionalKind; inferMs: number; perImage: { hands?: PackedHand[]; face?: { image: Float32Array; matrix: number[] | null } | null }[] }
  | { type: "error"; id: number; kind: RegionalKind; message: string };

const ctx = self as unknown as { onmessage: ((e: MessageEvent<ToRegional>) => void) | null; postMessage(m: FromRegional, transfer?: Transferable[]): void };
let fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null = null;
let hand: HandLandmarker | null = null;
let face: FaceLandmarker | null = null;
/** Phase 7: a second hand instance in VIDEO mode for full-frame tracking (created on first use). */
let handVideo: HandLandmarker | null = null;
let lastTs = 0;
let videoHands = 2;
let lastBase = "";
let lastDelegate: "CPU" | "GPU" = "CPU";
let numHands = 2;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pack = (pts: { x: number; y: number; z: number }[]) => { const a = new Float32Array(pts.length * 3); pts.forEach((p, i) => a.set([p.x, p.y, p.z], i * 3)); return a; };

ctx.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "load") {
    try {
      const t0 = performance.now();
      fileset ??= await FilesetResolver.forVisionTasks(`${m.base}/mediapipe/wasm`);
      lastBase = m.base; if (m.kind === "mp-hand") lastDelegate = m.delegate; // the tracking instance follows the hand model's delegate
      const baseOptions = { delegate: m.delegate };
      if (m.kind === "mp-hand" && !hand) hand = await HandLandmarker.createFromOptions(fileset, { baseOptions: { ...baseOptions, modelAssetPath: `${m.base}/models/regional/hand_landmarker.task` }, ...(m.delegate === "GPU" ? { canvas: new OffscreenCanvas(1, 1) } : {}), runningMode: "IMAGE", numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5 });
      if (m.kind === "mp-face" && !face) face = await FaceLandmarker.createFromOptions(fileset, { baseOptions: { ...baseOptions, modelAssetPath: `${m.base}/models/regional/face_landmarker.task` }, ...(m.delegate === "GPU" ? { canvas: new OffscreenCanvas(1, 1) } : {}), runningMode: "IMAGE", numFaces: 1, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: false });
      ctx.postMessage({ type: "loaded", kind: m.kind, ms: performance.now() - t0 });
    } catch (err) { ctx.postMessage({ type: "load-error", kind: m.kind, message: message(err) }); }
    return;
  }
  if (m.type === "unload") {
    if (m.kind === "mp-hand") { hand?.close(); hand = null; numHands = 2; handVideo?.close(); handVideo = null; lastTs = 0; } else { face?.close(); face = null; }
    ctx.postMessage({ type: "unloaded", kind: m.kind });
    return;
  }
  try {
    const t0 = performance.now();
    const perImage: Extract<FromRegional, { type: "result" }>["perImage"] = [];
    const transfer: Transferable[] = [];
    for (const img of m.images) {
      if (m.kind === "mp-hand" && m.track) {
        if (!hand) throw new Error("hand model not loaded");
        // The palm detector only runs while fewer hands than numHands are tracked, so the hand count matters for speed.
        const want = m.numHands ?? 2;
        if (handVideo && want !== videoHands) { await handVideo.setOptions({ numHands: want }); videoHands = want; }
        handVideo ??= await HandLandmarker.createFromOptions(fileset!, { baseOptions: { delegate: lastDelegate, modelAssetPath: `${lastBase}/models/regional/hand_landmarker.task` }, ...(lastDelegate === "GPU" ? { canvas: new OffscreenCanvas(1, 1) } : {}), runningMode: "VIDEO", numHands: want, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
        videoHands = want;
        const ts = Math.max(Math.round(m.ts ?? performance.now()), lastTs + 1);
        lastTs = ts;
        const r = handVideo.detectForVideo(img, ts);
        const hands: PackedHand[] = r.landmarks.map((lm, i) => {
          const h = r.handedness[i]?.[0];
          const ph: PackedHand = { image: pack(lm), world: r.worldLandmarks[i] ? pack(r.worldLandmarks[i]!) : null, handedness: h?.categoryName === "Right" ? "Right" : "Left", score: h?.score ?? 0 };
          transfer.push(ph.image.buffer); if (ph.world) transfer.push(ph.world.buffer);
          return ph;
        });
        perImage.push({ hands });
      } else if (m.kind === "mp-hand") {
        if (!hand) throw new Error("hand model not loaded");
        // setOptions rebuilds the graph: only when the hand count changes (crops: 1, full frame: 2).
        const want = m.numHands ?? 2;
        if (want !== numHands) { await hand.setOptions({ numHands: want }); numHands = want; }
        const r = hand.detect(img);
        const hands: PackedHand[] = r.landmarks.map((lm, i) => {
          const h = r.handedness[i]?.[0];
          const ph: PackedHand = { image: pack(lm), world: r.worldLandmarks[i] ? pack(r.worldLandmarks[i]!) : null, handedness: h?.categoryName === "Right" ? "Right" : "Left", score: h?.score ?? 0 };
          transfer.push(ph.image.buffer); if (ph.world) transfer.push(ph.world.buffer);
          return ph;
        });
        perImage.push({ hands });
      } else {
        if (!face) throw new Error("face model not loaded");
        const r = face.detect(img);
        const lm = r.faceLandmarks[0];
        const mat = r.facialTransformationMatrixes?.[0]?.data;
        if (lm) { const a = pack(lm); transfer.push(a.buffer); perImage.push({ face: { image: a, matrix: mat ? Array.from(mat) : null } }); } else perImage.push({ face: null });
      }
    }
    ctx.postMessage({ type: "result", id: m.id, kind: m.kind, inferMs: performance.now() - t0, perImage }, transfer);
  } catch (err) {
    ctx.postMessage({ type: "error", id: m.id, kind: m.kind, message: message(err) });
  } finally {
    for (const img of m.images) img.close();
  }
};
