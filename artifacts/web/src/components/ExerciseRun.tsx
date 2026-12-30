import type { PlanItem, SavedRep, SessionExerciseInput } from "@kynex/api-client-react";
import { boxFor, getDemo, getVideoExercise, type FaultRule, VoiceCoach, type ExerciseDefinition, type LocalisedText, type PoseFrame, type SessionResult, type Side, type TrackerSnapshot, type VideoExercise } from "@kynex/motion";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { START_FOOT_ROOM, STEPPING_TEST_LIMIT, toSavedAnalysis, framingInstruction, framingLabel, VoiceCoach as RoutedCoach, type FramingIssue, type RangeLevel, type RepAnalysis as ExperimentalAnalysis } from "@kynex/motion-experimental";
import { APP_BUILD, type MotionEngine, useMotionEngine } from "../lib/engine.ts";
import { carryPosition, mergeCarry, type CameraCarry } from "../lib/manual-carry.ts";
import { keyPoints } from "../lib/keypoints.ts";
import { TrackingLoss } from "../lib/tracking-loss.ts";
import { squatView } from "../lib/squat-view.ts";
import { FloorPattern } from "../lib/floor-pattern.ts";
import { HeadPattern } from "../lib/head-pattern.ts";
import { MovementPattern } from "../lib/movement-pattern.ts";
import { diagOn, diagEvent, diagTrack, diagDownload } from "../lib/camera-diag.ts";
import { phase2Motion } from "../lib/phase2-motion.ts";
import { trackerCameraOptions } from "../lib/tracker-camera-options.ts";
import { savedMeasurement } from "../lib/measurement-report.ts";
import type { SessionResult as ExperimentalSessionResult } from "@kynex/motion-experimental";
import { MAX_OVERLAY_AGE_MS, OverlayLifetime, OverlayPerformance, previewPose } from "../lib/skeleton-overlay.ts";
import { drawPose, useCamera, type FrameTiming } from "../lib/pose.ts";
import { cameraErrorText } from "../lib/camera-errors.ts";
import { interruptObservation } from "../lib/observation-gap.ts";
import { orchestration } from "@kynex/motion-experimental";
import { SessionEvidenceWindow, type ResearchView } from "../lib/models/session-intelligence.ts";
import { AnalysisBudget, unifiedCameraIntelligence } from "../lib/models/unified-camera-intelligence.ts";
import { PICTURE_EVERY_MS, PICTURE_WIDTH, type ReplayFrame } from "../lib/replay.ts";
import { ReplayBuffer } from "../lib/replay-buffer.ts";
import { ExerciseDemo } from "./demo/ExerciseDemo.tsx";
import { CorrectionPopup, EdgeGlow, PrepCard, RepCounter, SetupSheet } from "./camera/CameraParts.tsx";
import { playSound, soundSettings } from "../lib/sounds.ts";
import { KynexAI } from "./next/KynexAI.tsx";
import { onExerciseVoice } from "../lib/assistant/screen.ts";
import { VideoStage } from "./next/VideoStage.tsx";
import type { Phase } from "../lib/session-timeline.ts";
import { TrackRecorder } from "../lib/track.ts";
import { CameraRecorder, type VideoSegment } from "../lib/videos.ts";
import { CAMERA_DISCONNECTED, CAMERA_RECONNECTED, RecoveryFollower } from "../lib/camera-recovery.ts";
import { countLines, encouragement, setEndLines, SetTally, type Line } from "../lib/commentary.ts";
import { hasClips, isSpeaking, speak, speakCount, speakNow, stopSpeaking } from "../lib/voice.ts";
import { inSetGate, inSetPriority } from "../lib/voice-gate.ts";
import { MoveWatch } from "../lib/level.ts";
import { buzz, useLevel } from "../lib/use-level.ts";
import { placementFor, placementLines } from "../lib/placement.ts";
import { assessQuality, greyOf, qualityAdvice, QUALITY_H, QUALITY_W, type QualityReport } from "../lib/image-quality.ts";
import { AsyncQualitySampler } from "../lib/quality-sampler.ts";
import { currentLossLine, lossCause, TrackingGuide } from "../lib/guidance.ts";

import { summarise, type ExerciseSummary } from "../lib/exercise-summary.ts";
import { withFinalCount } from "../lib/closing-line.ts";
import { ViewHint, VIEW_HINT_TEXT } from "../lib/view-hint.ts";
import { RestTimer } from "../lib/rest-timer.ts";
import { acceptedRepsOf, discardedTip, isHoldPartial, isSuccessSound, markOf, NO_MARK, partialTip, repFeedback, setCountOf, setTargetOf, SWITCH_TEXT, type CountMark } from "../lib/rep-feedback.ts";
import { RoomHint, roomIssueOf } from "../lib/step-room.ts";
import { afterStart, faultCountsAfterStart, holdInProgress, shownHoldSeconds, StartGate, START_TEXT, WAIT_HOLD_TEXT, type StartStage } from "../lib/start-gate.ts";
import { savedStatusOf, setsDoneOf } from "../lib/set-completion.ts";
import { FaceShadow, faceShadowWanted } from "../lib/face-shadow.ts";
import { FaultHighlight, liveFaults, type LiveFault } from "../lib/fault-highlight.ts";
import { discardedCount, smallOf, unconfirmedOf, type UnconfirmedRep } from "../lib/unconfirmed.ts";
import { NO_SEEN, seenLine, seenMarkOf, type SeenMark } from "../lib/seen-line.ts";

/** Limb groups the left/right swap guard checks (camera switch limbSwapGuard). */
const SWAP_GROUPS = ["arms", "legs"] as const;

type Lang = "en" | "hi";
const W = (en: string, hi: string) => ({ en, hi });

/** Shortest gap between two spoken in-set lines, in ms. */
// Fewer spoken cues (approved 3 Dec): at least 6 s between in-set lines.

/** What one exercise produced, ready to save (the patient adds how it felt). */
export interface RunOutput {
  /** UTC epoch mapped from the movement track monotonic first-frame clock. */
  timelineOriginMs?: number | null;
  result: Omit<SessionExerciseInput, "itemId" | "exerciseSlug" | "feeling">;
  video: { blob: Blob; outline: number[][]; mirrored: boolean; segments?: VideoSegment[]; trackOffsetMs?: number } | null;
  /** Camera remediation section 19: the end-of-exercise summary shown to the patient (not sent to the server as such). */
  summary?: { kind: ExerciseDefinition["kind"]; data: ExerciseSummary } | null;
}

interface Props {
  allowResearch?: boolean;
  /** An exercise shown by video is only ever run in manual mode. */
  def: ExerciseDefinition | VideoExercise;
  item: PlanItem;
  mode: "camera" | "manual";
  facing: "user" | "environment";
  lang: Lang;
  voiceOn: boolean;
  setVoiceOn: (v: boolean) => void;
  onFinish: (out: RunOutput) => void;
  onTimelinePhase?: (phase: Phase) => void;
  onTimelineEvent?: (label: string) => void;
  /** Only offered when the camera can't start: count by tapping instead (with the camera's error message). */
  onManual?: (cameraError: string | null, carry: CameraCarry | null) => void;
  /** Manual mode after a camera failure: the error, recorded with the result (Phase 1.8). */
  cameraFallback?: string | null;
  /** Manual mode after a mid-exercise camera failure: what the camera already counted and recorded (kept, not redone). */
  carry?: CameraCarry | null;
  /** The result so far, after each counted rep, hold or tap (stopped, no video): checkpointed so a reload keeps it. */
  onProgress?: (out: RunOutput) => void;
  /** FIX-10: clinician-set movement range for this exercise (experimental engine; the original ignores it). */
  rangeLevel?: RangeLevel | null;
  /** The patient found this exercise hard last time: a little extra encouragement during the set. */
  encourage?: boolean;
  /** Explicit opt-in on a test-account session, never enabled for real patients. */
  researchIntelligence?: boolean;
}

/** One side = a round of all the sets. One-side-at-a-time exercises prescribed "both" do left, then right. */
function roundsOf(def: Pick<ExerciseDefinition, "laterality">, item: PlanItem): (Side | undefined)[] {
  if (def.laterality !== "unilateral") return [undefined];
  return item.side === "both" ? ["left", "right"] : [item.side];
}


const SIDE_WORD = { left: W("left side", "बायाँ"), right: W("right side", "दायाँ") };
const SIDE_LABEL = { left: W("Left side", "बायाँ हिस्सा"), right: W("Right side", "दायाँ हिस्सा") };

/**
 * Phase 3 / 4: the experimental engine's RepAnalysis in the saved format (motion-experimental saved.ts); {} when absent.
 * (Reps are typed by the Original engine; the experimental field is read without changing its types.)
 */
function savedAnalysis(rep: object): { analysis?: NonNullable<SavedRep["analysis"]> } {
  const a = (rep as { analysis?: ExperimentalAnalysis }).analysis;
  return a ? { analysis: toSavedAnalysis(a) } : {};
}

/** Camera remediation: the experimental engine's rep classification and observations in the saved format; {} when absent. */
function savedObservations(rep: object): { classification?: SavedRep["classification"]; observations?: SavedRep["observations"] } {
  const x = rep as { classification?: SavedRep["classification"]; observations?: SavedRep["observations"] };
  return { ...(x.classification ? { classification: x.classification } : {}), ...(x.observations ? { observations: x.observations } : {}) };
}

/** Test switch (test devices only, never set for patients): localStorage "kynex-stepping-rule" = "on". */
function steppingTestSwitch(): boolean {
  try {
    return localStorage.getItem("kynex-stepping-rule") === "on";
  } catch {
    return false;
  }
}

/** FIX-02 / FIX-04: the lens / light / steady card shows before the first camera exercise of a browser session. */
function prepDone(): boolean {
  try {
    return sessionStorage.getItem("kynex-camera-prep") === "1";
  } catch {
    return false;
  }
}
function markPrepDone(): void {
  try {
    sessionStorage.setItem("kynex-camera-prep", "1");
  } catch {
    /* private mode */
  }
}

export function ExerciseRun(props: Props) {
  return props.mode === "camera" ? <CameraRun {...props} def={props.def as ExerciseDefinition} /> : <ManualRun {...props} />;
}

type CameraProps = Omit<Props, "def"> & { def: ExerciseDefinition };

/* ================================================================ camera */

function CameraRun(props: CameraProps) {
  const engine = useMotionEngine();
  const def = useMemo(() => squatView(engine?.getExercise(props.def.id) ?? props.def,
    !!props.allowResearch && engine?.choice === "experimental"), [engine, props.def, props.allowResearch]);
  if (!engine) return <div className="fixed inset-0 grid place-items-center bg-black text-white/80" role="status">{props.lang === "en" ? "Starting camera…" : "कैमरा शुरू हो रहा है…"}</div>;
  // The chosen engine's own definition of this exercise (the experimental engine may measure it differently).
  return <CameraRunWith {...props} def={def} engine={engine} />;
}

function CameraRunWith({ def, item, facing, lang, voiceOn, setVoiceOn, onFinish, onProgress, onManual, engine, rangeLevel, researchIntelligence, onTimelinePhase, onTimelineEvent, allowResearch }: CameraProps & { engine: MotionEngine }) {
  const { ExerciseTracker, framingFor, framingText } = engine;
  // D-FB-1 / D-DIAG-1 (experimental engine only): framing and tracking-loss guidance before technique feedback, and every
  // line traced in the camera diagnostics. The original engine keeps the original coach.
  const routed = engine.choice === "experimental";
  const phase2 = useMemo(() => phase2Motion(routed && !!allowResearch, def.id, engine.switches.measurementSmoothing),
    [routed, allowResearch, def.id, engine.switches.measurementSmoothing]);
  const researchOn = researchIntelligence === true && routed;
  const [researchView, setResearchView] = useState<ResearchView>(def.view);
  const researchWindow = useRef<SessionEvidenceWindow | null>(null);
  const [evidence, setEvidence] = useState<ReturnType<typeof unifiedCameraIntelligence> | null>(null);
  const [analysisSnapshot,setAnalysisSnapshot]=useState<{frames:NonNullable<ReturnType<SessionEvidenceWindow["add"]>>;view:ResearchView;context:string}|null>(null);
  const analysisBudget=useRef(new AnalysisBudget());
  const latestAnalysisContext=useRef("");
  const analysisAccepted=useRef(false);
  const latestAnalysisT=useRef(-Infinity);
  const [trackingEvidence, setTrackingEvidence] = useState<FrameTiming["researchSubject"]>();
  const lastResearchTracking = useRef(-Infinity);
  const researchRef = useRef({ enabled: researchOn, view: researchView });
  researchRef.current = { enabled: researchOn, view: researchView };
  useEffect(()=>{
    if(!analysisSnapshot||!researchRef.current.enabled||!analysisAccepted.current||analysisSnapshot.view!==researchRef.current.view||analysisSnapshot.context!==latestAnalysisContext.current)return;
    const start=performance.now();
    try {setEvidence(unifiedCameraIntelligence(analysisSnapshot.frames,analysisSnapshot.view,orchestration));}
    catch {analysisBudget.current.disable();setEvidence(null);}
    finally {const end=performance.now();analysisBudget.current.complete(end,end-start);}
  },[analysisSnapshot]);
  const makeCoach = (): VoiceCoach | RoutedCoach => (routed ? new RoutedCoach({ trace: (e) => diagEvent("speech", e) }) : new VoiceCoach());
  // Kept stable across renders (a new array every render re-created the set callbacks on each camera frame).
  const rounds = useMemo(() => roundsOf(def, item), [def, item.side]);
  const perSet = def.kind === "reps" ? (item.reps ?? def.dose.reps ?? 10) : 1;
  const holdSeconds = item.holdSeconds ?? def.dose.holdSeconds ?? def.hold?.targetSeconds ?? 20;
  const [phase, setPhase] = useState<"live" | "rest">("live");
  const [round, setRound] = useState(0);
  const [set, setSet] = useState(1);
  const [restLeft, setRestLeft] = useState(0);
  const restTimer = useRef(new RestTimer());
  const [snap, setSnap] = useState<TrackerSnapshot | null>(null);
  const [tip, setTip] = useState<{ text: string; at: number; technique?: boolean } | null>(null);
  const [seen, setSeen] = useState(true);
  const [everPlaced, setEverPlaced] = useState(false);
  // The 3D guide (approved 5 Dec): one rep full screen first ("intro"), then a small window in a corner
  // like a video call ("pip"); tapping it shows one rep full screen again ("big"). Counting runs only in "pip".
  // 11 Dec 2026 (next look, version 3.2): the exercise no longer opens with one rep full screen. The guide starts
  // as the small picture in the corner ("pip"); tapping it still shows one rep full screen ("big").
  const [guide, setGuide] = useState<"intro" | "pip" | "big">("pip");
  const guideRef = useRef(guide);
  guideRef.current = guide;
  const [introKey, setIntroKey] = useState(0);
  const oneRepMs = Math.min(8000, Math.max(3000, (getDemo(def.id)?.seconds ?? 5) * 1000));

  const live = useRef({ phase, round, set, lang, voiceOn });
  live.current = { phase, round, set, lang, voiceOn };
  const tracker = useRef<InstanceType<MotionEngine["ExerciseTracker"]> | null>(null);
  const coach = useRef<VoiceCoach | RoutedCoach>(makeCoach());
  const setStart = useRef<CountMark>(NO_MARK);
  // 26 Dec 2026 (approved mockup): partial and unconfirmed attempts at the set's start, for the "seen" line.
  const seenStart = useRef<SeenMark>(NO_SEEN);
  const notHeld = useRef(0); // this set's partial attempts that reached the range but were not held
  const windows = useRef<{ set: number; side: Side | null; start: number; end: number; early?: boolean }[]>([]);
  // Each set keeps its own start signal time (`goT`): only what ended after it belongs to that set.
  const results = useRef<{ r: SessionResult; side: Side | null; goT: number }[]>([]);
  const track = useRef(new TrackRecorder());
  const recorder = useRef(new CameraRecorder());
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const overlayLifetime = useRef(new OverlayLifetime(routed ? MAX_OVERLAY_AGE_MS : undefined));
  const overlayPerformance = useRef(new OverlayPerformance());
  const [overlayStats,setOverlayStats] = useState<{age:number;inference:number;stale:number;samples:number}|null>(null);
  useEffect(() => {
    const expire = (force=false) => {
      const c=canvas.current;
      if(c && overlayLifetime.current.expire(performance.now(),force))
        c.getContext("2d")?.clearRect(0,0,c.width,c.height);
    };
    const clear = () => expire(true);
    const timer=window.setInterval(()=>expire(),routed ? 33 : 125);
    document.addEventListener("visibilitychange",clear);
    window.addEventListener("resize",clear);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",clear);
      window.removeEventListener("resize",clear);
    };
  }, [routed]);
  const lastUi = useRef(0);
  const interruptEvidence = useCallback(() => {
    interruptObservation(tracker.current, coach.current);
    setTip(previous => previous?.technique ? null : previous);
  }, []);
  const loss = useRef(new TrackingLoss());
  const noPoseSince = useRef<number | null>(null);
  const startedAt = useRef(Date.now());
  const finished = useRef(false);
  // R3 clarified: the completion tolerance the tracker compares each rep's progress with (same for every set).
  const fullTolerance = useRef<number | null>(null);
  // Neck tracking stage 1 (shadow): the existing face model records head angles in diagnostics only.
  const faceShadow = useRef<FaceShadow | null>(null);
  const endedWell = useRef(false);
  // FIX-14: the last two seconds of frames for the compact correction pop-up; which corrections were shown when.
  const recent = useRef(new ReplayBuffer());
  const lastPicture = useRef(-Infinity);
  const faultShown = useRef(new Map<string, number>());
  const lastDiscardTip = useRef(-Infinity);
  const lastPopupAt = useRef(-Infinity);
  const [popup, setPopup] = useState<{ cue: string; joints: number[]; frames: ReplayFrame[] } | null>(null);
  const popupOn = useRef(false);
  // Approved coaching (24 Dec 2026): red joints of the confirmed fault and its correction, shown while it lasts.
  const highlight = useRef(new FaultHighlight());
  const [liveFault, setLiveFault] = useState<LiveFault | null>(null);
  const liveFaultId = useRef<string | null>(null);
  const tipShownAt = useRef(new Map<string, number>());
  const everPlacedRef = useRef(false);
  const floorPattern = useRef<FloorPattern | null>(null);
  const headPattern = useRef<HeadPattern | null>(null);
  const pattern = useRef<MovementPattern | null>(null);
  const diagCounting = useRef(false);
  const framing = framingFor(def);
  // FIX-01: where the phone goes for this exercise.
  const placement = placementFor(def, framing);
  const placeText = placementLines(placement, lang);
  // FIX-02 / FIX-04: lens, light and steadiness first (once per session), before the camera set-up.
  const [prep, setPrep] = useState(() => !prepDone());
  const prepRef = useRef(prep);
  prepRef.current = prep;
  // FIX-03: phone level. Counting waits for the level once (or for "continue" / no sensor); afterwards only a sustained
  // move pauses it (MoveWatch), so knocks do not interrupt the set.
  const [levelSkipped, setLevelSkipped] = useState(false);
  const [levelEver, setLevelEver] = useState(false);
  const [moved, setMoved] = useState(false);
  const level = useLevel(true, placement.pitchDeg, facing, () => {
    playSound("in");
    buzz();
  });
  const levelOk = (levelEver || levelSkipped || level.state === "no-sensor") && !moved;
  const levelOkRef = useRef(levelOk);
  levelOkRef.current = levelOk;
  const moveWatch = useRef(new MoveWatch());
  // FIX-02: picture quality (advice only, once a second).
  const [quality, setQuality] = useState<QualityReport | null>(null);
  const qualityRef = useRef<QualityReport | null>(null);
  const qualityAt = useRef(-Infinity);
  const qualityCanvas = useRef<HTMLCanvasElement | null>(null);
  // 25 Dec 2026 (switch asyncQuality, test accounts): the quality copy is made off the frame path.
  const qualitySampler = useRef<AsyncQualitySampler | null>(null);
  const asyncQualityRef = useRef(false);
  asyncQualityRef.current = !!engine?.switches.asyncQuality;
  useEffect(() => () => { qualitySampler.current?.stop(); qualitySampler.current = null; }, []);
  // FIX-08: tracking-loss episodes (one controller for all "can't see you" guidance).
  const guideCtl = useRef(new TrackingGuide({ briefMs: 6000, repeatAfterMs: 30000 }));
  const [lossLine, setLossLine] = useState<{ en: string; hi: string } | null>(null);
  // Stable full sensor view. The canvas and video always use the same projection.
  const fit = "contain";
  const cadence = useRef({start:0, frames:0, available:0, last:0, skipped:0});
  const lossLineRef = useRef<{ en: string; hi: string } | null>(null);
  const lastWhy = useRef<string | null>(null);
  // Wrong view (e.g. side-on for a front-view squat): one stable hint instead of a silent amber edge (view-hint.ts).
  const viewHint = useRef(new ViewHint());
  const [viewShow, setViewShow] = useState<"front" | "side" | null>(null);
  const viewShowRef = useRef<"front" | "side" | null>(null);
  const viewSayPending = useRef(false);
  // Forward lunge (experimental engine): "leave room for the step" set-up guidance, shown and said once per set.
  const roomHint = useRef(new RoomHint());
  /** The accepted count within the set after the last frame (success feedback only when it rises). */
  const acceptedCount = useRef(0);
  /** Alternating: "switch side" waiting for a free voice, and the side last asked for (said once per episode). */
  const switchPending = useRef<"left" | "right" | null>(null);
  const switchAsked = useRef<"left" | "right" | null>(null);
  // Start signal (start-gate.ts): counting starts after the "in place" instruction, with one sound and "Begin" on screen.
  const startGate = useRef(new StartGate());
  const [startStage, setStartStage] = useState<StartStage>("waiting");
  const [goAt, setGoAt] = useState<number | null>(null);
  /** When counting started (tracker clock); Infinity until the start signal, so nothing before it is saved. */
  const goT = useRef(Infinity);
  // The "put your foot down first" line is said at most once per set.
  const waitHoldSaid = useRef(false);
  // Kynex AI voice (upstream D-084): "pause" holds counting and the rest timer until "carry on".
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  useLayoutEffect(() => {
    const suspend = () => {
      interruptEvidence();
      loss.current.breakSequence();
      recent.current.interrupt();
      noPoseSince.current = null;
      guideCtl.current.suspend();
      lossLineRef.current = null;
      setLossLine(null);
      coach.current.clear();
      pattern.current?.reset();
      headPattern.current?.reset();
      floorPattern.current?.reset();
    };
    if (paused || phase === "rest") suspend();
    document.addEventListener("visibilitychange", suspend);
    return () => document.removeEventListener("visibilitychange", suspend);
  }, [paused, phase, interruptEvidence]);
  const globalSet = (r: number, s: number) => r * item.sets + s;

  // FIX-07: the same line is never spoken twice in a row within 1.5 s (e.g. a re-mount or two events for one moment).
  const lastSaid = useRef<{ text: string; at: number }>({ text: "", at: -Infinity });
  const say = useCallback((t: { en: string; hi: string }) => {
    const now = performance.now();
    if (lastSaid.current.text === t.en && now - lastSaid.current.at < 1500) return diagEvent("speech", { stage: "suppressed", text: t.en, reason: "duplicate" });
    lastSaid.current = { text: t.en, at: now };
    if (live.current.voiceOn) {
      speak(t, live.current.lang);
      diagEvent("speech", { stage: "delivered", text: t.en });
    } else diagEvent("speech", { stage: "suppressed", text: t.en, reason: "voice off" });
  }, []);

  // In-set voice lines (form cues, coach tips) go through one gate: never over a line still playing,
  // and at least VOICE_GAP_MS after the last one. A line that comes too soon is dropped (the text stays on screen).
  const lastSpokenAt = useRef(-Infinity);
  // `priority` (D-FB-1, experimental only): framing or tracking-loss guidance is not held back by the gap.
  const sayInSet = (text: LocalisedText, now: number, priority = false) => {
    if (lastSaid.current.text === text.en && now - lastSaid.current.at < 1500) return diagEvent("speech", { stage: "suppressed", text: text.en, reason: "duplicate" });
    const why = inSetGate({ voiceOn: live.current.voiceOn, speaking: live.current.voiceOn && isSpeaking(), now, lastSpokenAt: lastSpokenAt.current, priority });
    if (why) {
      diagEvent("speech", { stage: "suppressed", text: text.en, reason: why });
      return;
    }
    lastSpokenAt.current = now;
    lastSaid.current = { text: text.en, at: now };
    speak(text, live.current.lang);
    diagEvent("speech", { stage: "delivered", text: text.en });
  };

  const newTracker = useCallback(
    (side: Side | undefined) => {
      floorPattern.current = engine.choice === "experimental" ? new FloorPattern() : null;
      headPattern.current = engine.choice === "experimental" ? new HeadPattern() : null;
      pattern.current = engine.choice === "experimental" ? new MovementPattern() : null;
      tracker.current = new ExerciseTracker(def, {
        placement: true,
        // The engine type is the original package's; the live engine (experimental) also takes "head" framing.
        ...({ framing: framingFor(def) } as object),
        ...(side ? { side } : {}),
        // Start-only foot room (12 Dec 2026, experimental engine only): the feet must have room below them before the first start.
        ...(routed ? ({ startFootRoom: START_FOOT_ROOM } as object) : {}),
        // FIX-10: the clinician's range level (the experimental engine applies it; the original has no such option).
        ...(routed && rangeLevel ? ({ range: rangeLevel } as object) : {}),
        ...(def.kind !== "reps" ? { overrides: { hold: { targetSeconds: holdSeconds } } } : {}),
        // D-MR-1 attempt 2 (failed SR1): squat stepping rule only behind a test switch, experimental engine only.
        // (The options are typed by the Original engine, which has no plantedFeet.)
        // U3: test switches stay test-account only now that every patient runs this engine.
        ...(routed && allowResearch && def.id === "squat" && steppingTestSwitch() ? ({ overrides: { reps: { plantedFeet: STEPPING_TEST_LIMIT } } } as object) : {}),
        ...(phase2.squatOnset ? ({ squatOnset: true } as object) : {}),
        ...(routed ? trackerCameraOptions(engine.switches) : {}),
      });
      fullTolerance.current = (tracker.current as unknown as { repRule?: { full: number } | null }).repRule?.full ?? null;
      coach.current = makeCoach();
      setStart.current = NO_MARK;
      seenStart.current = NO_SEEN;
      notHeld.current = 0;
      acceptedCount.current = 0;
      switchPending.current = null;
      switchAsked.current = null;
      roomHint.current = new RoomHint();
    },
    [def, holdSeconds, phase2],
  );

  // Put the finished rounds together into one result.
  const finish = useCallback(
    async (requested: "done" | "stopped", sink?: (out: RunOutput) => void, peek = false) => {
      // peek (criteria 2026-12-23, addendum): the result so far, for the reload checkpoint. Ends nothing: the tracker,
      // recorder, voice and timeline carry on, and there is no video.
      if (finished.current) return;
      if (!peek) finished.current = true;
      const { episodes, seconds:lostSeconds } = loss.current.snapshot();
      if (!peek) {
        onTimelinePhase?.("transition");
        faceShadow.current?.stop();
      }
      const status = savedStatusOf(requested, windows.current);
      if (!peek) endedWell.current = status === "done";
      const running = tracker.current as unknown as { peek?: () => SessionResult } | null;
      const liveResult = peek && running?.peek ? { r: running.peek(), side: rounds[live.current.round] ?? null, goT: goT.current } : null;
      if (!peek && tracker.current) results.current.push({ r: tracker.current.finish(), side: rounds[live.current.round] ?? null, goT: goT.current });
      if (!peek) tracker.current = null;
      const sets = liveResult ? [...results.current, liveResult] : results.current;
      // Reps and holds done while the instruction was still playing are not part of the set (never shown or announced).
      // Each result is one set (a tracker per set): alternating exercises keep only the reps the counter accepted (not the
      // extra ones on a side that already had its share), so the saved result matches what was counted and announced.
      const counted = sets.map(({ r, side, goT }) => {
        const { kept, dropped } = acceptedRepsOf(def, afterStart(r.reps, goT), perSet);
        return {
        side,
        r: {
          ...r,
          reps: kept,
          holds: afterStart(r.holds, goT),
          faultCounts: faultCountsAfterStart(r.faultCounts, [...r.reps.filter((x) => x.endMs < goT), ...dropped]),
          ...((r as { uncertain?: { endMs: number }[] }).uncertain ? { uncertain: afterStart((r as unknown as { uncertain: { endMs: number }[] }).uncertain, goT) } : {}),
        },
        };
      });
      const setOf = (t: number) => windows.current.find((w) => t >= w.start - 200 && t <= w.end + 200)?.set ?? windows.current.at(-1)?.set ?? 1;
      const reps = counted.flatMap(({ r }) =>
        r.reps.map((x) => ({
          set: setOf(x.startMs),
          side: x.side,
          startMs: Math.max(0, Math.round(track.current.rel(x.startMs))),
          endMs: Math.max(0, Math.round(track.current.rel(x.endMs))),
          peak: Math.round(x.peak * 10) / 10,
          progress: Math.round(x.progress * 100) / 100,
          full: x.full,
          heldMs: Math.round(x.heldMs),
          ...(fullTolerance.current !== null ? { reached: x.progress >= fullTolerance.current } : {}),
          faults: x.faults,
          quality: Math.round(x.quality),
          // Phase 3 IN1/IN4: the experimental engine's per-rep analysis, saved for the clinician report (marked
          // experimental there). Original-engine reps have none, so nothing is added for them.
          ...savedAnalysis(x),
          // FIX-09 / FIX-11 / FIX-12 (experimental engine): classification and camera observations, saved for the report.
          ...savedObservations(x),
        })),
      );
      const holds = counted.flatMap(({ r }) =>
        r.holds.map((h) => ({
          set: setOf(h.startMs),
          side: h.side,
          startMs: Math.max(0, Math.round(track.current.rel(h.startMs))),
          endMs: Math.max(0, Math.round(track.current.rel(h.endMs))),
          seconds: h.seconds,
          completed: h.completed,
          best: Math.round(h.best * 10) / 10,
          faults: h.faults,
          quality: Math.round(h.quality),
        })),
      );
      // Approved recap (24 Dec 2026): each confirmed form fault in the counted part of each set, on the reps' clock.
      const formEvents = sets.flatMap(({ r, goT }) =>
        ((r as { faultEpisodes?: { faultId: string; side: "left" | "right" | null; startMs: number; endMs: number | null; joints: number[] }[] }).faultEpisodes ?? [])
          .filter((e) => (e.endMs ?? e.startMs) >= goT)
          .map((e) => ({
            fault: e.faultId,
            side: e.side,
            startMs: Math.max(0, Math.round(track.current.rel(Math.max(e.startMs, goT)))),
            endMs: Math.max(0, Math.round(track.current.rel(e.endMs ?? e.startMs))),
            joints: e.joints.filter((j) => j >= 0 && j <= 32).slice(0, 33),
          })),
      ).slice(0, 300);
      // Sprint 3 Day 4 (O-2): every measured movement with orientation, visibility and reliability, for the report data.
      // Only when the tracker ran with the measurementEpisodes test switch (off for everyone); nothing shown live.
      const measurement = savedMeasurement(sets as unknown as { r: ExperimentalSessionResult; goT: number }[], (t) => track.current.rel(t), setOf);
      const faultCounts: Record<string, number> = {};
      for (const { r } of counted) for (const [k, n] of Object.entries(r.faultCounts)) faultCounts[k] = (faultCounts[k] ?? 0) + n;
      // Best range across both sides: the one furthest toward the target.
      const goal = def.reps?.target ?? def.hold?.threshold ?? 0;
      const rest = def.reps?.rest ?? 0;
      const bests = counted.flatMap(({ r }) => Object.values(r.best)).filter((v): v is number => typeof v === "number");
      const best = bests.length ? (goal < rest ? Math.min(...bests) : Math.max(...bests)) : null;
      const qs = [...reps.map((r) => r.quality), ...holds.map((h) => h.quality)];
      // Fix 2.2 / FA2 (experimental engine; Original reps never carry `unassessed`): if a form check could not be assessed
      // in a counted rep, no form score is claimed (the report shows "–").
      const unassessed = (def.id === "squat" && def.view === "side") || counted.some(({ r }) => r.reps.some((x) => ((x as { unassessed?: string[] }).unassessed ?? []).length > 0));
      const vis = counted.map(({ r }) => r.visibleRatio);
      const recorded = peek ? null : await recorder.current.stop();
      // Stopped early: silence. Finished: let the last number and "Well done" play out (upstream).
      if (!peek && !endedWell.current) stopSpeaking();
      // Section 19: the patient's summary (completed reps include form deviations; partial and unconfirmed apart).
      const summary = summarise({
        kind: def.kind,
        target: setTargetOf(def, perSet) * item.sets * rounds.length,
        reps: counted.flatMap(({ r }) => r.reps as unknown as Parameters<typeof summarise>[0]["reps"]),
        uncertain: counted.reduce((n, { r }) => n + ((r as { uncertain?: unknown[] }).uncertain?.length ?? 0), 0) + discardedCount(sets),
        holds: holds.map((h) => ({ completed: h.completed, seconds: h.seconds })),
        trackingLosses: episodes,
        lostSeconds,
        visibleRatio: vis.length ? vis.reduce((a, b) => a + b, 0) / vis.length : null,
        faultText: (id) => def.faults.find((f) => f.id === id)?.message[live.current.lang] ?? id,
      });
      (sink ?? onFinish)({
        timelineOriginMs: track.current.t0 === null ? null : Math.round(performance.timeOrigin + track.current.t0),
        summary: { kind: def.kind, data: summary },
        result: {
          mode: "camera",
          status,
          setsDone: setsDoneOf(windows.current),
          repsFull: reps.filter((r) => r.full).length,
          repsPartial: reps.filter((r) => !r.full).length,
          holdsDone: holds.filter((h) => h.completed).length,
          best: best === null ? null : Math.round(best * 10) / 10,
          quality: qs.length && !unassessed ? Math.round(qs.reduce((a, b) => a + b, 0) / qs.length) : null,
          reps,
          holds,
          faultCounts,
          visibleRatio: vis.length ? Math.round((vis.reduce((a, b) => a + b, 0) / vis.length) * 100) / 100 : null,
          videoOnPhone: !!recorded,
          durationSeconds: Math.round((Date.now() - startedAt.current) / 1000),
          // The checkpoint never keeps the track (save-recovery.ts), so a peek does not encode it.
          track: peek ? null : track.current.encode(),
          ...(formEvents.length ? { formEvents } : {}),
          ...(measurement ? { measurement } : {}),
          capture: {
            engine: engine.choice,
            engineVersion: engine.version,
            appBuild: APP_BUILD,
            trackingLosses: episodes,
            lostSeconds: Math.round(lostSeconds * 10) / 10,
            cameraFallback: null,
            // Whole-rep identity check: discarded movements are counted here as a number only (no times, range or form).
            uncertainAttempts: sets.reduce((n, { r }) => n + ((r as { uncertain?: unknown[] }).uncertain?.length ?? 0), 0) + discardedCount(sets),
            // 26 Dec 2026 (owner: attempted, detected, range and tracking confidence kept apart): each unconfirmed movement.
            ...unconfirmedOf(sets.flatMap(({ r }) => (r as { uncertain?: UnconfirmedRep[] }).uncertain ?? []), (t) => track.current.rel(t)),
            // 27 Dec 2026: movements that started but never became an attempt (detected, not attempted).
            ...smallOf(sets.flatMap(({ r }) => (r as { small?: UnconfirmedRep[] }).small ?? []), (t) => track.current.rel(t)),
          },
        },
        // V1/V2: a camera restart leaves several segments; `blob` stays the first so older readers still play something.
        video: recorded ? { blob: recorded.segments[0]!.blob, outline: recorder.current.outline, mirrored: facing === "user", ...(recorded.segments.length > 1 ? { segments: recorded.segments } : {}), ...(track.current.t0 !== null && recorder.current.startedAt !== null ? { trackOffsetMs: Math.round(track.current.t0 - recorder.current.startedAt) } : {}) } : null,
      });
    },
    [def, facing, onFinish, rounds, engine, perSet, item.sets, onTimelinePhase],
  );

  // Reload safety (criteria 2026-12-23, addendum): after each accepted rep or hold, the result so far is checkpointed.
  const progressSoon = useRef<() => void>(() => {});
  progressSoon.current = () => {
    if (onProgress) setTimeout(() => void finish("stopped", onProgress, true), 0);
  };

  // Camera failed mid-exercise and the patient chose tapping: finish the camera's part first (counted reps with their
  // measurements, video pieces, motion track) and hand it over, so nothing already done is lost or redone.
  const toManual = useCallback(
    (error: string | null) => {
      if (!onManual) return;
      if (finished.current) return onManual(error, null);
      const { round: r, set: s } = live.current;
      const gs = globalSet(r, s);
      void finish("stopped", (out) => onManual(error, { out, ...carryPosition(out, gs, perSet, def.kind === "reps" && def.laterality === "alternating") }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onManual, finish, perSet, def],
  );

  // A set is done: rest, move to the next side, or finish.
  const endSet = useCallback(
    (now: number, early = false) => {
      const w = windows.current.at(-1);
      if (w) {
        w.end = now;
        if (early) w.early = true;
      }
      const { round: r, set: s } = live.current;
      const lastSet = s >= item.sets;
      const lastRound = r >= rounds.length - 1;
      // End set (test accounts' experimental engine): what was counted is kept; the set is not completed and nothing is added.
      if (early && lastSet && lastRound) {
        coach.current.clear();
        say(W("Exercise ended. What you did is saved.", "व्यायाम समाप्त। आपने जो किया वह सहेजा गया।"));
        void finish("stopped");
        return;
      }
      if (lastSet && lastRound) {
        // FIX-07: the set's last number is said here, once (the coach's queued number is not spoken after the set ends).
        say(withFinalCount(def.kind === "reps" ? W("Well done. Exercise complete.", "बहुत बढ़िया। व्यायाम पूरा।") : W("Hold complete. Well done.", "होल्ड पूरा। बहुत बढ़िया।"), def.kind, setTargetOf(def, perSet)));
        void finish("done");
        return;
      }
      // Every set ends its tracker: the rest is a planned pause, not a tracking gap. Fed to the same tracker it looked
      // like one, and the experimental engine then waited for a standing frame some people never reach (set 2 stuck on 0).
      if (tracker.current) {
        results.current.push({ r: tracker.current.finish(), side: rounds[r] ?? null, goT: goT.current });
        tracker.current = null;
      }
      const restS = item.restSeconds;
      restTimer.current.start(performance.now(), restS);
      setRestLeft(restS);
      setPhase("rest");
      // Nothing left over from the set (e.g. the last number) is said after "Set done".
      coach.current.clear();
      if (early) {
        say(W(`Set ended. Rest ${restS} seconds.`, `सेट समाप्त। ${restS} सेकंड आराम।`));
        return;
      }
      say(withFinalCount(
        lastSet
          ? W(`Set done. Rest ${restS} seconds. Then the ${SIDE_WORD[rounds[r + 1]!].en}.`, `सेट पूरा। ${restS} सेकंड आराम। फिर ${SIDE_LABEL[rounds[r + 1]!].hi}।`)
          : W(`Set done. Rest ${restS} seconds.`, `सेट पूरा। ${restS} सेकंड आराम।`),
        def.kind,
        setTargetOf(def, perSet),
      ));
    },
    [def, perSet, finish, item.restSeconds, item.sets, rounds, say],
  );

  const startNextSet = useCallback(() => {
    const { round: r, set: s } = live.current;
    const lastSet = s >= item.sets;
    const nr = lastSet ? r + 1 : r;
    const ns = lastSet ? 1 : s + 1;
    // A new tracker for every set (see endSet); counting in it starts from 0.
    newTracker(rounds[nr]);
    // A new side: show one rep of the guide again before counting.
    if (lastSet) setIntroKey((k) => k + 1);
    windows.current.push({ set: globalSet(nr, ns), side: rounds[nr] ?? null, start: performance.now(), end: 0 });
    setRound(nr);
    setSet(ns);
    setPhase("live");
    // Counting starts again from 1 in every set, so the coach must announce 1, 2, 3… again.
    coach.current.clear();
    // Every set and side has its own start signal (beep and "Begin"): nothing counts, and no hold time runs, before it.
    startGate.current = new StartGate();
    startGate.current.announce(performance.now());
    goT.current = Infinity;
    waitHoldSaid.current = false;
    setStartStage("announcing");
    say(lastSet ? W(`Now the ${SIDE_WORD[rounds[nr]!].en}. Start on the beep.`, `अब ${SIDE_LABEL[rounds[nr]!].hi}। बीप पर शुरू कीजिए।`) : W("Next set. Start on the beep.", "अगला सेट। बीप पर शुरू कीजिए।"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, item.sets, newTracker, rounds, say]);

  // The intro (and a re-watch) shows one rep, then the guide shrinks back into its corner.
  useEffect(() => {
    if (guide === "pip") return;
    const id = setTimeout(() => setGuide("pip"), oneRepMs);
    return () => clearTimeout(id);
  }, [guide, introKey, oneRepMs]);

  // Rest countdown: read from the clock (RestTimer), so screen redraws during the rest cannot hold it back.
  const startNextSetRef = useRef(startNextSet);
  startNextSetRef.current = startNextSet;
  const restLeftRef = useRef(restLeft);
  restLeftRef.current = restLeft;
  const restPausedAt = useRef<number | null>(null);
  useEffect(() => {
    if (phase !== "rest") return;
    // Kynex AI "pause" (upstream D-084): the rest holds; "carry on" restarts it from the seconds that were left.
    if (paused) {
      restPausedAt.current = restLeftRef.current;
      return;
    }
    if (restPausedAt.current !== null) {
      restTimer.current.start(performance.now(), restPausedAt.current);
      restPausedAt.current = null;
    }
    const id = setInterval(() => {
      const left = restTimer.current.left(performance.now());
      setRestLeft(left);
      if (left <= 0) {
        clearInterval(id);
        startNextSetRef.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, paused]);

  const onFrame = useCallback(
    (frame: PoseFrame | null, display?: PoseFrame | null, raw?: PoseFrame | null, timing?: FrameTiming) => {
      if (timing) timing.overlayPainted = false;
      const video = camera.videoRef.current;
      if (!video || finished.current) return;
      const now = performance.now();
      // Read-only observer. Any diagnostic failure is isolated from the existing camera and tracker.
      if (researchRef.current.enabled && timing) {
        try {
          if (now-lastResearchTracking.current>=500) { lastResearchTracking.current=now;setTrackingEvidence(timing.researchSubject); }
          const v = researchRef.current.view;
          const t = timing.capture ?? timing.t0;
          const ctx = [live.current.phase, live.current.round, live.current.set, pausedRef.current, v, timing.captureSource ?? "inference"].join("|");
          const accepted=!!raw&&timing.researchSubject?.accepted===true;
          analysisAccepted.current=accepted;
          if(ctx!==latestAnalysisContext.current||!Number.isFinite(t)||t<=latestAnalysisT.current||t-latestAnalysisT.current>250){latestAnalysisContext.current=ctx;setEvidence(null);setAnalysisSnapshot(null);}
          latestAnalysisT.current=t;
          const frames = (researchWindow.current ??= new SessionEvidenceWindow(2000)).add(ctx, def.id, t, video.videoWidth, video.videoHeight, accepted?timing.primaryObservation:null, accepted?raw:null);
          if (!raw || !timing.researchSubject?.accepted) {setEvidence(null);setAnalysisSnapshot(null);}
          else if (frames && analysisBudget.current.allowed(now)) {
            analysisBudget.current.complete(now,0);
            setAnalysisSnapshot({frames,view:v,context:ctx});
          }
        } catch { researchWindow.current?.reset(); analysisBudget.current.disable(); setEvidence(null);setAnalysisSnapshot(null); }
      }
      faceShadow.current?.tick(now, !!frame && [11, 12].every((i) => ((frame.image[i] as { presence?: number; visibility?: number } | undefined)?.presence ?? frame.image[i]?.visibility ?? 0) >= 0.5));
      let state: "good" | "fault" | "idle" = "idle";
      let faultJointsNow: number[] = [];
      let highlighted = false;
      let snapshotForFrame: TrackerSnapshot | null = null;
      let snapshotTracker: typeof tracker.current = null;
      // FIX-02: picture quality once a second from a 160 x 120 grey copy (advice only).
      if (asyncQualityRef.current) {
        (qualitySampler.current ??= new AsyncQualitySampler((q) => { qualityRef.current = q; setQuality(q); })).tick(now, video);
      } else if (now - qualityAt.current > 1000 && video.videoWidth) {
        qualityAt.current = now;
        let q: QualityReport | null = null;
        try { q = qualityOf(video, (qualityCanvas.current ??= document.createElement("canvas"))); }
        catch { /* An unavailable canvas must not interrupt pose delivery. */ }
        if (q || qualityRef.current) {
          qualityRef.current = q;
          setQuality(q);
        }
      }
      const tr = tracker.current;
      // Counting needs: the live set, the level (FIX-03), the guide in its corner and the preparation done (FIX-02/04).
      // A correction pop-up no longer pauses the set (FIX-14).
      const counting = !!tr && live.current.phase === "live" && levelOkRef.current && guideRef.current === "pip" && !prepRef.current && !pausedRef.current && !document.hidden;
      if (!frame || !counting) interruptEvidence();
      // Correction pictures only belong to the current, actively observed set.
      const entry = recent.current.stage(frame, counting && startGate.current.counting && def.faults.length > 0);
      const wasLost = loss.current.missing;
      loss.current.sample(now, counting && startGate.current.counting, !!frame);
      if (loss.current.missing !== wasLost) diagEvent("lost", loss.current.missing);
      // Independent diagnostic only. Never feed a guessed exercise into dosing or feedback.
      if (pattern.current) {
        const candidate = counting && startGate.current.counting ? frame : null;
        const observed = pattern.current.update(candidate);
        const floor = floorPattern.current?.update(candidate);
        if (floor) diagEvent("floor-pattern", { ...floor, prescribed: def.id });
        const head = headPattern.current?.update(candidate);
        if (head) diagEvent("head-pattern", { ...head, prescribed: def.id });
        if (observed) diagEvent("movement-pattern", { ...observed, prescribed: def.id });
      }
      if (frame) {
        if (noPoseSince.current !== null && coach.current instanceof RoutedCoach)
          coach.current.framingRestored("tracking");
        noPoseSince.current = null;
        track.current.add(frame);
        recorder.current.mark(frame.image);
        // Keep a small picture of the camera every ~100 ms for the correction pop-up (the last 2 s only).
        if (entry && video.videoWidth && now - lastPicture.current >= PICTURE_EVERY_MS) {
          lastPicture.current = now;
          const height = Math.round(PICTURE_WIDTH / (frame.aspect || 16 / 9));
          if (typeof createImageBitmap === "function" && Number.isFinite(height) && height > 0 && height <= 960)
            recent.current.capture(entry, () => createImageBitmap(video, { resizeWidth: PICTURE_WIDTH, resizeHeight: height }));
        }
        if (counting !== diagCounting.current) {
          diagCounting.current = counting;
          diagEvent("counting", counting);
        }
        if (tr && counting) {
          const events = tr.update(frame);
          // Snapshot is a derived read of the tracker, not a live mutable object.
          const s = tr.snapshot();
          snapshotForFrame = s;
          snapshotTracker = tr;
          // Nothing counts before the start signal (reps then are neither counted nor announced).
          const inSet = () => (startGate.current.counting ? setCountOf(def, s, setStart.current, perSet) : 0);
          // The one accepted-rep signal for this frame: the counter, the success sound, the spoken number and the saved
          // result all follow it (rep-feedback.ts).
          const counted = inSet();
          const fb = repFeedback(def, acceptedCount.current, counted, s, setStart.current, perSet, events.flatMap((e) => (e.type === "rep" ? [e.rep.side ?? null] : [])));
          acceptedCount.current = counted;
          if (fb.accepted) {
            diagEvent("accepted", counted);
            progressSoon.current();
            switchAsked.current = null;
          }
          if (fb.switchTo && fb.switchTo !== switchAsked.current) {
            switchAsked.current = fb.switchTo;
            switchPending.current = fb.switchTo;
            diagEvent("switch-side", fb.switchTo);
            const t = SWITCH_TEXT[fb.switchTo][live.current.lang];
            tipShownAt.current.set(t, now);
            setTip({ text: t, at: now });
          }
          // Step-room guidance (lunge candidate): the person is in place but the step would take the feet out of view.
          const room = framingText ? roomIssueOf(events) : null;
          if (room && framingText) {
            roomHint.current.offer(framingText(room as unknown as FramingIssue), now);
            diagEvent("step-room", room.edges.join("+"));
          }
          if (s.status === "active") roomHint.current.clear();
          if (framingText) {
            for (const e of events as { type: string; ok?: boolean; issue?: FramingIssue | null }[]) {
              if ((e.type === "placement" && !e.ok && e.issue) || (e.type === "framing" && e.issue)) diagEvent("framing", `${e.issue!.edges.join("+")}:${e.issue!.missing.join(",")}`);
            }
          }
          // FIX-08: out-of-place and out-of-view guidance comes only from the tracking guide below (one episode, one line);
          // the coach keeps counts, corrections and milestones. The first "in place" line and the start signal come from the
          // start gate below, not from the coach (its "Begin." came while reps were already counting).
          const wasPlaced = everPlacedRef.current;
          const beforeStart = !startGate.current.counting;
          coach.current.hear(
            // Before the start signal a hold is not part of the set: no "foot down" or "hold complete" line for it.
            events.filter((e) => !(e.type === "placement" || (e as { type: string }).type === "framing" || (e.type === "visibility" && !e.ok) || (beforeStart && (e.type === "hold-broken" || e.type === "hold-complete")))),
            now,
            inSet,
            def.faults,
          );
          // Upstream D-056 (synchronised 12 Dec 2026): both coaches hand a counted rep's number over through takeCount(),
          // and it is said at once in Fola, cutting short whatever is playing. The number comes from inSet(), i.e. the
          // accepted count (rep-feedback.ts), so screen, sound and voice still agree. The set's last number is not said
          // here: endSet says it once with the closing line (FIX-07, withFinalCount).
          const spokenN = coach.current.takeCount();
          if (spokenN !== null && live.current.voiceOn && !(def.kind === "reps" && spokenN >= setTargetOf(def, perSet))) {
            speakCount(spokenN, live.current.lang);
            diagEvent("speech", { stage: "spoken", kind: "count", text: String(spokenN) });
          }
          const L = live.current.lang;
          for (const e of events) {
            // Each meaning has its own sound; words only come after the rep (see VoiceCoach).
            // With the voice on, the spoken number is the rep sound; the beep is only for voice off.
            const sound = VoiceCoach.soundFor(e);
            // No placement chime (the start signal is the sound that means "go"); no rep sounds before the start signal; a
            // success sound only with an accepted rep or hold (not an extra rep on a finished side).
            if (sound && !(sound === "rep" && live.current.voiceOn) && !(e.type === "placement" && (wasPlaced || e.ok)) && !(beforeStart && (e.type === "rep" || e.type === "partial" || e.type === "hold-broken")) && !(isSuccessSound(sound) && !fb.success)) playSound(sound);
            // D-FB-1 (experimental): no correction while the person is out of place.
            if (e.type === "fault" && coach.current instanceof RoutedCoach && coach.current.heldForFraming) {
              diagEvent("speech", { stage: "suppressed", kind: "tip", text: e.fault.cue.en, reason: "correction: out of place" });
            } else if (e.type === "fault") {
              // FIX-14: a compact pop-up with the person's own last moment, zoomed on the body region involved. At most one
              // at a time, the same correction at most once per set (again only after 30 s), any pop-up at most every 15 s.
              const key = `${live.current.set}:${e.fault.id}`;
              const last = faultShown.current.get(key);
              if (!popupOn.current && (last === undefined || now - last > 30000) && now - lastPopupAt.current >= 15000 && recent.current.length >= 3) {
                faultShown.current.set(key, now);
                lastPopupAt.current = now;
                const sides: Side[] = e.side ? [e.side] : ["left", "right"];
                const joints = [...new Set(sides.flatMap((sd) => e.fault.uses?.(sd) ?? []))];
                popupOn.current = true;
                setPopup({ cue: e.fault.cue[L], joints: joints.length ? joints : focus, frames: recent.current.retainReview() });
                diagEvent("correction", e.fault.id);
              }
            }
            if (e.type === "placement" || e.type === "rep" || e.type === "partial") diagEvent(e.type, e.type === "placement" ? e.ok : e.rep.full);
            // Phase 3: per-rep analysis (experimental engine) and wrong-arm movements, for replay and review (diagnostics only).
            // (Events are typed by the Original engine; the experimental fields are read without changing its types.)
            const x = e as unknown as { type: string; reason?: string; rep?: { index: number; side: string | null; startMs: number; endMs: number; analysis?: object; classification?: string } };
            if ((x.type === "rep" || x.type === "partial") && x.rep?.analysis) diagEvent("rep-analysis", { index: x.rep.index, side: x.rep.side, start: x.rep.startMs, end: x.rep.endMs, classification: x.rep.classification, ...x.rep.analysis });
            if (x.type === "uncertain") diagEvent("uncertain", { reason: x.reason, start: x.rep?.startMs, end: x.rep?.endMs });
            // 29 Dec 2026 whole-rep identity check: a movement during which the patient was not confirmed throughout is
            // discarded by the engine with no measurement. One calm line on screen (no sound, no Fola clip yet), at most
            // once every 10 s so repeated interruptions don't nag; nothing before the start signal.
            if (x.type === "discarded") {
              const d = e as unknown as { startMs: number; endMs: number };
              diagEvent("discarded", { reason: x.reason, start: d.startMs, end: d.endMs });
              if (!beforeStart && now - lastDiscardTip.current >= 10000) {
                lastDiscardTip.current = now;
                setTip({ text: discardedTip(L), at: now, technique: true });
              }
            }
            if (x.type === "wrong-side") diagEvent("wrong-side", x);
            if (e.type === "placement" && e.ok && !everPlacedRef.current) {
              everPlacedRef.current = true;
              setEverPlaced(true);
              if (startGate.current.placed(now)) {
                setStartStage("announcing");
                say(START_TEXT.inPlace);
                diagEvent("start", "announcing");
              }
              // After the first placement, tracking-loss guidance uses the normal (shorter) silent tolerance.
              guideCtl.current = new TrackingGuide();
            }
            // On screen: the same one line the voice says after a rep, never tips during it.
            let text: string | null = null;
            if (e.type === "partial") {
              const hold = isHoldPartial(e.cue);
              if (hold && !beforeStart) notHeld.current++;
              // FIX-09: a partial is about range or hold, not form (form no longer un-counts a rep).
              text = partialTip(hold, L);
            } else if (e.type === "hold-broken" && !beforeStart) {
              text = L === "en" ? "Foot down: the timer starts again." : "पैर नीचे: टाइमर फिर से शुरू।";
            }
            if (text && now - (tipShownAt.current.get(text) ?? -Infinity) >= 2000) {
              tipShownAt.current.set(text, now);
              setTip({ text, at: now, technique: true });
            }
          }
          diagTrack(s.status, s.progress, s.reps.total);
          const why = (s as { notCounting?: string | null }).notCounting;
          if (why !== lastWhy.current) {
            lastWhy.current = why ?? null;
            diagEvent("not-counting", why ?? null);
          }
          const vh = viewHint.current.update(why ?? null, now);
          if (vh.show !== viewShowRef.current) {
            viewShowRef.current = vh.show;
            setViewShow(vh.show);
          }
          // Said once per episode; if another line is playing it waits (while the hint is still shown) instead of being lost.
          if (vh.speak) viewSayPending.current = true;
          if (!vh.show) viewSayPending.current = false;
          else if (viewSayPending.current && !(live.current.voiceOn && isSpeaking())) {
            viewSayPending.current = false;
            sayInSet(VIEW_HINT_TEXT[vh.show], now, true);
          }
          const roomSay = roomHint.current.take(live.current.voiceOn && isSpeaking());
          if (roomSay) sayInSet(roomSay, now, true);
          if (switchPending.current && !(live.current.voiceOn && isSpeaking())) {
            sayInSet(SWITCH_TEXT[switchPending.current], now, true);
            switchPending.current = null;
          }
          const gate = startGate.current.update(now, live.current.voiceOn && isSpeaking(), live.current.voiceOn, s.placed, def.kind !== "reps" && holdInProgress(s));
          if (gate === "wait-hold" && !waitHoldSaid.current && def.kind !== "reps") {
            waitHoldSaid.current = true;
            const t = WAIT_HOLD_TEXT[def.kind];
            sayInSet(t, now, true);
            tipShownAt.current.set(t[L], now);
            setTip({ text: t[L], at: now });
            diagEvent("start", "wait-hold");
          }
          if (gate === "go") {
            // Counting starts from here: anything done before the signal is not part of the set.
            setStart.current = markOf(s);
            seenStart.current = seenMarkOf(s as unknown as Parameters<typeof seenMarkOf>[0]);
            notHeld.current = 0;
            acceptedCount.current = 0;
            coach.current.clear();
            if (soundSettings().on) playSound("in");
            else say(START_TEXT.begin);
            setStartStage("counting");
            setGoAt(now);
            goT.current = now;
            diagEvent("start", "go");
          }
          {
            // Experimental engine: only the fault's own joints turn red, the rest stays green. Original engine: whole-colour.
            const perJoint = "faultJoints" in s;
            const hl = highlight.current.update(now, perJoint && startGate.current.counting ? liveFaults(s as unknown as Parameters<typeof liveFaults>[0]) : []);
            highlighted = true;
            faultJointsNow = hl.joints;
            if ((hl.fault?.id ?? null) !== liveFaultId.current) { liveFaultId.current = hl.fault?.id ?? null; setLiveFault(hl.fault); }
            state = !perJoint && s.activeFaults.length ? "fault" : hl.fault || s.status === "active" || s.status === "holding" ? "good" : "idle";
          }
          if (inSet() >= setTargetOf(def, perSet)) {
            setSnap(s);
            endSet(now);
          } else if (now - lastUi.current > 100) {
            lastUi.current = now;
            setSnap(s);
            setSeen(true);
          }
        }
      } else if (counting) {
        noPoseSince.current ??= now;
        if (now - noPoseSince.current > 1500) setSeen(false);
      }
      // Setup guidance remains available before the start signal, but never during pauses.
      if (counting) {
        const sn = snapshotForFrame as (TrackerSnapshot & { framing?: FramingIssue | null }) | null;
        const ok = !!frame && !!sn && sn.placed && sn.status !== "not-visible";
        const cause = ok ? null : lossCause({ framesArriving: true, person: !!frame, dark: !!qualityRef.current?.dark, outOfFrame: !!frame && !!sn && !sn.placed, lowConfidence: !!frame && sn?.status === "not-visible" });
        const edges = (sn?.framing?.edges ?? []) as ("top" | "bottom" | "left" | "right")[];
        const u = guideCtl.current.update({ ok, cause, edges }, now);
        if (u.say) {
          sayInSet(u.say, now, true);
          diagEvent("guidance", { state: u.state, cause: u.cause, text: u.say.en });
        }
        const showLine = routed ? currentLossLine(u.state, u.cause, edges, lossLineRef.current) : u.state === "persistent" && u.cause ? u.say ?? lossLineRef.current : null;
        if (showLine !== lossLineRef.current) {
          lossLineRef.current = showLine;
          setLossLine(showLine);
        }
      }
      const cue = counting ? coach.current.take(now, live.current.voiceOn && isSpeaking()) : null;
      // Camera sprint D (experimental coach only): a rep count is not held back by the voice gap (reps 2-4 s apart lost every
      // other number). It is still never said over a playing line, and the coach drops it if it waited too long.
      if (cue) sayInSet(cue.text, now, inSetPriority(cue, coach.current instanceof RoutedCoach));
      if (!highlighted && liveFaultId.current !== null) { highlight.current.reset(); liveFaultId.current = null; setLiveFault(null); }
      if (canvas.current) {
        // Drawn: the display pose when the engine has one (fix 2.1); everything above evaluates `frame` only.
        // FIX-05: no framing box; the edge glow shows the state.
        const drawAt = performance.now();
        const { source, fresh, frame: drawing } = previewPose(frame, display, timing, drawAt, routed);

        // Never let a lagging drawing follow the live preview for half a second.
        // Scoring above is intentionally untouched; only the preview is withheld.
        overlayLifetime.current.mark(source, !!drawing);
        const painted = drawPose(canvas.current, video, drawing, { mirror: facing === "user", focus, state, faultJoints: timing?.drawnJoint ? faultJointsNow.map(timing.drawnJoint) : faultJointsNow, raw: fresh ? raw : null, observedOnly: routed, fit, ...(researchRef.current.enabled ? {researchNative:fresh ? timing?.primaryObservation ?? null : null} : {}) });
        if (timing) timing.overlayPainted = painted;
        if (diagOn && routed && timing) {
          const end = performance.now();
          const stats = overlayPerformance.current.sample(source, end, timing.inferMs);
          const c = cadence.current;
          if (!c.start) c.start = end;
          c.frames++;
          if (fresh && frame && raw) c.available++;
          const presented = timing.presented;
          if (presented && c.last) c.skipped += Math.max(0,presented-c.last-1);
          c.last = presented ?? 0;
          if (stats) {
            setOverlayStats(stats);
            diagEvent("preview-window",{...stats, fps:1000*c.frames/Math.max(1,end-c.start),
              eligible:c.available, skippedPresented:c.skipped});
            cadence.current={start:end, frames:0, available:0, last:c.last, skipped:0};
          }
        }
      }
    },
    // `camera` is created just below; only its stable video ref is read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, endSet, facing, perSet, routed],
  );
  // Switch limbSwapGuard: only where left and right matter (one-sided or alternating exercises).
  const focus = [...new Set(def.required("left").concat(def.required("right")))];
  const camera = useCamera(onFrame, engine, def.laterality === "bilateral" ? [] : SWAP_GROUPS, focus, phase2.adaptiveMeasurement, researchOn, framing === "head" ? "head-shoulders" : "torso", def.id);

  // V1/V3: an automatic camera restart (useCamera C2) keeps the video (a new segment on the new stream) and is written
  // into the session timeline as a disconnection and a recovery.
  const recovery = useRef(new RecoveryFollower());
  useEffect(() => {
    if (recovery.current.reconnects(camera.reconnects) && !finished.current) onTimelineEvent?.(CAMERA_DISCONNECTED);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.reconnects]);
  useEffect(() => {
    if (!recovery.current.stream() || finished.current) return;
    const stream = camera.videoRef.current?.srcObject;
    recorder.current.resume(stream instanceof MediaStream ? stream : null);
    onTimelineEvent?.(CAMERA_RECONNECTED);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.streamEpoch]);

  // Start: camera on, recording, first set.
  useEffect(() => {
    newTracker(rounds[0]);
    windows.current = [{ set: 1, side: rounds[0] ?? null, start: performance.now(), end: 0 }];
    let active = true;
    void camera.start(facing).then(() => {
      if (!active || finished.current) return;
      const stream = camera.videoRef.current?.srcObject;
      recorder.current.start(stream instanceof MediaStream && stream.active ? stream : null);
      // U3: face-shadow diagnostics (a second model in a worker) stay test-account only.
      if (faceShadowWanted(def.id, routed && !!allowResearch)) {
        const v = camera.videoRef.current;
        faceShadow.current = new FaceShadow({
          base: location.origin,
          transport: () => {
            const w = new Worker(`${location.origin}/regional/regional.worker.js`);
            return { post: (m, tr) => w.postMessage(m, tr ?? []), onMessage: (cb) => { w.onmessage = (e) => cb(e.data); }, onFailure: (cb) => { w.onerror = (e) => { e.preventDefault(); cb(e.message || "face worker failed"); }; }, terminate: () => w.terminate() };
          },
          grab: async () => (v && v.videoWidth ? createImageBitmap(v, { resizeWidth: Math.min(640, v.videoWidth), resizeHeight: Math.round((Math.min(640, v.videoWidth) * v.videoHeight) / v.videoWidth) }) : null),
          record: diagEvent,
        });
      }
    });
    say(
      rounds[0]
        ? W(`Start with the ${SIDE_WORD[rounds[0]].en}. Get into position.`, rounds[0] === "left" ? "बाएँ हिस्से से शुरू कीजिए। स्थिति में आइए।" : "दाएँ हिस्से से शुरू कीजिए। स्थिति में आइए।")
        : W("Get into position.", "अपनी स्थिति में आइए।"),
    );
    return () => {
      active = false;
      faceShadow.current?.stop();
      faceShadow.current = null;
      recorder.current.discard();
      camera.stop();
      recent.current.clear();
      if (!endedWell.current) stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishRef = useRef(finish);
  finishRef.current = finish;

  // What Kynex AI can do while the camera is up.
  useEffect(
    () =>
      onExerciseVoice((action) => {
        if (action === "pause") setPaused(true);
        else if (action === "resume") setPaused(false);
        else if (action === "skip_rest") {
          if (live.current.phase !== "rest") return false;
          setPaused(false);
          restTimer.current.skip(performance.now());
          setRestLeft(0);
        } else if (action === "stop") void finishRef.current("stopped");
        return true;
      }),
    [],
  );

  // The phone's Back gesture during an exercise = Stop, so what was done is saved
  // (on 23 Nov a Back gesture lost a back-extension attempt).
  useEffect(() => {
    // One extra history entry per exercise. It is left in place afterwards (popping it here
    // would race with a quick re-mount); a later Back on it simply does nothing.
    if (!(history.state as { kynexRun?: boolean } | null)?.kynexRun) history.pushState({ kynexRun: true }, "");
    const onBack = () => {
      if (!(history.state as { kynexRun?: boolean } | null)?.kynexRun) void finishRef.current("stopped");
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  // Keep the screen awake (the phone locked mid-exercise on 23 Nov). The browser drops the
  // lock whenever the page is hidden, so ask again when it comes back.
  useEffect(() => {
    if (camera.status !== "running" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    let pending = false;
    const ask = () => {
      if (!active || pending || (lock && !lock.released) || document.visibilityState !== "visible") return;
      pending = true;
      void navigator.wakeLock.request("screen").then((l) => {
        if (!active || document.visibilityState !== "visible") void l.release().catch(() => {});
        else lock = l;
      }, () => {}).finally(() => { pending = false; });
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, [camera.status]);

  // FIX-03: level once to start (one sound + vibration, from useLevel); afterwards only a sustained move pauses
  // counting (MoveWatch: > 20 deg for 1.5 s), and it carries on by itself once the phone is back.
  useEffect(() => {
    if (level.state === "aligned" && !levelEver) {
      setLevelEver(true);
      moveWatch.current.reset(level.reading);
    }
  }, [level, levelEver]);
  useEffect(() => {
    if (!levelEver || phase !== "live") return;
    const e = moveWatch.current.update(level.reading, performance.now());
    if (e === "moved") {
      setMoved(true);
      stopSpeaking();
      say(W("Your phone has moved. Stand it back up.", "आपका फ़ोन हिल गया है। उसे फिर से खड़ा कीजिए।"));
    } else if (e === "settled") {
      setMoved(false);
      say(W("Good. Carrying on.", "बहुत बढ़िया, आगे जारी रखते हैं।"));
    }
  }, [level, levelEver, phase, say]);

  const s = snap;
  const count = s && startStage === "counting" ? Math.max(0, setCountOf(def, s, setStart.current, perSet)) : 0;
  const target = setTargetOf(def, perSet);
  const seenText = def.kind === "reps" ? seenLine(s as unknown as Parameters<typeof seenLine>[0], seenStart.current, startStage === "counting", lang, notHeld.current) : null;
  const showTip = tip && performance.now() - tip.at < 3500 ? tip.text : null;
  const side = rounds[round];
  const placed = s?.placed ?? false;
  // Fix 2.2: the experimental engine says why the person is not in place.
  const framingIssue = (s as { framing?: FramingIssue | null } | null)?.framing ?? null;
  const framingHint = framingText && framingIssue ? framingText(framingIssue)[lang] : undefined;
  // No hold time before the start signal (phone test, 11 Dec 2026: the balance timer ran before the beep).
  const shownHold = shownHoldSeconds(s, startStage === "counting");
  const holdLeft = Math.max(0, holdSeconds - Math.floor(shownHold));
  const holdFrac = Math.min(1, shownHold / holdSeconds);
  const points = keyPoints(def, lang, holdSeconds);
  // D-FB-2 (experimental): where to stand, named by the landmarks this exercise counts with.
  if (routed && points.length) points[0] = framingInstruction(def, framing)[lang];
  const running = camera.status === "running";
  const inSetup = running && phase === "live" && guide === "pip" && !prep && !moved && (!placed || !levelOk);
  // FIX-05: neutral while preparing, amber when the person (or phone) must move, a subtle green only when tracking
  // requirements are met (placed, seen, level) and the engine reports nothing stopping the count.
  const notCounting = (s as { notCounting?: string | null } | null)?.notCounting ?? null;
  const glow: "none" | "ready" | "attention" =
    !running || phase !== "live" || guide !== "pip" || prep
      ? "none"
      : moved || (everPlaced && (!placed || !seen || !!lossLine || (!!notCounting && s?.status !== "calibrating")))
        ? "attention"
        : placed && seen && levelOk && !notCounting
          ? "ready"
          : "none";
  const timelinePhase: Phase = paused ? "paused" : phase === "rest" ? "rest" : !running || prep || guide !== "pip" || startStage !== "counting" ? "setup" : !placed || !seen || !levelOk || moved ? "tracking-unavailable" : "exercise";
  const interruption = timelinePhase !== "tracking-unavailable" ? null :
    moved ? "Camera moved" : !levelOk ? "Camera tilt" : !seen ? "Pose unavailable" : "Position outside exercise framing";
  const previousReason = useRef<string|null>(null);
  useLayoutEffect(() => {
    if (!finished.current && interruption && interruption !== previousReason.current)
      onTimelineEvent?.(interruption);
    previousReason.current = interruption;
  }, [interruption,onTimelineEvent]);
  useLayoutEffect(() => { if (!finished.current) onTimelinePhase?.(timelinePhase); }, [timelinePhase,onTimelinePhase]);
  const roomLine = phase === "live" ? roomHint.current.shown(performance.now()) : null;
  const hint = moved ? null : lossLine ? lossLine[lang] : roomLine ? roomLine[lang] : startStage === "announcing" && placed ? START_TEXT.getReady[lang] : viewShow ? VIEW_HINT_TEXT[viewShow][lang] : everPlaced && !placed ? framingHint ?? (lang === "en" ? "Step back into view" : "वापस दिखने की जगह आइए") : null;
  const sideCount =
    def.kind === "reps" && def.laterality === "alternating" && s
      ? `${lang === "en" ? "L" : "बायाँ"} ${Math.min(perSet, s.reps.fullLeft - setStart.current.left)} · ${lang === "en" ? "R" : "दायाँ"} ${Math.min(perSet, s.reps.fullRight - setStart.current.right)}`
      : null;
  const qualityLine = quality ? qualityAdvice(quality)?.[lang] ?? null : null;
  const aiShown = running && ((placed && levelOk && phase === "live") || phase === "rest");

  return (
    <main data-engine={engine.choice} data-fit={fit} className="fixed inset-0 z-20 overflow-hidden bg-black text-white">

      <video ref={camera.videoRef} className={`absolute inset-0 size-full object-contain ${facing === "user" ? "-scale-x-100" : ""}`} playsInline muted aria-label="Camera preview" />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
      <EdgeGlow state={glow} />
      {/* Compact header: name and set on the left, the one rep counter (or hold timer) in the middle. */}
      <div className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/60 to-transparent px-3 pb-6" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <div className="relative flex items-start justify-between gap-2">
          <div className="min-w-0 max-w-[34%]">
            <p className="truncate text-xs text-white/80">{def.name[lang]}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {side && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand-900">{SIDE_LABEL[side][lang]}</span>}
              {item.sets > 1 && <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold">{lang === "en" ? `Set ${set}/${item.sets}` : `सेट ${set}/${item.sets}`}</span>}
            </div>
          </div>
          <div className="absolute left-1/2 top-0 -translate-x-1/2">
            {def.kind === "reps" ? (
              <RepCounter count={count} target={target} sub={sideCount} seen={seenText} lang={lang} />
            ) : (
              // Hold timer: as big as the rep count, in its own colour, counting down with a ring that empties.
              <div className="relative size-24" role="timer" aria-label={lang === "en" ? `${holdLeft} seconds left` : `${holdLeft} सेकंड बाकी`}>
                <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden>
                  <circle cx="60" cy="60" r="52" fill="rgba(11,36,51,0.6)" stroke="rgba(255,255,255,0.2)" strokeWidth="10" />
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#ffc23d" strokeWidth="10" strokeLinecap="round" strokeDasharray="326.7" strokeDashoffset={326.7 * holdFrac} />
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center leading-none">
                  <div>
                    <p className="text-4xl font-extrabold tabular-nums text-[#ffc23d]">{holdLeft}</p>
                    <p className="text-[10px] font-semibold text-white/80">{lang === "en" ? "seconds" : "सेकंड"}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="w-[34%] text-right">
            {researchIntelligence && !researchOn && <span className="text-xs">Original fallback</span>}
            {/* Opt-in diagnostics (test accounts, ?camdiag=1): saves this page's camera runs as a file on the phone only. */}
            {allowResearch && diagOn && <button type="button" className="mb-1 rounded-lg bg-black/75 px-2 py-1 text-[10px] text-white" data-testid="diag-save" onClick={() => void diagDownload(def.id)}>Save camera diagnostics</button>}
            {diagOn && researchOn && <div className="rounded-lg bg-black/75 p-1.5 text-[10px]" data-testid="session-research">
              <p>Camera intelligence</p>
              {overlayStats && <p data-testid="overlay-latency">Preview processing p95: {overlayStats.age} ms · inference: {overlayStats.inference} ms{overlayStats.stale > 0 ? ` · ${overlayStats.stale}/${overlayStats.samples} old frames withheld` : ""}</p>}
              {trackingEvidence && <p>{trackingEvidence.candidates} pose(s) · {trackingEvidence.accepted ? "selected" : "withheld"} · {trackingEvidence.reason}</p>}
              <select aria-label="Requested analysis view" className="max-w-full bg-black text-white" value={researchView} onChange={e => { researchWindow.current?.reset(); setEvidence(null); setAnalysisSnapshot(null); setResearchView(e.target.value as ResearchView); }}>
                <option value="unknown">View unknown</option><option value="front">Front</option><option value="side">Side</option>
              </select>
              <p>{evidence ? `${evidence.observed}/33 native points · ${evidence.view==="unknown"?"view withheld":evidence.view}` : "Awaiting evidence"}</p>
              {evidence?.confidence.rows.map(row => <p key={row.channel}>{row.channel}: {row.grade}</p>)}
              <p className="text-white/75">Diagnostic estimates only</p>
              <p className="text-white/75" data-testid="app-build">Build {APP_BUILD}</p>
            </div>}
          </div>
        </div>
        {/* One concise directional hint at a time (amber), under the counter. */}
        {hint && glow === "attention" && (
          <p role="status" className="mx-auto mt-2 w-fit max-w-[90%] rounded-full bg-[#ffb347] px-3 py-1 text-center text-sm font-semibold text-brand-900" data-testid="hint">
            {hint}
          </p>
        )}
        {!hint && placed && s?.status === "calibrating" && <p className="mx-auto mt-2 w-fit rounded-full bg-black/50 px-3 py-1 text-sm">{lang === "en" ? "Hold still…" : "स्थिर रहिए…"}</p>}
      </div>
      {/* One short line at a time, in a slim strip above the controls. */}
      {liveFault && !popup && <p role="status" className="absolute inset-x-6 bottom-24 z-20 mx-auto w-fit max-w-md truncate rounded-full bg-[#b42323]/95 px-4 py-2 text-center text-sm font-semibold text-white" data-testid="live-correction">{liveFault.cue[lang]}</p>}
      {showTip && !popup && !liveFault && <p role="status" className="absolute inset-x-6 bottom-24 z-20 mx-auto w-fit max-w-md truncate rounded-full bg-accent-500/95 px-4 py-2 text-center text-sm font-semibold">{showTip}</p>}
      {popup && (
        <CorrectionPopup
          frames={popup.frames}
          joints={popup.joints}
          cue={popup.cue}
          mirror={facing === "user"}
          lang={lang}
          onDone={() => {
            popupOn.current = false;
            recent.current.releaseReview();
            setPopup(null);
          }}
        />
      )}
      {running && phase === "live" && guide === "pip" && prep && (
        <PrepCard
          lang={lang}
          onReady={() => {
            markPrepDone();
            setPrep(false);
          }}
        />
      )}
      {inSetup && (
        <SetupSheet
          lang={lang}
          place={placeText}
          level={level}
          levelSkipped={levelSkipped}
          onSkipLevel={() => setLevelSkipped(true)}
          framingOk={placed}
          framingHint={framingHint}
          qualityAdvice={qualityLine}
          details={points.slice(1)}
          again={everPlaced}
        />
      )}
      {moved && phase === "live" && <PhoneMoved lang={lang} />}
      {goAt !== null && phase === "live" && <GoSignal key={goAt} lang={lang} />}
      {camera.status === "loading" && <p className="absolute inset-0 grid place-items-center text-white/80">{lang === "en" ? "Starting camera…" : "कैमरा शुरू हो रहा है…"}</p>}
      {camera.error && (
        <div className="absolute inset-0 z-30 grid place-items-center p-6 text-center">
          <div>
            <p className="font-medium">{camera.errorCode ? cameraErrorText(camera.errorCode, lang) : camera.error}</p>
            {onManual && (
              <button type="button" onClick={() => toManual(camera.error)} className="mt-3 rounded-xl bg-white px-4 py-2 font-semibold text-brand-900">
                {lang === "en" ? "Count by tapping instead" : "इसके बजाय टैप करके गिनें"}
              </button>
            )}
          </div>
        </div>
      )}
      {phase === "rest" && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-brand-900/85 text-center">
          <div>
            <p className="text-lg">{lang === "en" ? "Rest" : "आराम"}</p>
            <p className="text-7xl font-bold tabular-nums">{restLeft}</p>
            <button type="button" onClick={() => { restTimer.current.skip(performance.now()); setRestLeft(0); }} className="mt-4 rounded-xl bg-white/15 px-4 py-2 font-medium">
              {lang === "en" ? "Skip rest" : "आराम छोड़ें"}
            </button>
          </div>
        </div>
      )}
      <GuideWindow exerciseId={def.id} lang={lang} mode={guide} onOpen={() => setGuide("big")} onClose={() => setGuide("pip")} side={side} />
      {/* Kynex AI (upstream D-084) is on the camera screen once the patient is in place and during rest, never while lining up.
          Its voice actions (pause, carry on, skip rest, stop) are handled by onExerciseVoice above. */}
      {aiShown && (
        <KynexAI compact lang={lang} line={paused ? (lang === "en" ? 'Paused. Say "carry on" when you are ready.' : 'रुका हुआ है। तैयार हों तो "आगे बढ़ो" कहिए।') : null} />
      )}
      {paused && (
        <button type="button" className="absolute inset-x-0 top-1/3 z-40 mx-auto w-fit rounded-full bg-black/70 px-5 py-3 font-semibold" onClick={() => setPaused(false)}>
          {lang === "en" ? "Paused · tap to carry on" : "रुका हुआ · आगे बढ़ने के लिए टैप करें"}
        </button>
      )}
      {/* FIX-06: compact floating controls (no bar taking a slice of the camera), clear of the safe areas. */}
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-center justify-between gap-2 px-3 [&>*]:pointer-events-auto ${aiShown ? "pr-20" : ""}`} style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <button type="button" onClick={() => setVoiceOn(!voiceOn)} aria-pressed={voiceOn} className="rounded-full border border-white/15 bg-black/55 px-3 py-2 text-sm font-medium">
          {voiceOn ? (lang === "en" ? "🔊 Voice on" : "🔊 आवाज़ चालू") : lang === "en" ? "🔇 Voice off" : "🔇 आवाज़ बंद"}
        </button>
        {guide !== "pip" && (
          <button type="button" onClick={() => setGuide("pip")} className="rounded-full bg-white px-5 py-2.5 font-semibold text-brand-900">
            {guide === "intro" ? (lang === "en" ? "Skip ›" : "छोड़ें ›") : lang === "en" ? "Back to me ↘" : "वापस मुझ पर ↘"}
          </button>
        )}
        {/* End set (workstream 2, 12 Dec 2026): test accounts' experimental engine only, while a set is being counted. */}
        {routed && phase === "live" && startStage === "counting" && (
          <button type="button" onClick={() => { diagEvent("end-set", null); endSet(performance.now(), true); }} className="rounded-full border border-white/30 bg-black/55 px-4 py-2.5 font-semibold">
            {lang === "en" ? "End set" : "सेट समाप्त"}
          </button>
        )}
        <button type="button" onClick={() => void finish("stopped")} className="rounded-full bg-bad px-5 py-2.5 font-semibold">
          {lang === "en" ? "Stop" : "रोकें"}
        </button>
      </div>
    </main>
  );
}

type Corner = "tl" | "tr" | "bl" | "br";
// FIX-06: the guide sits top right by default (beside the head, not over the feet), clear of the counter and controls.
const CORNER_CLS: Record<Corner, string> = { tl: "left-3 top-28", tr: "right-3 top-28", bl: "left-3 bottom-20", br: "right-3 bottom-20" };

/**
 * The 3D guide over the camera picture. "intro" / "big": full screen, one rep with a label.
 * "pip": a small window like the other person in a FaceTime call; drag it to any corner (it snaps),
 * tap it to watch one rep full screen again.
 */
function GuideWindow({ exerciseId, lang, mode, onOpen, onClose, side }: { exerciseId: string; lang: Lang; mode: "intro" | "pip" | "big"; onOpen: () => void; onClose: () => void; side?: Side }) {
  const [corner, setCorner] = useState<Corner>("br");
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const small = mode === "pip";
  const sideWord = side ? (side === "left" ? (lang === "en" ? " · left side" : " · बायाँ") : lang === "en" ? " · right side" : " · दायाँ") : "";
  return (
    <div
      ref={box}
      className={
        small
          ? `absolute z-[25] aspect-[3/4] w-[min(17vw,18vh)] max-w-[180px] touch-none select-none overflow-hidden rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,.55)] ring-2 ring-white/85 md:w-[14%] ${drag ? "" : `transition-all duration-300 ${CORNER_CLS[corner]}`}`
          : "absolute inset-0 z-30 flex flex-col bg-brand-900"
      }
      style={small && drag ? { left: drag.x, top: drag.y } : undefined}
      role={small ? "button" : undefined}
      aria-label={small ? (lang === "en" ? "Watch the exercise again" : "व्यायाम फिर से देखें") : undefined}
      onPointerDown={(e) => {
        if (!small) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const st = start.current;
        const el = box.current;
        const parent = el?.parentElement;
        if (!small || !st || !el || !parent) return;
        if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 8) return;
        st.moved = true;
        const p = parent.getBoundingClientRect();
        setDrag({ x: e.clientX - p.left - el.offsetWidth / 2, y: e.clientY - p.top - el.offsetHeight / 2 });
      }}
      onPointerUp={(e) => {
        const st = start.current;
        start.current = null;
        if (!small || !st) return;
        if (!st.moved) return onOpen();
        const p = box.current?.parentElement?.getBoundingClientRect();
        if (p) setCorner(`${e.clientY - p.top < p.height / 2 ? "t" : "b"}${e.clientX - p.left < p.width / 2 ? "l" : "r"}` as Corner);
        setDrag(null);
      }}
    >
      {!small && (
        <p className="px-4 pb-1 pt-4 text-sm font-semibold text-[#FFB15C]">
          {mode === "intro" ? (lang === "en" ? "Watch first · one rep" : "पहले देखिए · एक बार") : lang === "en" ? "How to do it · one rep" : "कैसे करें · एक बार"}
          {sideWord}
        </p>
      )}
      <ExerciseDemo exerciseId={exerciseId} lang={lang} fill compact={small} dark className={small ? "h-full !rounded-none" : "min-h-0 flex-1 !rounded-none"} />
      {small && <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-black/60 text-xs text-white">⤢</span>}
      {!small && (
        <button type="button" onClick={onClose} className="absolute right-3 top-3 flex min-h-11 items-center gap-2 rounded-full bg-black/60 px-4 text-sm font-semibold text-white">
          {lang === "en" ? "Counting paused · Back to me" : "गिनती रुकी है · वापस मुझ पर"}
        </button>
      )}
    </div>
  );
}

/** FIX-02: picture-quality indicators from a 160 x 120 grey copy of the camera picture (advice only). */
function qualityOf(video: HTMLVideoElement, c: HTMLCanvasElement): QualityReport | null {
  if (c.width !== QUALITY_W) c.width = QUALITY_W;
  if (c.height !== QUALITY_H) c.height = QUALITY_H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, QUALITY_W, QUALITY_H);
  const d = ctx.getImageData(0, 0, QUALITY_W, QUALITY_H).data;
  return assessQuality(greyOf(d, QUALITY_W, QUALITY_H), QUALITY_W, QUALITY_H);
}

/** The phone tipped or slid mid-session: counting pauses until it stands upright again. */
/** The start signal on screen, shown with the start sound; fades by itself (static with reduced motion). */
function GoSignal({ lang }: { lang: Lang }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(false), 1500);
    return () => window.clearTimeout(id);
  }, []);
  if (!on) return null;
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status" aria-live="assertive" data-testid="go-signal">
      <p className="rounded-3xl bg-[#16a34a]/90 px-10 py-5 text-5xl font-extrabold text-white shadow-2xl motion-safe:animate-pulse">{START_TEXT.go[lang]}</p>
    </div>
  );
}

function PhoneMoved({ lang }: { lang: Lang }) {
  const en = lang === "en";
  return (
    <div className="absolute inset-0 grid place-items-center bg-black/60 p-5" role="alert">
      <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-center text-ink">
        <p className="text-xs font-bold uppercase tracking-wide text-[#b45309]">{en ? "Paused" : "रुका हुआ"}</p>
        <p className="mt-1 text-xl font-bold">{en ? "Your phone has moved" : "आपका फ़ोन हिल गया है"}</p>
        <p className="mt-1 text-sm text-ink-soft">{en ? "Stand it upright again. We'll carry on by ourselves." : "उसे फिर से सीधा खड़ा कीजिए। हम अपने-आप आगे बढ़ेंगे।"}</p>
      </div>
    </div>
  );
}

/* ================================================================ manual */

/** Counting by tapping (or a timer for holds): exercises shown by video, and when the camera isn't used. */
function ManualRun({ def, item, facing, lang, voiceOn, setVoiceOn, onFinish, onProgress, cameraFallback, carry = null, encourage = false, onTimelinePhase, onTimelineEvent }: Props) {
  const rounds = roundsOf(def, item);
  const perSet = def.kind === "reps" ? (item.reps ?? def.dose.reps ?? 10) : 1;
  const holdSeconds = item.holdSeconds ?? def.dose.holdSeconds ?? 20;
  const totalSets = item.sets * rounds.length;
  // A mid-exercise camera failure: carry on from the camera's set and count (criteria 2026-12-23 manual fallback).
  const [setNo, setSetNo] = useState(() => Math.min(totalSets, Math.max(1, carry?.setNo ?? 1)));
  const [count, setCount] = useState(() => (carry && carry.setNo <= totalSets ? carry.count : 0));
  const [reps, setReps] = useState(0);
  const [holds, setHolds] = useState(0);
  const [holdLeft, setHoldLeft] = useState<number | null>(null);
  const [restLeft, setRestLeft] = useState<number | null>(null);
  const started = useRef(Date.now());
  const say = (t: { en: string; hi: string } | string) => voiceOn && speak(t, lang);
  const side = rounds[Math.floor((setNo - 1) / item.sets)];
  const video = !!getVideoExercise(def.id);
  // Once counting starts, the video carries on without its voice so the count can be heard.
  const [counting, setCounting] = useState(false);
  // "Pause" by voice (Kynex AI) holds the rest and hold timers until "carry on".
  const [paused, setPaused] = useState(false);

  const manualFinished=useRef(false);
  const manualPhase: Phase = paused ? "paused" : restLeft !== null ? "rest" : !counting ? "setup" : "exercise";
  useLayoutEffect(() => { if(!manualFinished.current) onTimelinePhase?.(manualPhase); },[manualPhase,onTimelinePhase]);
  const outFor = (status: "done" | "stopped", r: number, h: number, sets: number): RunOutput => {
    const durationSeconds = Math.round((Date.now() - started.current) / 1000);
    const manualOut: RunOutput = {
      result: {
        mode: "manual",
        status,
        setsDone: Math.max(0, sets),
        repsFull: r,
        repsPartial: 0,
        holdsDone: h,
        best: null,
        quality: null,
        reps: [],
        holds: [],
        faultCounts: {},
        visibleRatio: null,
        videoOnPhone: false,
        durationSeconds,
        track: null,
        capture: { engine: null, engineVersion: null, appBuild: APP_BUILD, trackingLosses: null, lostSeconds: null, cameraFallback: cameraFallback ?? null },
      },
      video: null,
    };
    return carry ? mergeCarry(carry, { status, repsTapped: r, holdsTapped: h, setsDone: Math.max(0, sets), durationSeconds, cameraFallback: cameraFallback ?? null, alternating: def.kind === "reps" && def.laterality === "alternating" }, manualOut) : manualOut;
  };
  const done = (status: "done" | "stopped", r = reps, h = holds, sets = setNo - (status === "done" ? 0 : 1)) => {
    if(manualFinished.current) return;
    manualFinished.current=true;
    onTimelinePhase?.("transition");
    onFinish(outFor(status, r, h, sets));
  };
  // Reload safety: the result so far after each tap or timed hold (criteria 2026-12-23, addendum rule 13).
  const progress = (r: number, h: number) => { if (!manualFinished.current) onProgress?.(outFor("stopped", r, h, setNo - 1)); };

  const clipFor = (l: Line) => hasClips(l, lang);
  const setComplete = (r: number, h: number) => {
    // Tap counting sees no form, so no praise about form: "Set done." and the rest line only.
    const final = setNo >= totalSets;
    const { lines } = setEndLines(
      { verdict: "unchecked", good: 0, perSet, final, totalSets, allPerfect: false, restSeconds: item.restSeconds, done: W("Well done. Exercise complete.", "बहुत बढ़िया। व्यायाम पूरा।") },
      clipFor,
    );
    for (const line of lines) say(line);
    if (final) return done("done", r, h, totalSets);
    setRestLeft(item.restSeconds);
  };

  useEffect(() => {
    if (restLeft === null || paused) return;
    if (restLeft <= 0) {
      setRestLeft(null);
      setSetNo((n) => n + 1);
      setCount(0);
      say(W("Next set. Begin.", "अगला सेट। शुरू कीजिए।"));
      return;
    }
    const id = setTimeout(() => setRestLeft((v) => (v ?? 1) - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restLeft, paused]);

  useEffect(() => {
    if (holdLeft === null || paused) return;
    if (holdLeft <= 0) {
      onTimelineEvent?.(`Manual hold completed, set ${setNo}`);
      setHoldLeft(null);
      setHolds((h) => h + 1);
      progress(reps, holds + 1);
      setComplete(reps, holds + 1);
      return;
    }
    if (holdLeft <= 3 && voiceOn) speakCount(holdLeft, lang);
    const id = setTimeout(() => setHoldLeft((v) => (v ?? 1) - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdLeft, paused]);

  const tap = () => {
    if (restLeft !== null || paused || count >= perSet) return;
    const c = count + 1;
    onTimelinePhase?.("exercise");
    onTimelineEvent?.(`Manual rep ${c}, set ${setNo}`);
    setCounting(true);
    setCount(c);
    setReps((r) => r + 1);
    progress(reps + 1, holds);
    if (voiceOn) {
      const [first, ...after] = countLines(c, perSet, clipFor);
      speakNow(first!, lang);
      const push = encouragement({ n: c, perSet, encourage, clean: true, previousFlawed: false, saidBetter: true }, clipFor);
      for (const line of push ? [...after, push] : after) speak(line, lang);
    }
    if (c >= perSet) setComplete(reps + 1, holds);
  };
  const startHold = () => {
    onTimelinePhase?.("exercise");
    onTimelineEvent?.(`Manual hold started, set ${setNo}`);
    setCounting(true);
    setHoldLeft(holdSeconds);
    say(W(`Hold for ${holdSeconds} seconds.`, `${holdSeconds} सेकंड रोकिए।`));
  };

  // What Kynex AI can do here (video exercises have its button on screen).
  const doneRef = useRef(done);
  doneRef.current = done;
  const restingRef = useRef(false);
  restingRef.current = restLeft !== null;
  useEffect(
    () =>
      onExerciseVoice((action) => {
        if (action === "pause") setPaused(true);
        else if (action === "resume") setPaused(false);
        else if (action === "skip_rest") {
          if (!restingRef.current) return false;
          setPaused(false);
          setRestLeft(0);
        } else if (action === "stop") doneRef.current("stopped");
        return true;
      }),
    [],
  );

  if (video) {
    const detail = [side ? SIDE_LABEL[side][lang] : null, item.sets > 1 ? (lang === "en" ? `Set ${((setNo - 1) % item.sets) + 1} of ${item.sets}` : `सेट ${((setNo - 1) % item.sets) + 1} / ${item.sets}`) : null].filter(Boolean).join(" · ");
    return (
      <VideoStage
        exerciseId={def.id}
        name={def.name[lang]}
        detail={detail}
        lang={lang}
        facing={facing}
        voiceOn={voiceOn}
        setVoiceOn={setVoiceOn}
        isReps={def.kind === "reps"}
        count={count}
        perSet={perSet}
        holdSeconds={holdSeconds}
        holdLeft={holdLeft}
        restLeft={restLeft}
        restSeconds={item.restSeconds}
        counting={counting}
        paused={paused}
        onResume={() => setPaused(false)}
        onTap={tap}
        onStartHold={startHold}
        onSkipRest={() => setRestLeft(0)}
        onStop={() => done("stopped")}
      />
    );
  }

  return (
    <main className="fixed inset-0 z-20 flex flex-col screen-dark">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
        <p className="text-white/80">{def.name[lang]}</p>
        <div className="flex flex-wrap justify-center gap-1.5">
          {side && <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-brand-900">{SIDE_LABEL[side][lang]}</span>}
          {item.sets > 1 && (
            <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              {lang === "en" ? `Set ${((setNo - 1) % item.sets) + 1} of ${item.sets}` : `सेट ${((setNo - 1) % item.sets) + 1} / ${item.sets}`}
            </span>
          )}
        </div>
        {restLeft !== null ? (
          <div>
            <p className="text-lg">{lang === "en" ? "Rest" : "आराम"}</p>
            <p className="text-7xl font-bold tabular-nums">{restLeft}</p>
            <button type="button" onClick={() => setRestLeft(0)} className="mt-4 rounded-xl bg-white/15 px-4 py-2 font-medium">
              {lang === "en" ? "Skip rest" : "आराम छोड़ें"}
            </button>
          </div>
        ) : def.kind === "reps" ? (
          <>
            <p className="text-7xl font-bold tabular-nums">
              {count}
              <span className="text-3xl text-white/60"> / {perSet}</span>
            </p>
            <button type="button" onClick={tap} className="size-44 shrink-0 rounded-full bg-accent-500 text-3xl font-bold shadow-lg active:scale-95">
              +1
            </button>
            <p className="text-sm text-white/70">{lang === "en" ? "Tap once after each rep." : "हर बार करने के बाद एक बार टैप कीजिए।"}</p>
          </>
        ) : holdLeft !== null ? (
          <p className="text-8xl font-bold tabular-nums">{holdLeft}</p>
        ) : (
          <button type="button" onClick={startHold} className="size-44 shrink-0 rounded-full bg-accent-500 text-2xl font-bold shadow-lg">
            {lang === "en" ? `Start ${holdSeconds} s hold` : `${holdSeconds} सेकंड शुरू`}
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 p-4">
        <button type="button" onClick={() => setVoiceOn(!voiceOn)} className="rounded-2xl bg-white/[.08] border border-white/10 px-4 py-3 text-sm font-medium">
          {voiceOn ? (lang === "en" ? "Voice on" : "आवाज़ चालू") : lang === "en" ? "Voice off" : "आवाज़ बंद"}
        </button>
        <button type="button" onClick={() => done("stopped")} className="rounded-xl bg-bad px-6 py-3 font-semibold">
          {lang === "en" ? "Stop" : "रोकें"}
        </button>
      </div>
    </main>
  );
}
