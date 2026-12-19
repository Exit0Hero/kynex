/**
 * Movement Intelligence V1: thin browser adapters that put the EXISTING model integrations behind the common
 * registry contract (lib/motion-experimental models.ModelAdapter). Nothing here re-implements inference:
 *   - MediaPipe Pose Full: its own PoseLandmarker instance (IMAGE mode, same model file as the exercise camera).
 *   - MoveNet Lightning / Thunder: the app's secondary worker + client and its own decoder (decodeMoveNetRoi).
 *   - MediaPipe Hand / Face: the existing regional worker (public/regional/regional.worker.js), full frame.
 *   - RTMW3D: descriptor only, unavailable (Phase 9 paused at A5).
 * Adapters report exactly what the model returned: an empty `sets` list when nothing was found, no placeholders.
 * The exercise camera does not use this module.
 */
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { extended, modelAnatomy, models, secondary } from "@kynex/motion-experimental";
import { createSecondaryClient } from "../secondary/secondary-worker.ts";
import { loadWithDiagnosis } from "./model-assets.ts";

type Adapter = models.ModelAdapter;
type Obs = models.ModelObservation;
type Input = models.ModelInput;
const available: models.Availability = { state: "available" };
const BASE = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

const COCO_NAMES = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow",
  "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle"] as const;

const bitmap = (i: Input) => i.image as ImageBitmap;

/** MediaPipe Pose Full, one person, IMAGE mode (each frame independent: no tracking state leaks between frames). */
export class MediaPipePoseAdapter implements Adapter {
  readonly descriptor: models.ModelDescriptor = {
    id: "mp-pose-full", label: "MediaPipe Pose Full", family: "pose", landmarkCount: 33, landmarkScheme: "MediaPipe BlazePose 33",
    spaces: ["image-normalized", "world-metric-hip-centred"], confidenceKind: "mp-visibility",
    limitations: [
      "World z is a single-camera estimate, hip-centred; not a calibrated measurement.",
      "Visibility is the model's own estimate, not an observation-quality guarantee.",
      "IMAGE mode here: no temporal tracking, unlike the exercise camera's VIDEO mode.",
    ],
    availability: available,
  };
  private lm: PoseLandmarker | null = null;
  async init() {
    // P0: on failure, say which file is missing instead of MediaPipe's generic error.
    this.lm = await loadWithDiagnosis([[`${BASE}/models/pose_landmarker_full.task`, "task"], [`${BASE}/mediapipe/wasm/vision_wasm_internal.wasm`, "wasm"]], async () => {
      const fs = await FilesetResolver.forVisionTasks(`${BASE}/mediapipe/wasm`);
      return PoseLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: `${BASE}/models/pose_landmarker_full.task`, delegate: "GPU" },
        runningMode: "IMAGE", numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5,
      });
    });
  }
  async infer(input: Input): Promise<Obs> {
    if (!this.lm) throw new Error("not initialised");
    const t0 = performance.now();
    const r = this.lm.detect(bitmap(input));
    const latencyMs = performance.now() - t0;
    const sets: models.LandmarkSet[] = [];
    const img = r.landmarks[0], world = r.worldLandmarks[0];
    if (img) sets.push({ label: "pose", space: "image-normalized", confidenceKind: "mp-visibility",
      landmarks: img.map((p, i) => ({ name: extended.POSE_NAMES[i]!, index: i, x: p.x, y: p.y, z: p.z, confidence: p.visibility, ...(p.presence !== undefined ? { presence: p.presence } : {}) })) });
    if (world) sets.push({ label: "pose-world", space: "world-metric-hip-centred", confidenceKind: "mp-visibility",
      landmarks: world.map((p, i) => ({ name: extended.POSE_NAMES[i]!, index: i, x: p.x, y: p.y, z: p.z, confidence: p.visibility })) });
    return { modelId: this.descriptor.id, frameId: input.frameId, t: input.t, imageWidth: input.width, imageHeight: input.height, latencyMs, sets,
      ...(sets.length ? {} : { notes: ["no person detected"] }) };
  }
  async dispose() { this.lm?.close(); this.lm = null; }
}

/** MoveNet SinglePose (Lightning 192 / Thunder 256) through the existing secondary worker. Native COCO-17 output. */
export class MoveNetAdapter implements Adapter {
  readonly descriptor: models.ModelDescriptor;
  private client: secondary.SecondaryClient | null = null;
  private readonly kind: "movenet-lightning" | "movenet-thunder";
  constructor(kind: "movenet-lightning" | "movenet-thunder") {
    this.kind = kind;
    const thunder = kind === "movenet-thunder";
    this.descriptor = {
      id: kind, label: thunder ? "MoveNet Thunder" : "MoveNet Lightning", family: "pose", landmarkCount: 17, landmarkScheme: "COCO 17",
      spaces: ["image-normalized"], confidenceKind: "movenet-score",
      limitations: [
        "2D only: no depth, no heel or foot-index points, no hands or face detail.",
        "Single person; picks one subject itself, which may not be the intended person.",
        "Score is a per-keypoint heatmap confidence, not comparable to MediaPipe visibility.",
        "Latency includes the frame copy and transfer to the worker.",
        thunder ? "Higher accuracy, roughly 2-3x Lightning's cost." : "Fastest, least precise variant (192 px input).",
      ],
      availability: available,
    };
  }
  async init() {
    this.client = createSecondaryClient({ timeoutMs: 10000, hardTimeoutMs: 20000 });
    this.client.begin();
    const r = await this.client.load(this.kind);
    if (!r.ok) throw new Error(r.message);
  }
  async infer(input: Input): Promise<Obs> {
    if (!this.client) throw new Error("not initialised");
    const t0 = performance.now();
    // The client transfers (and so releases) its image: hand it a copy, the caller owns the original.
    const copy = await createImageBitmap(bitmap(input));
    // Day 4C: optional crop (source pixels) -> the client's normalised analysis region; decoded back to the full frame.
    const roi = input.roi ? { x: input.roi.x / input.width, y: input.roi.y / input.height, width: input.roi.width / input.width, height: input.roi.height / input.height } : undefined;
    const res = await this.client.infer(this.kind, input.frameId, copy, roi);
    const latencyMs = performance.now() - t0;
    const base = { modelId: this.descriptor.id, frameId: input.frameId, t: input.t, imageWidth: input.width, imageHeight: input.height, latencyMs };
    if (!res) { copy.close(); throw new Error("secondary client busy"); }
    if (res.status !== "ok") throw new Error(`movenet ${res.status}`);
    const size = this.kind === "movenet-thunder" ? 256 : 192;
    const mp = secondary.decodeMoveNetRoi(res.keypoints, size, input.width, input.height, res.roi);
    // decodeMoveNetRoi drops points below its own score floor (visibility 0 / missing): those stay absent here.
    const landmarks: models.ObservedLandmark[] = [];
    secondary.COCO_TO_MEDIAPIPE.forEach((mpIndex, coco) => {
      const p = mp[mpIndex];
      if (p && p.visibility && Number.isFinite(p.x)) landmarks.push({ name: COCO_NAMES[coco]!, index: coco, x: p.x, y: p.y, confidence: p.visibility });
    });
    const sets: models.LandmarkSet[] = landmarks.length ? [{ label: "pose", space: "image-normalized", confidenceKind: "movenet-score", landmarks }] : [];
    return { ...base, sets, notes: [...(input.roi ? [`crop ${input.roi.x},${input.roi.y} ${input.roi.width}x${input.roi.height} px mapped to the full frame`] : []), ...(sets.length ? [] : ["no keypoint above the decoder's score floor"])] };
  }
  async dispose() { this.client?.end(); this.client = null; }
}

type RegionalKind = "mp-hand" | "mp-face";
type Packed = { image: Float32Array; world: Float32Array | null; handedness: "Left" | "Right"; score: number };
type RegionalMsg =
  | { type: "loaded"; kind: RegionalKind } | { type: "load-error"; kind: RegionalKind; message: string } | { type: "unloaded"; kind: RegionalKind }
  | { type: "result"; id: number; kind: RegionalKind; inferMs: number; perImage: { hands?: Packed[]; face?: { image: Float32Array; matrix: number[] | null } | null }[] }
  | { type: "error"; id: number; kind: RegionalKind; message: string };

const unpack = (a: Float32Array, name: (i: number) => string) => {
  const out: models.ObservedLandmark[] = [];
  for (let i = 0; i < a.length / 3; i++) out.push({ name: name(i), index: i, x: a[i * 3]!, y: a[i * 3 + 1]!, z: a[i * 3 + 2]! });
  return out;
};

/** MediaPipe Hand or Face Landmarker through the existing regional worker, on the full frame (no crop). */
export class RegionalAdapter implements Adapter {
  readonly descriptor: models.ModelDescriptor;
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, (m: RegionalMsg) => void>();
  private readonly kind: RegionalKind;
  constructor(kind: RegionalKind) {
    this.kind = kind;
    this.descriptor = kind === "mp-hand"
      ? { id: "mp-hand", label: "MediaPipe Hand Landmarker", family: "hand", landmarkCount: 21, landmarkScheme: "MediaPipe Hand 21",
          spaces: ["image-normalized", "world-metric-hand-centred"], confidenceKind: "none",
          limitations: [
            "Full frame unless a crop is given: small hands in a full-body view are often missed without one.",
            "Only an instance-level score per hand; no per-landmark confidence.",
            "Handedness assumes an unmirrored image.",
          ], availability: available }
      : { id: "mp-face", label: "MediaPipe Face Landmarker", family: "face", landmarkCount: 478, landmarkScheme: "MediaPipe Face Mesh 478",
          spaces: ["image-normalized"], confidenceKind: "none",
          limitations: [
            "Full frame unless a crop is given: faces far from the camera are often missed without one.",
            "No per-landmark confidence; z is relative mesh depth, not metric.",
            "Facial geometry alone does not give cervical range of motion.",
          ], availability: available };
  }
  private send(msg: object, transfer: Transferable[] = []) { this.worker!.postMessage(msg, transfer); }
  async init() {
    const w = new Worker(`${BASE}/regional/regional.worker.js`);
    this.worker = w;
    const loaded = new Promise<void>((resolve, reject) => {
      w.onmessage = (e: MessageEvent<RegionalMsg>) => {
        const m = e.data;
        if (m.type === "loaded") resolve();
        else if (m.type === "load-error") reject(new Error(m.message));
        else if ((m.type === "result" || m.type === "error") && this.pending.has(m.id)) { this.pending.get(m.id)!(m); this.pending.delete(m.id); }
      };
      w.onerror = (e) => { e.preventDefault(); reject(new Error(e.message || "regional worker failed")); };
    });
    this.send({ type: "load", kind: this.kind, base: BASE, delegate: "GPU" });
    // P0: the worker script and the task bundles are opt-in files (secondary-assets --regional); name what is missing.
    const task = this.kind === "mp-hand" ? "hand_landmarker.task" : "face_landmarker.task";
    await loadWithDiagnosis([[`${BASE}/regional/regional.worker.js`, "binary"], [`${BASE}/models/regional/${task}`, "task"]], () => loaded);
  }
  async infer(input: Input): Promise<Obs> {
    if (!this.worker) throw new Error("not initialised");
    const t0 = performance.now();
    // Transferred and closed by the worker. With a crop, only that region is analysed and mapped back below.
    const roi = input.roi;
    const copy = roi ? await createImageBitmap(bitmap(input), roi.x, roi.y, roi.width, roi.height) : await createImageBitmap(bitmap(input));
    const id = this.nextId++;
    const reply = new Promise<RegionalMsg>((resolve) => this.pending.set(id, resolve));
    this.send({ type: "infer", id, kind: this.kind, images: [copy], numHands: 2 }, [copy]);
    const m = await reply;
    const latencyMs = performance.now() - t0;
    if (m.type !== "result") throw new Error(m.type === "error" ? m.message : "unexpected reply");
    const r = m.perImage[0];
    const sets: models.LandmarkSet[] = [];
    r?.hands?.forEach((h, k) => {
      sets.push({ label: `hand-${k}`, space: "image-normalized", confidenceKind: "none", instanceScore: h.score, handedness: h.handedness,
        landmarks: unpack(h.image, (i) => extended.HAND_NAMES[i]!) });
      if (h.world) sets.push({ label: `hand-${k}-world`, space: "world-metric-hand-centred", confidenceKind: "none", instanceScore: h.score, handedness: h.handedness,
        landmarks: unpack(h.world, (i) => extended.HAND_NAMES[i]!) });
    });
    if (r?.face) sets.push({ label: "face", space: "image-normalized", confidenceKind: "none", landmarks: unpack(r.face.image, (i) => `face_${i}`) });
    const mapped = roi ? sets.map((s) => modelAnatomy.cropSetToFrame(s, roi, input.width, input.height)) : sets;
    return { modelId: this.descriptor.id, frameId: input.frameId, t: input.t, imageWidth: input.width, imageHeight: input.height, latencyMs, sets: mapped,
      notes: [...(roi ? [`crop ${roi.x},${roi.y} ${roi.width}x${roi.height} px mapped to the full frame`] : []),
        ...(sets.length ? [] : [this.kind === "mp-hand" ? "no hand detected" : "no face detected"])] };
  }
  async dispose() {
    const w = this.worker;
    if (!w) return;
    this.worker = null;
    for (const resolve of this.pending.values()) resolve({ type: "error", id: 0, kind: this.kind, message: "disposed" });
    this.pending.clear();
    w.postMessage({ type: "unload", kind: this.kind });
    w.terminate();
  }
}

/** RTMW3D is listed but never selectable: its inference gates (Phase 9, A5) have not passed. */
class UnavailableAdapter implements Adapter {
  readonly descriptor: models.ModelDescriptor;
  constructor(d: models.ModelDescriptor) { this.descriptor = d; }
  async init(): Promise<void> { throw new Error(this.descriptor.availability.state === "unavailable" ? this.descriptor.availability.reason : "unavailable"); }
  async infer(): Promise<Obs> { throw new Error("unavailable"); }
  async dispose() {}
}

const heap = () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;

/** A registry holding the five supported configurations plus RTMW3D (unavailable). One model active at a time. */
export function createModelRegistry(): models.ModelRegistry {
  const reg = new models.ModelRegistry(heap);
  for (const a of createAdapters()) reg.register(a);
  return reg;
}

/** Fresh adapter instances for the five supported configurations plus RTMW3D (unavailable). */
export function createAdapters(): models.ModelAdapter[] {
  return [new MediaPipePoseAdapter(), new MoveNetAdapter("movenet-lightning"), new MoveNetAdapter("movenet-thunder"),
    new RegionalAdapter("mp-hand"), new RegionalAdapter("mp-face"), new UnavailableAdapter(models.RTMW3D_DESCRIPTOR)];
}

/**
 * Sequential frames from a recorded video file: seeks to evenly spaced times and yields one ImageBitmap per frame.
 * The SAME frame times are produced for every model, so comparisons use identical RGB input.
 */
export async function* videoFrames(src: string, count: number, maxSeconds = Infinity, maxSide = Infinity): AsyncGenerator<models.ModelInput> {
  const source = new URL(src, window.location.href);
  if (source.protocol !== "blob:" || source.origin !== window.location.origin) throw new Error("video source must be a local file");
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = source.href;
  await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error("video could not be loaded")); });
  const dur = Math.min(v.duration, maxSeconds);
  try {
    for (let i = 0; i < count; i++) {
      const t = (dur * (i + 0.5)) / count;
      await new Promise<void>((res) => { v.onseeked = () => res(); v.currentTime = t; });
      const k = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
      const image = k < 1 ? await createImageBitmap(v, { resizeWidth: Math.round(v.videoWidth * k), resizeHeight: Math.round(v.videoHeight * k), resizeQuality: "high" }) : await createImageBitmap(v);
      yield { frameId: i, t: Math.round(t * 1000), width: image.width, height: image.height, image };
    }
  } finally { v.removeAttribute("src"); v.load(); }
}
