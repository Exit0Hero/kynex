import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { PoseSmoother, SKELETON, type PlacementBox, type PoseFrame } from "@kynex/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { diagCamera, diagEvent, diagFrame, diagOn, diagStart, diagTick, watchVideoFrames } from "./camera-diag.ts";
import { discardPoseWorker, poseWorker, releasePoseWorkerSoon, type PoseWorker } from "./pose-worker.ts";
import { CAMERA_STALL_MS, CameraContinuity, InferenceWatch, ReacquisitionReadiness, verificationFrame, resetDisplay, workerFrameFresh, type Stamp } from "./camera-continuity.ts";
import { paintSkeleton, type OverlayState } from "./skeleton-overlay.ts";
import { limitDisplayTrail } from "./display-trailing.ts";
import { sessionDisplaySmoother, type CameraDisplaySmoother } from "./session-display.ts";
import { DisplayStabiliser } from "./display-stabiliser.ts";
import { openCamera } from "./camera-open.ts";
import { FreshSlot } from "./worker-slot.ts";
import { SubjectContinuity } from "./subject-continuity.ts";
import { HybridGate } from "./hybrid-gate.ts";
import { PersonDetector } from "./person-detector.ts";
import { researchDrawJoint } from "./research-display.ts";
import { PoseIntegrity } from "./pose-integrity.ts";
import { JointJumpGuard, LimbSwapGuard, IdentityAnchor, secondary, type LimbGroup } from "@kynex/motion-experimental";
import { createSecondaryClient } from "./secondary/secondary-worker.ts";
import { loadWithDiagnosis } from "./models/model-assets.ts";
import { GpuSetupTimeout, gpuSetupWithin } from "./models/gpu-setup.ts";
import { type CameraSwitches, EXPERIMENTAL_SWITCHES, ORIGINAL_SWITCHES } from "./camera-switches.ts";
import { FrameClock, type FrameMeta, type FrameStamp } from "./frame-clock.ts";
import { CameraFailure, ReconnectBudget, cameraErrorCode, type CameraErrorCode } from "./camera-errors.ts";

/* ------------------------------ Pose model ------------------------------ */

const landmarkers = new Map<number, Promise<PoseLandmarker>>();
let delegate: "GPU" | "CPU" | null = null;
/** Phase 7 diagnostics: the primary model's delegate in use on this page (null before the first load). */
export const currentPoseDelegate = () => delegate;

/**
 * Loads Google's MediaPipe pose model once. Everything is served by Kynex itself
 * (/mediapipe/wasm, /models), and camera video is analysed on the device: it is never uploaded.
 */
function loadLandmarker(numPoses: 1 | 2): Promise<PoseLandmarker> {
  const existing = landmarkers.get(numPoses);
  if (existing) return existing;
  const pending = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const make = (delegate: "GPU" | "CPU") =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: "/models/pose_landmarker_full.task", delegate },
        runningMode: "VIDEO",
        numPoses,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try {
      // DEV BUILDS ONLY (sandbox without a GPU): localStorage "kynex-pose-delegate" = "CPU" skips the GPU attempt.
      if (import.meta.env.DEV && (() => { try { return localStorage.getItem("kynex-pose-delegate") === "CPU"; } catch { return false; } })()) throw new Error("dev: CPU delegate requested");
      // GPU set-up gets 20 s (gpu-setup.ts): on the owner's phone it twice never finished and raised no error.
      const m = await gpuSetupWithin(make("GPU"));
      delegate = "GPU";
      return m;
    } catch (e) {
      if (e instanceof GpuSetupTimeout) diagEvent("gpu-setup-timeout", e.message);
      delegate = "CPU";
      // older phones without usable graphics acceleration. P0: if this also fails, name the missing or wrong file
      // (no extra request when it loads).
      return await loadWithDiagnosis([["/models/pose_landmarker_full.task", "task"], ["/mediapipe/wasm/vision_wasm_internal.wasm", "wasm"]], () => make("CPU"));
    }
  })();
  landmarkers.set(numPoses, pending);
  pending.catch(() => { if (landmarkers.get(numPoses) === pending) landmarkers.delete(numPoses); });
  return pending;
}

/** Opt-in test session only: initialize the very same cached main-thread model before the camera opens.
 * A worker-configured run skips this so two pose models are never preloaded by this feature. */
export async function prewarmResearchPose(sw:CameraSwitches):Promise<void> {
  try {
    if (sw.workerInference && localStorage.getItem("kynex-pose-worker")) return;
    await loadLandmarker(sw.twoPersonDetection ? 2 : 1);
  } catch { /* Normal startup can retry; prewarm never changes permission or readiness. */ }
}

let lastTs = 0;

/** A drawing of a person that ships with the app: the first picture with a person sets up both parts of the model. */
const WARM_PICTURE = "/art/ex/squat.jpg";
const warmed = new Map<PoseLandmarker, true>();
/**
 * Loads the model and runs it once before the camera opens (31 Dec 2026, mobility test). The first run sets up the
 * graphics code and froze the page for seconds with the camera already showing. Never throws: a normal start follows.
 */
export async function warmPose(sw: CameraSwitches): Promise<void> {
  try {
    if (sw.workerInference && localStorage.getItem("kynex-pose-worker")) return;
    const model = await loadLandmarker(sw.twoPersonDetection ? 2 : 1);
    if (warmed.has(model)) return;
    const picture = new Image();
    picture.src = WARM_PICTURE;
    await picture.decode();
    // Let the screen show its "getting ready" text first.
    await new Promise((done) => setTimeout(done, 60));
    if (warmed.has(model)) return;
    warmed.set(model, true);
    lastTs = Math.max(performance.now(), lastTs + 1);
    model.detectForVideo(picture, lastTs, () => {});
    // The tracker keeps looking where it last saw somebody. Empty pictures make it let go of the drawing: without them it
    // squeezed a whole body onto the patient's face for the first seconds (31 Dec 2026).
    const empty = document.createElement("canvas");
    empty.width = picture.naturalWidth;
    empty.height = picture.naturalHeight;
    empty.getContext("2d")?.fillRect(0, 0, empty.width, empty.height);
    for (let i = 0; i < 3; i++) {
      lastTs += 33;
      model.detectForVideo(empty, lastTs, () => {});
    }
  } catch { /* the camera start reports any real problem */ }
}

/** `mpTs`: the model's timestamp when the frame clock is on (capture-time stamps); otherwise the current time, as before. */
function detect(model: PoseLandmarker, video: HTMLVideoElement, t: number, mpTs?: number): PoseFrame[] {
  const ts = Math.max(mpTs ?? performance.now(), lastTs + 1); // MediaPipe needs strictly increasing times
  lastTs = ts;
  const frames: PoseFrame[] = [];
  const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
  model.detectForVideo(video, ts, (res) => {
    for (let i = 0; i < res.landmarks.length; i++) {
      const image = res.landmarks[i] ?? [];
      const world = res.worldLandmarks[i] ?? [];
      frames.push({ t, aspect,
        image: image.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility, presence: p.presence })),
        world: world.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
      });
    }
  });
  return frames;
}

/** DEV BUILDS ONLY (stress measurement): localStorage "kynex-secondary-audit-ms" shortens the audit interval. */
function devAuditInterval(): { auditIntervalMs?: number; budgets?: { primaryCostMs: number } } {
  if (!import.meta.env.DEV) return {};
  try {
    const v = Number(localStorage.getItem("kynex-secondary-audit-ms"));
    // Also dev only: "kynex-secondary-primary-budget-ms" raises the primary-cost budget (slow sandbox CPUs).
    const b = Number(localStorage.getItem("kynex-secondary-primary-budget-ms"));
    return { ...(v > 0 ? { auditIntervalMs: v } : {}), ...(b > 0 ? { budgets: { primaryCostMs: b } } : {}) };
  } catch { return {}; }
}

/** DEV BUILDS ONLY (long-session tests): localStorage "kynex-secondary-fault" injects a secondary-worker fault. */
function devFault(): { fault?: string } {
  if (!import.meta.env.DEV) return {};
  try { const v = localStorage.getItem("kynex-secondary-fault"); return v ? { fault: v } : {}; } catch { return {}; }
}

/* ------------------------------ Camera loop ----------------------------- */

export type CameraStatus = "idle" | "loading" | "running" | "error";

/** Phase 7: per-frame timing handed to onFrame (optional 4th argument; existing callers ignore it). */
export interface FrameTiming {
  /** Display stabiliser only: the drawn label of an engine joint (a left/right exchange in the drawing), for red joints. */
  drawnJoint?: (joint: number) => number;
  /** Set by the live consumer only after an observed skeleton segment or marker was painted. */
  overlayPainted?: boolean;
  presented?: number | null;
  /** Inference start (performance clock). */
  t0: number;
  inferMs: number;
  /** Presentation time of the analysed camera frame, if supplied by the browser. */
  presentation?: number | null;
  /** Camera capture (or receive) time of the analysed frame on the performance clock, when the browser reports it. */
  capture: number | null;
  captureSource: string | null;
  guardsMs: number;
  verifyMs: number;
  smoothMs: number;
  /** When onFrame was called. */
  deliveredAt: number;
  /** Selected native primary, before smoothing/guard substitution; read-only research evidence. */
  primaryObservation?: PoseFrame | null;
  researchSubject?: { candidates: number; reason: string; accepted: boolean };
}
/** `display`, when the engine has a DisplaySmoother, is the pose to DRAW; `frame` is the one to evaluate. */
export function useCamera(
  onFrame: (frame: PoseFrame | null, display?: PoseFrame | null, raw?: PoseFrame | null, timing?: FrameTiming) => void,
  engine?: {
    PoseSmoother: typeof PoseSmoother;
    DisplaySmoother?: (new () => { apply(f: PoseFrame): PoseFrame; reset(): void }) | null;
    /** Fix 2.4: run the model once per new camera frame (requestVideoFrameCallback) instead of on every screen refresh. */
    perCameraFrame?: boolean;
    /** Fix 2.5: run the model in a Web Worker (GPU, else CPU), falling back to the main thread. */
    workerInference?: boolean;
    choice?: string;
    /** Per-change switches (camera-switches.ts). Absent: the engine's default bundle. */
    switches?: CameraSwitches;
  },
  /** Limb groups whose left/right matters for this exercise (switch limbSwapGuard); empty for both-sided exercises. */
  swapGroups?: readonly LimbGroup[],
  /** P3.4: MediaPipe indices the exercise measures (secondary verification's need); absent = all limb joints. */
  measuredJoints?: readonly number[],
  adaptiveMeasurement = false,
  researchTracking = false,
  /** Head-and-shoulders framing (test accounts, neck exercises): lock on to the head and shoulders instead of the torso. */
  subjectAnchor: "torso" | "head-shoulders" = "torso",
  /** The exercise being tracked (switch identityAnchor uses its limit). */
  exerciseId?: string,
) {
  const anchorRef = useRef(subjectAnchor);
  anchorRef.current = subjectAnchor;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  /** C1: what went wrong, for the screen to show in the patient's language (cameraErrorText); null = show `error` as is. */
  const [errorCode, setErrorCode] = useState<CameraErrorCode | null>(null);
  /** C2: one automatic restart after a camera drop (experimental path), at most one per 30 s. */
  const reconnect = useRef(new ReconnectBudget());
  /** V3: automatic restarts begun in this hook's life (the screen records "Camera disconnected" on each). */
  const [reconnects, setReconnects] = useState(0);
  /** V1/V3: counts streams that reached "running"; a change after the first means the camera now shows a new stream. */
  const [streamEpoch, setStreamEpoch] = useState(0);
  const startRef = useRef<((facingMode: "user" | "environment", reconnecting?: boolean) => Promise<void>) | null>(null);
  const onFrameRef = useRef(onFrame);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef<number | null>(null);
  const vfc = useRef<{ video: HTMLVideoElement; handle: number } | null>(null);
  /** Worker attempt 2: the pose worker's one-picture slot, closed on stop. */
  const slotRef = useRef<FreshSlot<VideoFrame> | null>(null);
  const smoother = useRef(new (engine?.PoseSmoother ?? PoseSmoother)());
  const displaySmoother = useRef<CameraDisplaySmoother | null>(null);
  const displayStabiliser = useRef<DisplayStabiliser | null>(null);
  /** Each start gets a number; a start that has been overtaken (stopped, or started again) quietly gives up. */
  const run = useRef(0);
  const monitorCleanup = useRef<(() => void) | null>(null);
  /** P3.4: live secondary verification of the current session (switch secondaryVerification). */
  const verifierRef = useRef<secondary.SecondaryVerifier | null>(null);
  /** 25 Dec 2026 (switch hybridDetector): the person-detector worker of the current session and its summary. */
  const hybridRef = useRef<{ detector: PersonDetector; summary: () => Record<string, unknown> } | null>(null);
  const researchTrackingRef = useRef(researchTracking);
  researchTrackingRef.current = researchTracking;
  const measuredRef = useRef(measuredJoints);
  measuredRef.current = measuredJoints;

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stop = useCallback(() => {
    run.current++;
    monitorCleanup.current?.();
    monitorCleanup.current = null;
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (vfc.current) vfc.current.video.cancelVideoFrameCallback(vfc.current.handle);
    vfc.current = null;
    if (displayStabiliser.current) { diagEvent("leg-identity-summary", { ...displayStabiliser.current.legStats, drawnExchangedFrames: displayStabiliser.current.stats.swaps }); displayStabiliser.current = null; }
    if (slotRef.current) { diagEvent("worker-slot-summary", { ...slotRef.current.stats }); slotRef.current.clear(); slotRef.current = null; }
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (verifierRef.current) diagEvent("secondary-summary", verifierRef.current.summary());
    verifierRef.current?.end(); // terminates the secondary worker and releases its models
    verifierRef.current = null;
    if (hybridRef.current) { diagEvent("hybrid-summary", hybridRef.current.summary()); hybridRef.current.detector.stop(); hybridRef.current = null; }
    if (videoRef.current) videoRef.current.srcObject = null;
    releasePoseWorkerSoon();
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  // The engine is read when the camera STARTS (not captured at mount), so a caller that changes switches
  // between sessions (Movement Lab's verification toggle) gets them. Existing callers pass a stable engine.
  const adaptiveRef = useRef(adaptiveMeasurement);
  adaptiveRef.current = adaptiveMeasurement;
  const engineRef = useRef(engine);
  engineRef.current = engine;

  const start = useCallback(
    async (facingMode: "user" | "environment", reconnecting = false) => {
      const engine = engineRef.current;
      // C2-3: a start the screen asks for (not an automatic reconnect) gets a fresh reconnect budget.
      if (!reconnecting) reconnect.current.reset();
      stop();
      const id = run.current;
      const sw: CameraSwitches = engine?.switches ?? (engine?.choice === "experimental" ? { ...EXPERIMENTAL_SWITCHES } : { ...ORIGINAL_SWITCHES });
      // The account may have resolved after mount; each run (including reconnect) owns fresh drawing history.
      displaySmoother.current = sessionDisplaySmoother(engine, sw);
      displayStabiliser.current = !displaySmoother.current ? null
        : sw.displayLegIdentity ? new DisplayStabiliser({ gate: false, stretch: false, hipAnchored: true })
        : sw.displayStabiliser ? new DisplayStabiliser() : null;
      diagStart(engine?.choice ?? "original", sw);
      setError(null);
      setErrorCode(null);
      setStatus("loading");
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new CameraFailure("unsupported");
        }
        // Resolve the model before opening the camera: a failed module or model download
        // must not leave a permission request or an unowned camera stream running.
        // Fix 2.5 (experimental): the model runs in a worker where the device allows it; otherwise on this thread.
        const experimental = engine?.choice === "experimental";
        const research = experimental && researchTrackingRef.current;
        // Each experimental change follows its own switch (camera-switches.ts); defaults equal the previous bundle.
        const numPoses = experimental && sw.twoPersonDetection ? 2 : 1;
        const subject = experimental && sw.subjectContinuity ? new SubjectContinuity({
          multiple: sw.twoPersonDetection && sw.continuitySelection ? "continuity" : "withhold",
          collectDiagnostics: diagOn, anchor: anchorRef.current,
          // 25 Dec 2026: the stricter re-acquisition (72837eb) only behind its test-account switch; off = previous behaviour.
          hardenedRecovery: sw.hardenedReacquisition, strictRecovery: research,
        }) : null;
        const integrity = experimental && sw.outlierRejection ? new PoseIntegrity() : null;
        // Sprint 2 candidate A (test link only): a held frame is never measured; with the whole-rep check the tracker
        // treats it as missing, so a rep spanning the pause is discarded.
        const identityAnchor = experimental && sw.identityAnchor && exerciseId ? new IdentityAnchor(exerciseId, { axis: "sideways" }) : null;
        // H13 (28 Dec 2026): limbSwapRestore runs the guard in restore mode (a confident swap is put back, an unclear one hidden).
        const swapGuard = experimental && (sw.limbSwapGuard || sw.limbSwapRestore) && swapGroups?.length ? new LimbSwapGuard({ groups: swapGroups, restore: sw.limbSwapRestore }) : null;
        // P3.1: jointJumpAdaptive selects the adaptive guard (and implies a guard).
        // P5.1: jointJumpSecondaryAssisted = time-aware guard whose holds are decided by the live secondary model.
        const assisted = sw.jointJumpSecondaryAssisted && sw.secondaryVerification;
        const jumpGuard = experimental && (sw.jointJumpGuard || sw.jointJumpAdaptive || assisted) ? new JointJumpGuard({ adaptive: sw.jointJumpAdaptive || assisted, secondaryAssisted: assisted }) : null;
        // P3.4: live secondary verification (MoveNet in its own worker, veto-only). Never blocks the primary.
        const kinds: secondary.SecondaryKind[] = [...(sw.secondaryLightning ? ["movenet-lightning" as const] : []), ...(sw.secondaryThunder ? ["movenet-thunder" as const] : [])];
        const canGrab = typeof VideoFrame !== "undefined";
        let verifier: secondary.SecondaryVerifier | null = null;
        if (experimental && sw.secondaryVerification && kinds.length) {
          if (!canGrab) diagEvent("secondary", { unavailable: "VideoFrame not supported" });
          else {
            const client = createSecondaryClient(devFault());
            client.begin();
            verifier = new secondary.SecondaryVerifier(client, {
              kinds, need: { requiredJoints: measuredRef.current?.length ? [...measuredRef.current] : [13, 14, 15, 16, 25, 26, 27, 28] }, audit: sw.secondaryAudit, relative: sw.secondaryRelativeBudgets, robustIdentity: sw.secondaryRobustIdentity, preload: assisted,
              ...devAuditInterval(),
            });
            verifierRef.current = verifier;
          }
        }
        // Measurement smoothing off: raw coordinates with the same hidden-joint gating (never presents a hidden joint).
        if (experimental && !sw.measurementSmoothing) smoother.current = new (engine?.PoseSmoother ?? PoseSmoother)({ passThrough: true } as never);
        else if (experimental) smoother.current = new (engine?.PoseSmoother ?? PoseSmoother)({ keepUnsmoothed: sw.repPeakRefinement, adaptiveMeasurement: adaptiveRef.current } as never);
        let worker: PoseWorker | null = experimental && engine?.workerInference && sw.workerInference ? await poseWorker(numPoses) : null;
        // Where inference actually runs: the workerInference switch alone does not start the worker (pose-worker.ts also
        // needs its test switch, off by the owner's 7 Dec decision). Recorded so diagnostics never imply off-main-thread work.
        diagEvent("inference", worker ? worker.backend : "main-thread");
        // 24 Dec 2026: the worker was asked for on this device but did not start (e.g. a development build, where the classic
        // worker cannot load): recorded so a phone A/B can never mistake a main-thread run for a worker run.
        if (!worker && experimental && engine?.workerInference && sw.workerInference) {
          let asked = false;
          try { asked = localStorage.getItem("kynex-pose-worker") === "on"; } catch { /* storage unavailable */ }
          if (asked) diagEvent("worker-unavailable", null);
        }
        // Frame clock (frame-clock.ts): capture time where the browser gives one, else as before.
        const clockOn = experimental && sw.captureTimestamps;
        const clock = new FrameClock(clockOn);
        let clockReported = false;
        const stampFrame = (meta: FrameMeta | null, t0: number): FrameStamp => {
          const st = clock.stamp(meta, t0);
          if (!clockReported) { clockReported = true; diagEvent("clock", { enabled: clockOn, source: clock.source }); }
          return st;
        };
        let model: PoseLandmarker | null = worker ? null : await loadLandmarker(numPoses);
        if (id !== run.current || !videoRef.current) return;
        // 25 Dec 2026 (switch hybridDetector, docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md): a NanoDet worker
        // says when the one-person model is safe (hybrid-gate.ts). Two-person every frame stays the default and fallback;
        // the detector never chooses the patient. Main-thread path with two-person detection and continuity only.
        const hybridOn = experimental && sw.hybridDetector && numPoses === 2 && !!subject && !worker;
        if (experimental && sw.hybridDetector && !hybridOn) diagEvent("hybrid", { unavailable: worker ? "worker path" : numPoses !== 2 ? "one-person mode" : "no subject continuity" });
        const hybrid = hybridOn ? (() => {
          const h = {
            gate: new HybridGate(), m1: null as PoseLandmarker | null,
            stats: { one: 0, two: 0, refused: 0, reasons: {} as Record<string, number> }, lastReport: 0,
            detector: null as unknown as PersonDetector,
          };
          h.detector = new PersonDetector((r) => h.gate.detector(r), (why) => { h.gate.fail(why); diagEvent("hybrid-fallback", why); }, () => h.gate.ready());
          h.detector.start();
          loadLandmarker(1).then((m) => { h.m1 = m; diagEvent("hybrid", { oneModel: "ready" }); }, (e) => { h.gate.fail("one-person model"); diagEvent("hybrid-fallback", `one-person model: ${e instanceof Error ? e.message : String(e)}`); });
          hybridRef.current = { detector: h.detector, summary: () => ({ ...h.stats, reasons: { ...h.stats.reasons }, checks: h.detector.checks, threads: h.detector.threads, detMs: h.detector.lastMs, fallen: h.gate.fallenWhy }) };
          return h;
        })() : null;
        const media = await openCamera((c) => navigator.mediaDevices.getUserMedia(c), facingMode, sw.cameraFps30, (o) => diagEvent("camera-fps30", o));
        if (id !== run.current || !videoRef.current) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        diagEvent("stream", null);
        await widestZoom(media);
        if (id !== run.current) return;
        if (!videoRef.current) { stop(); return; }
        const video = videoRef.current;
        video.srcObject = media;
        video.muted = true;
        video.playsInline = true;
        await video.play();
        if (id !== run.current) return;
        smoother.current.reset();
        displaySmoother.current?.reset();
        displayStabiliser.current?.reset();
        setStatus("running");
        setStreamEpoch((n) => n + 1);
        diagEvent("running", null);
        diagEvent("delegate", worker ? worker.backend : delegate);
        diagCamera(media.getVideoTracks()[0], video, () => id === run.current);
        const meta = watchVideoFrames(video, () => id === run.current);
        type Source = "captureTime" | "receiveTime" | null;
        let previousDisplay: Stamp | null = null;
        let previousMeasurement: Stamp | null = null;
        let lastSubjectState: string | null = null;
        let lastSubjectReason: string | null = null;
        let lastSubjectDiag = 0;
        let researchSubject: FrameTiming["researchSubject"];
        // A newly constructed continuity lock cannot know the previous stream.
        // An automatic restart must re-establish readiness even if the gap is short.
        const readiness = new ReacquisitionReadiness(experimental && reconnecting);
        const selectSubject = (candidates: PoseFrame[]): PoseFrame | null => {
          if (!subject) {
            const first = candidates[0];
            if (research) researchSubject = { candidates: candidates.length, reason: "subject-continuity-disabled", accepted: false };
            return first && first.image.length && first.world.length ? first : null;
          }
          const selected = subject.select(candidates);
          if (research) researchSubject = { candidates: candidates.length, reason: subject.lastReason ?? "unknown", accepted: !!selected };
          if (selected && subject.needsReadiness) readiness.require(); // BG2/BG3: re-acquisition or recovery after >= 1 s
          if (selected && identityAnchor && identityAnchor.update(selected).hold) { if (diagOn && identityAnchor.stats.heldFrames === 1) diagEvent("identity-anchor", { held: true, limit: identityAnchor.limit }); return null; }
          // 29 Dec 2026 whole-rep identity check (test only): the tracker discards a rep spanning a doubted frame.
          if (selected && sw.wholeRepIdentity && (subject.needsVerification || subject.needsReadiness)) return Object.assign({ ...selected }, { identityDoubt: true });
          const state = selected ? (candidates.length > 1 ? `accepted:${subject.lastDecision}` : "accepted") : candidates.length > 1 ? `withheld:${subject.lastDecision}` : candidates.length === 0 ? "missing" : "withheld";
          if (diagOn && state !== lastSubjectState) diagEvent("subject-state", state);
          // 13 Dec: candidate diagnostics (no images, no landmark dumps): count, each candidate's image centre, torso
          // scale and torso visibility, and the decision reason; on every reason change and at least once a second.
          const sinceSubjectDiag = performance.now() - lastSubjectDiag; // at most 4 events/s, at least 1/s
          if (diagOn && ((subject.lastReason !== lastSubjectReason && sinceSubjectDiag >= 250) || sinceSubjectDiag >= 1000)) {
            diagEvent("subject", { n: candidates.length, reason: subject.lastReason, c: subject.lastCandidates, ...(subject.lastRatios ? { ratios: subject.lastRatios } : {}) });
            lastSubjectReason = subject.lastReason; lastSubjectDiag = performance.now();
          }
          lastSubjectState = state;
          return selected;
        };
        /** Smoothing -> onFrame (counting, feedback, drawing) for one model result; the same for every inference path. */
        /**
         * `image`: the camera image this result was computed from (worker path: captured when the frame was sent), or
         * null. Taken by the verifier when it dispatches; otherwise closed here.
         */
        const deliver = (raw: PoseFrame | null, t0: number, inferMs: number, capture: number | null, captureSource: Source, stamp?: FrameStamp, image?: VideoFrame | null) => {
          const ts = performance.now();
          // The continuity lock has asked for new placement. Clear identity-dependent history
          // BEFORE checking the first acquired pose, not only before smoothing it.
          if (raw && readiness.pending) {
            integrity?.reset();
            swapGuard?.reset();
            jumpGuard?.reset();
            verifier?.resetSubject();
          }
          const intact = raw && integrity ? integrity.apply(raw) : raw;
          let checked = intact;
          if (swapGuard && intact) {
            const d = swapGuard.apply(intact);
            checked = d.frame;
            if (diagOn && d.swapped.length) diagEvent("limb-swap", d.swapped);
            if (diagOn && d.restored?.length) diagEvent("limb-swap-restored", d.restored);
          }
          let jumped: number[] = [];
          if (jumpGuard && checked) {
            const j = jumpGuard.apply(checked);
            checked = j.frame;
            jumped = j.jumped;
            if (diagOn && j.jumped.length) diagEvent("joint-jump", j.jumped);
          }
          const tv = performance.now();
          if (verifier && verifierRef.current === verifier) {
            let taken = false;
            const v = verifier.step(raw, checked, { costMs: inferMs, jumped }, () => { taken = true; return image ?? null; });
            if (!taken) image?.close();
            checked = v.frame;
            if (jumpGuard && v.confirmed.length && checked) jumpGuard.confirm(v.confirmed, checked.t); // expires after 250 ms
            if (jumpGuard && v.verdict?.confirmed.length) jumpGuard.confirmAt(v.verdict.confirmed, v.verdict.sourceT); // P5.1
            if (diagOn) for (const e of v.events) diagEvent(`secondary-${e.type}`, e.detail);
          } else image?.close();
          if (experimental && checked) {
            if (resetDisplay(previousMeasurement, checked, readiness.pending)) smoother.current.reset();
            previousMeasurement = { t: checked.t, aspect: checked.aspect };
            if (diagOn && checked !== raw) diagEvent("anatomical-outlier", checked.image.flatMap((p,i) => p.visibility === 0 && raw?.image[i]?.visibility !== 0 ? [i] : []));
          }
          const tvEnd = performance.now();
          const smoothed = checked ? smoother.current.apply(checked) : null;
          // Display only: do not blend coordinates from before a dropout or geometry change.
          if (experimental) {
            const displaySource = research ? checked : raw;
            if (!displaySource || readiness.pending || resetDisplay(previousDisplay, displaySource)) { displaySmoother.current?.reset(); displayStabiliser.current?.reset(); }
            previousDisplay = displaySource ? { t: displaySource.t, aspect: displaySource.aspect } : null;
          }
          // Display only (switch displayStabiliser): the stabilised points are the drawing's own targets, so the trailing
          // limit cannot bring back a spike or swap the stabiliser removed.
          const stab = checked && raw && displaySmoother.current ? displayStabiliser.current : null;
          const cleaned = stab && checked ? stab.apply(checked) : null;
          const display = checked && raw && displaySmoother.current
            ? cleaned ? limitDisplayTrail(displaySmoother.current.apply(cleaned), cleaned, cleaned) : limitDisplayTrail(displaySmoother.current.apply(checked), checked, raw)
            : experimental ? checked : null;
          const t1 = performance.now();
          // Phase 7 profiling: where this frame's time went (performance clock; capture = camera capture time if known).
          const timing: FrameTiming = { presented: stamp?.presentedFrames ?? null, t0, inferMs, presentation: stamp?.presentation ?? null, capture, captureSource, guardsMs: tv - ts, verifyMs: tvEnd - tv, smoothMs: t1 - tvEnd, deliveredAt: t1, primaryObservation: raw, researchSubject, ...(stab ? { drawnJoint: (j: number) => stab.drawnJoint(j) } : {}) };
          onFrameRef.current(readiness.deliver(smoothed), display, checked, timing); // evaluates `smoothed`, draws `display ?? smoothed`
          if (diagOn) {
            diagFrame({
              full: raw, start: t0, inferMs, capture, captureSource, stamp, overlayPainted: timing.overlayPainted, raw: raw?.image, drawn: (display ?? smoothed)?.image, video,
              smoothMs: t1 - ts, onFrameMs: performance.now() - t1, shownCapture: meta.capture, presentedFrames: meta.presented,
            });
          }
        };
        const fail = (e: unknown) => {
          if (id !== run.current) return;
          stop();
          setError(e instanceof Error ? `Camera tracking stopped: ${e.message}` : "Camera tracking stopped. Please try again.");
          const code = cameraErrorCode(e);
          setErrorCode(code === "other" ? null : code);
          setStatus("error");
        };
        const watch = experimental ? new CameraContinuity(performance.now(), document.visibilityState === "visible") : null;
        const inference = new InferenceWatch();
        let clearWaiting: (() => void) | undefined;
        if (watch) {
          const track = media.getVideoTracks()[0];
          const onVisibility = () => {
            const now = performance.now(), visible = document.visibilityState === "visible";
            watch.visibility(now, visible);
            inference.visibility(now, visible);
            if (!visible) clearWaiting?.();
          };
          // C2: the first drop restarts the camera by itself (same facing mode, model already loaded); frames stop
          // meanwhile, so the trackers see an ordinary tracking gap. A second drop within 30 s shows the error.
          const drop = (e: CameraFailure) => {
            if (id !== run.current) return;
            if (reconnect.current.take(performance.now())) {
              diagEvent("camera-reconnect", e.code);
              setReconnects((n) => n + 1);
              void startRef.current?.(facingMode, true);
              return;
            }
            fail(e);
          };
          const onEnded = () => drop(new CameraFailure("disconnected"));
          const timer = window.setInterval(() => {
            if (id !== run.current) return;
            onVisibility();
            if (watch.stalled(performance.now())) drop(new CameraFailure("stalled"));
            else inference.poll(performance.now());
          }, 500);
          track?.addEventListener("ended", onEnded);
          document.addEventListener("visibilitychange", onVisibility);
          monitorCleanup.current = () => {
            inference.cancel();
            clearInterval(timer);
            track?.removeEventListener("ended", onEnded);
            document.removeEventListener("visibilitychange", onVisibility);
          };
          if (!track || track.readyState === "ended") { onEnded(); return; }
        }
        const snapshot = (t: number, held?: VideoFrame | null) => verifier && canGrab && verifier.armed(t)
          ? verificationFrame(held, () => new VideoFrame(video), () => diagEvent("secondary-snapshot-failed", null))
          : null;
        /** Model on this thread -> deliver. False if tracking had to stop. */
        const process = (capture: number | null, captureSource: Source, frameMeta: FrameMeta | null): boolean => {
          try {
            if (!model) return true; // still loading after a worker failure: skip this frame
            const t0 = performance.now();
            const stamp = stampFrame(frameMeta, t0);
            const one = !!(hybrid?.m1 && subject) && hybrid!.gate.decide(stamp.t, { needsVerification: subject!.needsVerification }) === "one";
            const candidates = detect(one ? hybrid!.m1! : model, video, stamp.t, clockOn ? stamp.t : undefined);
            const raw = one ? subject!.selectPrimaryOnly(candidates) : selectSubject(candidates);
            if (hybrid) {
              const st = hybrid.stats;
              if (!one) { hybrid.gate.ranTwo(stamp.t); st.two++; } else { st.one++; if (!raw) { hybrid.gate.refused(stamp.t); st.refused++; } }
              if (raw) hybrid.gate.accepted(raw);
              st.reasons[hybrid.gate.lastReason] = (st.reasons[hybrid.gate.lastReason] ?? 0) + 1;
              if (diagOn && t0 - hybrid.lastReport >= 2000) { hybrid.lastReport = t0; diagEvent("hybrid", hybridRef.current?.summary() ?? null); }
              hybrid.detector.offer(video, stamp.t);
            }
            // Main-thread path: the video still shows the frame just analysed.
            const image = snapshot(stamp.t);
            deliver(raw, t0, performance.now() - t0, capture, captureSource, stamp, image);
            return true;
          } catch (e) {
            fail(e);
            return false;
          }
        };
        if ((worker || (experimental && sw.cameraFrameScheduling)) && "requestVideoFrameCallback" in video) {
          // Never pair a current video image with metadata from a previously queued callback.
          // One slot (pose-worker.ts contract): a camera frame that arrives while the worker is busy is not dropped for
          // good; the worker analyses the newest image as soon as it is free. That image is the one the video shows at
          // that moment, so it is sent without the older callback's capture metadata (stamped at send time).
          // Worker attempt 2 (24 Dec 2026): the waiting picture is a frame handle taken in its own camera callback, with that
          // callback's camera time and metadata, and is used only if still fresh (worker-slot.ts); else the worker waits for
          // the next camera picture. Where VideoFrame is missing, the previous behaviour (newest video image) remains.
          const eager = experimental && sw.eagerFrames === true;
          const slot = new FreshSlot<VideoFrame>();
          slotRef.current = slot;
          let pending: { capture: number | null; source: Source; frameMeta: FrameMeta } | null = null;
          let pendingLegacy = false;
          clearWaiting = () => { slot.clear(); pending = null; pendingLegacy = false; };
          const send = (w: PoseWorker, capture: number | null, source: Source, frameMeta: FrameMeta | null, held?: VideoFrame | null) => {
            const t0 = performance.now();
            const stamp = stampFrame(frameMeta, t0);
            const aspect = video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 0;
            // P3.4: keep this exact frame for the secondary model when a verification could follow (cheap handle).
            let image: VideoFrame | null = snapshot(stamp.t, held);
            const epoch = watch?.visibleEpoch();
            const release = () => { image?.close(); image = null; };
            const fallback = (err: unknown) => {
              release();
              if (id !== run.current || worker !== w) return;
              // W7: carry on with the model on this thread; the session is not interrupted.
              worker = null;
              slot.clear();
              pending = null;
              pendingLegacy = false;
              discardPoseWorker(w);
              diagEvent("worker-failed", err instanceof Error ? err.message : String(err));
              readiness.require();
              selectSubject([]);
              try { deliver(null, t0, 0, capture, source, stamp); } catch (e) { fail(e); return; }
              void loadLandmarker(numPoses).then(
                (mdl) => {
                  if (id !== run.current) return;
                  model = mdl;
                  diagEvent("delegate", delegate);
                },
                (e2: unknown) => {
                  if (id === run.current) fail(e2);
                },
              );
            };
            const complete = inference.begin(t0, () => fallback(new Error("Pose worker timed out")), release,
              Math.max(CAMERA_STALL_MS, w.nextFrameTimeoutMs));
            w.infer(video, stamp.t, held).then(
              ({ frames, inferMs }) => {
                if (!complete()) return;
                if (id !== run.current || worker !== w || epoch !== watch?.visibleEpoch()) { image?.close(); image = null; return; } // stopped or switched meanwhile: stale result
                try {
                  const currentAspect = video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 0;
                  const fresh = workerFrameFresh(t0, performance.now(), aspect, currentAspect, source === "captureTime" ? capture : null);
                  if (!fresh) diagEvent("worker-stale-result", null);
                  const candidates = fresh ? frames : [];
                  const raw = selectSubject(candidates);
                  const held = image; image = null;
                  deliver(raw, t0, inferMs, capture, source, stamp, held);
                } catch (e) {
                  fail(e);
                  return;
                }
                if (id === run.current && worker === w && !w.busy && watch?.visibleEpoch() !== null) {
                  if (slot.waiting) {
                    const meta = pending;
                    pending = null;
                    const got = slot.take(performance.now());
                    if (got && meta) {
                      if (diagOn) diagEvent("worker-slot", Math.round(got.age));
                      send(w, meta.capture, meta.source, meta.frameMeta, got.entry.frame);
                    } else if (diagOn) diagEvent("worker-slot-old", null);
                  } else if (pendingLegacy) {
                    pendingLegacy = false;
                    if (diagOn) diagEvent("worker-slot", null);
                    send(w, null, null, null);
                  }
                }

              },
              (err: unknown) => { if (complete()) fallback(err); },
            );
          };
          const onVideoFrame = (_now: number, m: VideoFrameCallbackMetadata) => {
            if (id !== run.current) return;
            if (watch?.visibleEpoch() === null) {
              vfc.current = { video, handle: video.requestVideoFrameCallback(onVideoFrame) };
              return;
            }
            watch?.frame(performance.now());
            if (diagOn) diagTick(performance.now());
            const capture = typeof m.captureTime === "number" ? m.captureTime : typeof m.receiveTime === "number" ? m.receiveTime : null;
            const source = typeof m.captureTime === "number" ? "captureTime" : typeof m.receiveTime === "number" ? "receiveTime" : null;
            // Metadata of THIS frame (the callback's own), never a previous callback's.
            const frameMeta: FrameMeta = { captureTime: m.captureTime, receiveTime: m.receiveTime, mediaTime: m.mediaTime, expectedDisplayTime: m.expectedDisplayTime, presentedFrames: m.presentedFrames };
            const w = worker;
            if (w) {
              if (w.busy) {
                if (diagOn) diagEvent("stale", null);
                let held: VideoFrame | null = null;
                try { held = typeof VideoFrame !== "undefined" ? new VideoFrame(video, { timestamp: Math.round(performance.now() * 1000) }) : null; } catch { held = null; }
                if (held) { pendingLegacy = false; slot.offer({ frame: held, capture: source === "captureTime" ? capture : null, arrived: performance.now() }); pending = { capture, source, frameMeta }; }
                else { slot.clear(); pending = null; pendingLegacy = true; }
              } else { slot.clear(); pending = null; pendingLegacy = false; send(w, capture, source, frameMeta); }
            } else if (eager) {
              // eagerFrames: register before the (blocking) model run, so a picture shown during it is analysed next.
              const handle = video.requestVideoFrameCallback(onVideoFrame);
              vfc.current = { video, handle };
              if (!process(capture, source, frameMeta)) {
                video.cancelVideoFrameCallback(handle);
                if (vfc.current?.handle === handle) vfc.current = null;
              }
              return;
            } else if (!process(capture, source, frameMeta)) return;
            if (id !== run.current) return;
            vfc.current = { video, handle: video.requestVideoFrameCallback(onVideoFrame) };
          };
          vfc.current = { video, handle: video.requestVideoFrameCallback(onVideoFrame) };
          diagEvent("scheduling", "camera-frame");
        } else {
          // Browsers without requestVideoFrameCallback (and the original engine): check every screen refresh.
          let lastVideoTime = -1;
          const tick = () => {
            if (id !== run.current) return;
            if (diagOn) diagTick(performance.now());
            if (watch?.visibleEpoch() !== null && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
              lastVideoTime = video.currentTime;
              watch?.frame(performance.now());
              // Screen-refresh path: video.currentTime is the media time of the frame being analysed (paired, unlike
              // `meta`, which may describe a later frame).
              if (!process(null, null, { mediaTime: video.currentTime })) return;
            }
            if (id === run.current) raf.current = requestAnimationFrame(tick);
          };
          raf.current = requestAnimationFrame(tick);
          diagEvent("scheduling", "screen-refresh");
        }
      } catch (e) {
        if (id !== run.current) return; // overtaken by a newer start or a stop: not an error
        stop();
        const code = cameraErrorCode(e);
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Camera permission was refused. Allow the camera for this site in the browser settings, then try again."
            : e instanceof Error
              ? e.message
              : "Couldn't start the camera.",
        );
        // C1: browser camera failures get a code; other errors (model download, worker) keep their own text.
        setErrorCode(code !== "other" || !(e instanceof Error) ? code : null);
        setStatus("error");
      }
    },
    [stop],
  );
  startRef.current = start;

  /** Movement Lab: live counters of this session's secondary verification (null when it is off). */
  const secondarySummary = useCallback(() => verifierRef.current?.summary() ?? null, []);
  return { videoRef, status, error, errorCode, start, stop, secondarySummary, reconnects, streamEpoch };
}

/* ------------------------------- Drawing -------------------------------- */

/**
 * Whether the camera picture should fill its space (sides trimmed from view) or be shown whole.
 * It fills only when both are upright, as on a phone. A wide webcam, or a wide screen, shows the
 * whole picture, so nothing is cut off. Tracking always uses the whole picture either way.
 */
export const fillsScreen = (boxWidth: number, boxHeight: number, videoWidth: number, videoHeight: number): boolean =>
  boxHeight > boxWidth && videoHeight > videoWidth;

/**
 * Draws the body outline over the video. `focus` = the joints this exercise measures,
 * drawn thicker. The canvas covers the video element; `fill` must match the video's fit
 * (true: object-cover, false: object-contain).
 */
export function drawPose(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  frame: PoseFrame | null,
  o: {
    mirror: boolean;
    focus: number[];
    state: OverlayState;
    raw?: PoseFrame | null;
    observedOnly?: boolean;
    /** Test-only display fallback: current native + guard-checked coordinates, no inferred joint. */
    researchNative?: PoseFrame | null;
    box?: { rect: PlacementBox; state: "wait" | "in" | "out" };
    /** FIX-06: how the video element is fitted (object-fit); the overlay must use the same mapping. Default contain. */
    fit?: "contain" | "cover";
    /** Upstream (next look): true = the picture fills the screen; the same as fit "cover". */
    fill?: boolean;
    /** Approved coaching (24 Dec 2026): joints of the confirmed form fault, painted red. */
    faultJoints?: readonly number[];
  },
) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr);
  const h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.clearRect(0, 0, w, h);
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || !w || !h) return false;
  if (o.researchNative === undefined) {
    return !!frame && paintSkeleton(ctx, frame, SKELETON, o, w, h, vw, vh, dpr);
  }
  const source = o.raw ?? frame;
  if (!source) return false;
  const nativeFallback = new Set<number>();
  const image = Array.from({ length: 33 }, (_, i) => {
    const joint = researchDrawJoint(frame, o.raw, o.researchNative, i);
    if (!joint) return { x: 0, y: 0, visibility: 0 };
    if (joint.nativeFallback) nativeFallback.add(i);
    return joint.point;
  });
  return paintSkeleton(
    ctx,
    { ...source, image },
    SKELETON,
    {
      mirror: o.mirror,
      focus: o.focus.filter((i) => !nativeFallback.has(i)),
      state: o.state,
      fit: o.fit,
      fill: o.fill,
      faultJoints: o.faultJoints?.filter((i) => !nativeFallback.has(i)),
    },
    w,
    h,
    vw,
    vh,
    dpr,
  );
}

/** Zoom the camera all the way out where the phone allows it (widest view); ignored elsewhere. */
async function widestZoom(media: MediaStream): Promise<void> {
  const track = media.getVideoTracks()[0];
  const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { zoom?: { min: number; max: number } }) | undefined;
  if (!track || !caps?.zoom || typeof caps.zoom.min !== "number") return;
  try {
    await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] });
  } catch {
    // Some phones refuse; the default view is fine.
  }
}
