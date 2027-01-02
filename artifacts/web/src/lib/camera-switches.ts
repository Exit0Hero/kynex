/**
 * Camera feature switches (development only). The experimental engine's camera changes used to share one on/off flag,
 * so a phone A/B result could not be attributed to any single change. Each change now has its own switch.
 *
 * Defaults reproduce the behaviour before this file existed, exactly:
 * - Original engine: every switch off except measurement smoothing (the original pipeline). Overrides are ignored.
 * - Experimental engine: the same bundle as before (two-person detection, subject continuity, outlier rejection,
 *   measurement and display smoothing, camera-frame scheduling, worker allowed). Capture timestamps stay off.
 *
 * Overrides: test accounts on the experimental engine only, localStorage "kynex-camera-switches" = a JSON object with
 * any of the keys below, e.g. {"twoPersonDetection": false}. Unknown keys and non-boolean values are ignored.
 * Real patients use the same engine with fixed defaults. They cannot receive test overrides.
 */
export interface CameraSwitches {
  /** SubjectContinuity: withhold frames that are not spatially continuous with the tracked person. */
  subjectContinuity: boolean;
  /** Ask the model for up to two people (needed to notice a second person). Off = one person (patient default since 26 Dec 2026). */
  twoPersonDetection: boolean;
  /** PoseIntegrity: mark isolated, extreme limb distortions as not observed (never moves a joint). */
  outlierRejection: boolean;
  /** PoseSmoother on the landmarks used for counting and form checks. Off = raw coordinates (same visibility gating). */
  measurementSmoothing: boolean;
  /** DisplaySmoother for the drawn skeleton only. */
  displaySmoothing: boolean;
  /** Run the model once per new camera frame (requestVideoFrameCallback) instead of on every screen refresh. */
  cameraFrameScheduling: boolean;
  /** Allow the pose model in a Web Worker. The device test switch "kynex-pose-worker" = "on" is still required. */
  workerInference: boolean;
  /** Use the camera's capture time as the frame clock where the browser gives one (implemented in a separate change). */
  captureTimestamps: boolean;
  /**
   * With two-person detection and subject continuity on: when a second person appears, keep the spatially continuous
   * subject instead of withholding the frame (subject-continuity.ts, multiple: "continuity"). Enabled in the patient engine.
   */
  continuitySelection: boolean;
  /**
   * Re-estimate each rep's peak from its unsmoothed metric when the rep closes (TrackerOptions.peakRefinement):
   * full/partial and reported depth without the measurement smoother's flattening. Counting itself unchanged. On by
   * default since 20 Dec 2026 (every patient).
   */
  repPeakRefinement: boolean;
  /**
   * Left/right limb label swap guard (lib/motion-experimental limb-swap.ts): a limb group whose labels the model
   * exchanged is marked not observed for that frame. One-sided and alternating exercises only. Off by default.
   */
  limbSwapGuard: boolean;
  /**
   * Joint jump guard (lib/motion-experimental joint-jump.ts): a limb joint that leaves its own recent motion by more
   * than 0.25 torso lengths in one frame is marked not observed until it returns (at most 1 s). Off by default.
   */
  jointJumpGuard: boolean;
  /**
   * Measurement-side continuity (TrackerOptions.sideContinuity): both-sided exercises measured on the near side keep
   * one side, change it only on a clear, persistent visibility difference, and never during a rep. Off by default.
   */
  measurementSideContinuity: boolean;
  /**
   * Phase 3 (P3.1): adaptive joint-jump guard (JointJumpGuard({ adaptive: true }); implies a guard) plus tracker
   * bridging of the joints it marks suspect (TrackerOptions.suspectGraceMs). Off by default.
   * NOT FOR REAL USE YET: better than jointJumpGuard on synthetic data, but on real development video at irregular
   * ~17 fps it flagged 33-69% of frames (bench/results/2026-12-10-live). Research switch only.
   */
  jointJumpAdaptive: boolean;
  /**
   * Phase 3 (P3.4/P3.5): live secondary verification. MediaPipe stays authoritative; an independent model (its own Web
   * Worker, loaded once) checks the primary when the adaptive orchestrator asks (joint-jump flags, sustained low
   * confidence, optional audit) and can only veto a joint (not observed) or confirm it (releases a jump-guard hold).
   * Needs at least one model switch below and the files from `pnpm --filter ./artifacts/web secondary-assets`.
   */
  secondaryVerification: boolean;
  /** MoveNet SinglePose Lightning as a secondary model (192 px, ~25 ms on a desktop CPU). */
  secondaryLightning: boolean;
  /** MoveNet SinglePose Thunder as a secondary model (256 px, ~4x Lightning's cost). */
  secondaryThunder: boolean;
  /** Low-rate audit verification (every 10 s) even without a trigger. */
  secondaryAudit: boolean;
  /**
   * Phase 4 (P4.8): secondary budgets relative to this device's own primary baseline (primary cost and frame gap may
   * not degrade by more than 25%, secondary <= 10% of wall time, hard ceilings 120 / 160 ms) instead of the fixed
   * 45 / 100 ms limits that switch verification off on slower devices. Off by default.
   */
  secondaryRelativeBudgets: boolean;
  /**
   * Phase 4 (P4.3): leave-one-out subject matching in secondary arbitration (3 of 4 torso anchors incl. a shoulder and a
   * hip), so a misplaced shoulder or hip can be disputed instead of making the whole check "no subject". Off by default.
   */
  secondaryRobustIdentity: boolean;
  /**
   * Phase 5 (P5.1): time-aware joint-jump guard whose holds are decided by the live secondary model (strict geometric
   * release; a MoveNet confirmation of the held position releases it). Needs secondaryVerification + a model switch;
   * preloads the model. Off by default.
   */
  jointJumpSecondaryAssisted: boolean;
  /**
   * 24 Dec 2026 skeleton-stability sprint: display-only stabiliser (limb label continuity, spike gate, stretch limit)
   * before the display smoother. Drawing only; counting, measurements and coaching never see it. Off: attempt 1 failed
   * two frozen gates (docs/camera-evidence/2026-12-24_skeleton-stability-criteria.md). Test accounts may turn it on for
   * the phone side-by-side.
   */
  displayStabiliser: boolean;
  /**
   * 24 Dec 2026, skeleton-stability attempt 3: display-only hip-anchored leg identity (display-leg-identity.ts), without
   * the spike gate or stretch limit. Off until fresh validation recordings pass the frozen criteria. Takes the place of
   * displayStabiliser when both are on.
   */
  displayLegIdentity: boolean;
  /**
   * 24 Dec 2026 performance sprint: ask the camera for at least 30 frames a second (auto exposure may otherwise lengthen
   * the exposure to 50 ms, which caps it at 20). Falls back to the normal request if the camera refuses. Test only.
   */
  cameraFps30: boolean;
  /** 25 Dec 2026 (docs/camera-evidence/2026-12-25_quality-check-stall-criteria.md): the once-a-second picture-quality
   * copy is shrunk asynchronously off the frame path instead of a synchronous full-frame GPU read-back. Advice only. */
  asyncQuality: boolean;
  /** 25 Dec 2026 (72837eb, docs/camera-evidence/2026-12-25_subject-audit.md): stricter re-acquisition of the person after a
   * loss (provisional recovery, abrupt size-break quarantine). Its reserved-replay release gate failed, and on real clips it
   * mostly refused the only person in view (2026-12-25_hardened-reacquisition-impact.md). Owner decision 25 Dec 2026: off
   * for every account; research only, switched on explicitly on a test device (?camhr=1). */
  hardenedReacquisition: boolean;
  /** 25 Dec 2026 (docs/camera-evidence/2026-12-25_eager-frame-criteria.md): on the main-thread path the next camera callback
   * is registered before the model runs, so a picture that arrived during the run is analysed straight after instead of
   * waiting for the following one. Test only (?camef=1). */
  eagerFrames: boolean;
  /** 25 Dec 2026 (docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md): NanoDet-Plus person detector in a processor
   * worker decides, frame by frame, whether the cheaper one-person model is safe (hybrid-gate.ts). It never chooses the
   * patient. Main-thread path with two-person detection only; needs `pnpm detector-assets`. Test only (?camhy=1). */
  hybridDetector: boolean;
  /** 27 Dec 2026 (bench/results/2026-12-27-calf-reference/RESULT-attempt3.md): calf raises' range and hold measured from the
   * steadiest standing stretch before each raise (TrackerOptions.repLocalReference "steadiest"); counting unchanged.
   * Test only (?camcr=1) until the owner's phone check. */
  calfStandingReference: boolean;
  /** 28 Dec 2026 (bench/results/2026-12-28-gap-sweep/RESULT-reacquired-reference-attempt2.md): after a re-acquisition, an
   * exercise with a standing reference takes its previous reference again once the person reads it for 300 ms, instead of
   * always needing a fresh 1.5 s still capture (TrackerOptions.reacquiredReference). Test only (?camrr=1). */
  reacquiredReference: boolean;
  /** 28 Dec 2026 (D-FORM-2, bench/results/2026-12-28-form-sweep/CRITERIA-side-mode-unassessed.md): a squat rep judged
   * side-on lists the front checks it never ran (knees in, side lean) as not assessed, so no form score is shown for it
   * (TrackerOptions.sideModeUnassessed). Reporting only. Test only (?camsu=1). */
  sideModeUnassessed: boolean;
  /** 28 Dec 2026 (H13, bench/results/2026-12-28-limb-swap-restore/): one-sided and alternating exercises put a brief
   * left/right label swap by the model back the right way round, and mark an unclear one as not seen
   * (LimbSwapGuard restore mode). Test only (?camlr=1). */
  limbSwapRestore: boolean;
  /** 29 Dec 2026 (bench/results/2026-12-29-whole-rep/): a rep counts only if the patient was confirmed for the whole of it
   * (no missing frame, no person-guard doubt or re-acquisition during it); otherwise it is recorded as uncertain and not
   * counted (TrackerOptions.wholeRepIdentity). On for test accounts (owner, 29 Dec); off for patients; ?camwr=0/1 overrides. */
  wholeRepIdentity: boolean;
  /** Lunge counted at any camera angle, with one foot clearly ahead (TrackerOptions.lungeAnyView). Off for everyone; ?camlu=1. */
  lungeAnyView: boolean;
  /** A marching step needs one standing leg (TrackerOptions.marchOneLeg). Off for everyone; ?cammo=1. */
  marchOneLeg: boolean;
  /** Refuse a repetition of another movement (TrackerOptions.rightMovement). Test accounts only; ?camrm=1. */
  rightMovement: boolean;
  /** The same question for the other exercises (TrackerOptions.exerciseIdentity). Test accounts only; ?camei=1. */
  exerciseIdentity: boolean;
  /** Sprint 2 candidate A, attempt 2 (30 Dec 2026): start-zone identity anchor, sideways distance; no model, nothing
   * stored. Suspends measuring when the measured body moves sideways from the start spot beyond the exercise's limit.
   * Off everywhere, test accounts included; test link only (?camia=1). Never on for patients without approval. */
  identityAnchor: boolean;
  /** Sprint 3 Day 4 (31 Dec 2026, bench/results/2026-12-31-sprint3-day4/): the tracker measures every movement (counted or
   * not) with camera orientation, joint visibility and confidence, and the saved result carries them for the report
   * (TrackerOptions.measurementEpisodes). SIMULATED only. Off everywhere, test accounts included; test link only
   * (?camme=1). Never on for patients without approval. No live screen change. */
  measurementEpisodes: boolean;
}

export const SWITCH_KEYS = [
  "subjectContinuity",
  "twoPersonDetection",
  "outlierRejection",
  "measurementSmoothing",
  "displaySmoothing",
  "cameraFrameScheduling",
  "workerInference",
  "captureTimestamps",
  "continuitySelection",
  "repPeakRefinement",
  "limbSwapGuard",
  "jointJumpGuard",
  "measurementSideContinuity",
  "jointJumpAdaptive",
  "secondaryVerification",
  "secondaryLightning",
  "secondaryThunder",
  "secondaryAudit",
  "secondaryRelativeBudgets",
  "secondaryRobustIdentity",
  "jointJumpSecondaryAssisted",
  "displayStabiliser",
  "displayLegIdentity",
  "cameraFps30",
  "asyncQuality",
  "hardenedReacquisition",
  "eagerFrames",
  "hybridDetector",
  "calfStandingReference",
  "reacquiredReference",
  "sideModeUnassessed",
  "limbSwapRestore",
  "wholeRepIdentity",
  "lungeAnyView",
  "marchOneLeg",
  "rightMovement",
  "exerciseIdentity",
  "identityAnchor",
  "measurementEpisodes",
] as const satisfies readonly (keyof CameraSwitches)[];

export const ORIGINAL_SWITCHES: Readonly<CameraSwitches> = Object.freeze({
  subjectContinuity: false,
  twoPersonDetection: false,
  outlierRejection: false,
  measurementSmoothing: true,
  displaySmoothing: false,
  cameraFrameScheduling: false,
  workerInference: false,
  captureTimestamps: false,
  continuitySelection: false,
  repPeakRefinement: false,
  limbSwapGuard: false,
  jointJumpGuard: false,
  measurementSideContinuity: false,
  jointJumpAdaptive: false,
  secondaryVerification: false,
  secondaryLightning: false,
  secondaryThunder: false,
  secondaryAudit: false,
  secondaryRelativeBudgets: false,
  secondaryRobustIdentity: false,
  jointJumpSecondaryAssisted: false,
  displayStabiliser: false,
  displayLegIdentity: false,
  cameraFps30: false,
  asyncQuality: false,
  hardenedReacquisition: false,
  eagerFrames: false,
  hybridDetector: false,
  calfStandingReference: false,
  reacquiredReference: false,
  sideModeUnassessed: false,
  limbSwapRestore: false,
  wholeRepIdentity: false,
  lungeAnyView: false,
  marchOneLeg: false,
  rightMovement: false,
  exerciseIdentity: false,
  identityAnchor: false,
  measurementEpisodes: false,
});

export const EXPERIMENTAL_SWITCHES: Readonly<CameraSwitches> = Object.freeze({
  subjectContinuity: true,
  // 26 Dec 2026 (owner-approved; docs/camera-evidence/2026-12-25_skeleton-jitter-root-cause-criteria.md): one-person
  // mode for every patient. Two-person mode stopped MediaPipe following the body and smoothing it: on the owner's phone
  // the skeleton was 7x shakier still and 4x while moving, and 23 ms slower per frame. Counting unchanged (full-length
  // clips 28/36 both). Trade-off accepted by the owner: no instant check for a person walking past (identity remains an
  // open safety blocker). The identity guard stays on (SubjectContinuity, multiple "withhold"). Test accounts: ?cam1p=0.
  twoPersonDetection: false,
  outlierRejection: true,
  measurementSmoothing: true,
  displaySmoothing: true,
  cameraFrameScheduling: true,
  workerInference: true,
  captureTimestamps: false,
  continuitySelection: true, // 13 Dec 2026 person re-acquisition (RQ6, RQ11-RQ13): keep the patient when another person is clearly apart
  // 20 Dec 2026 (docs/camera-evidence/2026-12-20_peak-refinement-*.md): full reps were scored partial when the measurement
  // smoother flattened the peak (synthetic full ok 90.7 -> 98.8%); counting unchanged on synthetic and real clips.
  repPeakRefinement: true,
  limbSwapGuard: false,
  jointJumpGuard: false,
  measurementSideContinuity: false,
  jointJumpAdaptive: false,
  secondaryVerification: false,
  secondaryLightning: false,
  secondaryThunder: false,
  secondaryAudit: false,
  secondaryRelativeBudgets: false,
  secondaryRobustIdentity: false,
  jointJumpSecondaryAssisted: false,
  displayStabiliser: false,
  displayLegIdentity: false,
  cameraFps30: false,
  asyncQuality: false,
  hardenedReacquisition: false,
  eagerFrames: false,
  hybridDetector: false,
  calfStandingReference: false,
  reacquiredReference: false,
  sideModeUnassessed: false,
  limbSwapRestore: false,
  wholeRepIdentity: false,
  lungeAnyView: false,
  marchOneLeg: false,
  rightMovement: false,
  exerciseIdentity: false,
  identityAnchor: false,
  measurementEpisodes: false,
});

/**
 * Stage 1 (owner approval 24 Dec 2026, docs/camera-evidence/2026-12-24_leg-identity-activation-plan.md): defaults for
 * test and clinic-demo accounts only, applied under any saved device override. Real patients keep EXPERIMENTAL_SWITCHES.
 */
export const TEST_ACCOUNT_DEFAULTS: Readonly<Partial<CameraSwitches>> = Object.freeze({ displayLegIdentity: true, asyncQuality: true, wholeRepIdentity: true, lungeAnyView: true, marchOneLeg: true, rightMovement: true, exerciseIdentity: true });
// 29 Dec 2026 (owner: "enable it only for authorized test accounts"): whole-rep identity check on for test accounts;
// patients unchanged until the owner's final approval. 2 Jan 2027, same terms: lungeAnyView, marchOneLeg, rightMovement and exerciseIdentity.

/** Overrides for a test account's session: the stage 1 defaults, then any saved device override. */
export function testAccountOverrides(saved: Partial<CameraSwitches> = savedOverrides()): Partial<CameraSwitches> {
  return { ...TEST_ACCOUNT_DEFAULTS, ...saved };
}

export const SWITCHES_STORAGE_KEY = "kynex-camera-switches";

/** Parses an override string. Anything malformed gives {} (no override), never an exception. */
export function parseOverrides(text: string | null | undefined): Partial<CameraSwitches> {
  if (!text) return {};
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {};
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Partial<CameraSwitches> = {};
  for (const k of SWITCH_KEYS) {
    const v = (value as Record<string, unknown>)[k];
    if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

/** The switches for one camera session. Overrides apply only to the experimental engine. */
export function resolveSwitches(choice: "original" | "experimental", overrides: Partial<CameraSwitches> = {}): CameraSwitches {
  if (choice !== "experimental") return { ...ORIGINAL_SWITCHES };
  return { ...EXPERIMENTAL_SWITCHES, ...overrides };
}

/** Test accounts: turn one research switch on or off on this device (stored explicitly, so "off" also overrides a
 * test-account default such as leg identity), keeping any other saved override. */
export function setSwitchOverride(key: "displayStabiliser" | "displayLegIdentity" | "cameraFps30" | "asyncQuality" | "hardenedReacquisition" | "eagerFrames" | "hybridDetector" | "twoPersonDetection" | "calfStandingReference" | "reacquiredReference" | "sideModeUnassessed" | "limbSwapRestore" | "wholeRepIdentity" | "lungeAnyView" | "marchOneLeg" | "rightMovement" | "exerciseIdentity" | "identityAnchor" | "measurementEpisodes", on: boolean): void {
  try {
    const o = parseOverrides(localStorage.getItem(SWITCHES_STORAGE_KEY));
    o[key] = on;
    if (Object.keys(o).length) localStorage.setItem(SWITCHES_STORAGE_KEY, JSON.stringify(o)); else localStorage.removeItem(SWITCHES_STORAGE_KEY);
  } catch {
    // Storage unavailable: the shipped drawing stays.
  }
}

export function savedOverrides(): Partial<CameraSwitches> {
  try {
    return parseOverrides(localStorage.getItem(SWITCHES_STORAGE_KEY));
  } catch {
    return {};
  }
}

/** Short stable label for metadata and benchmark tables, e.g. "SC1 2P1 OR1 MS1 DS1 CF1 WI1 CT0 CS0". */
export function switchesLabel(s: CameraSwitches): string {
  const code: Record<keyof CameraSwitches, string> = {
    subjectContinuity: "SC",
    twoPersonDetection: "2P",
    outlierRejection: "OR",
    measurementSmoothing: "MS",
    displaySmoothing: "DS",
    cameraFrameScheduling: "CF",
    workerInference: "WI",
    captureTimestamps: "CT",
    continuitySelection: "CS",
    repPeakRefinement: "PR",
    limbSwapGuard: "LS",
    jointJumpGuard: "JJ",
    measurementSideContinuity: "MC",
    jointJumpAdaptive: "JA",
    secondaryVerification: "SV",
    secondaryLightning: "SL",
    secondaryThunder: "ST",
    secondaryAudit: "SA",
    secondaryRelativeBudgets: "SR",
    secondaryRobustIdentity: "SI",
    jointJumpSecondaryAssisted: "JS",
    displayStabiliser: "DT",
    displayLegIdentity: "LI",
    cameraFps30: "F3",
    asyncQuality: "AQ",
    hardenedReacquisition: "HR",
    eagerFrames: "EF",
    hybridDetector: "HY",
    calfStandingReference: "CR",
    reacquiredReference: "RR",
    sideModeUnassessed: "SU",
    limbSwapRestore: "LR",
    wholeRepIdentity: "WR",
    lungeAnyView: "LU",
    marchOneLeg: "MO",
    rightMovement: "RM",
    exerciseIdentity: "EI",
    identityAnchor: "IA",
    measurementEpisodes: "ME",
  };
  return SWITCH_KEYS.map((k) => `${code[k]}${s[k] ? 1 : 0}`).join(" ");
}
