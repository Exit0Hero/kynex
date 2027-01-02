import { localQuadratic, REFINE_HALF_WIDTH_MS } from "./quadratic.ts";
export { localQuadratic, REFINE_HALF_WIDTH_MS };
import { reliabilityOf } from "./reliability.ts";
import { viewLimitReason } from "./measurement/view-limits.ts";
import { JointSteadier, RobustEpisodeFinder, smoothHalfMs } from "./measurement/robust.ts";
import { EpisodeFinder, type EpisodeOptions, linkEpisodes, type MeasureSample, type MovementEpisode, type NotMeasuredReason } from "./measurement/episodes.ts";
import { RANGE_FACTOR, type FrameObservation, type RangeLevel } from "./types.ts";
import { countingPoints, footRoomIssue, type FramingIssue, formPoints, framingIssue, outAt, sameIssue } from "./framing.ts";
import { bodyTurn, hiddenLandmarks, nearSide, trunkTurn, visibility } from "./geometry.ts";
import { idx, LM, type Side } from "./landmarks.ts";
import { aheadSide, oneLegLift } from "./exercises/lower.ts";
import { joint } from "./exercises/helpers.ts";
import { ElbowDepth } from "./elbow-depth.ts";
import { anatomical } from "./exercises/anatomy.ts";
import { lungeProof, marchProof, proofsFor, identityProofsFor, hipRise, HOLD_PROOFS } from "./exercises/right-movement.ts";
import {
  type Assessed,
  confidenceOf,
  median as medianOf,
  type MovePhase,
  OUT_DIRECTION,
  phasesOf,
  type RepAnalysis,
  type RepSample,
  CYCLE_LOOKBACK_MS,
  CONF_MAX_GAP_MS,
  reliable,
  type SignalSample,
  STATIONARY_WINDOW_MS,
  stationaryWindow,
  sidesTie,
  trajectoryOf,
  valueAt,
} from "./movement.ts";
import type {
  ExerciseDefinition,
  ExerciseOverrides,
  FaultRule,
  Position,
  HoldRule,
  LocalisedText,
  PoseFrame,
  RepRule,
} from "./types.ts";

export interface RepRecord {
  index: number;
  side: Side | null;
  startMs: number;
  endMs: number;
  /** Extreme metric value reached during the rep (the range of motion for this rep). */
  peak: number;
  /** Fraction of target range reached (can exceed 1). */
  progress: number;
  full: boolean;
  /** How long the end position was held, ms. */
  heldMs: number;
  faults: string[];
  quality: number;
  secondary: Record<string, number>;
  /**
   * Fix 2.2 / FA1: form checks that could not be assessed in this rep (their landmarks were out of view for more than
   * half of the rep's active time). The rep is not evidence that these checks passed.
   */
  unassessed?: string[];
  /** Phase 3: movement, depth, form, phases, trajectory, relative range, confidence and side checks (movement.ts). */
  analysis?: RepAnalysis;
  /**
   * Present only with TrackerOptions.peakRefinement: "refined" means `peak`, `progress`, `full` and `heldMs` come from the
   * rep's unsmoothed metric (local quadratic fit); `causalPeak` is the live smoothed peak it replaced. Absent: the live
   * smoothed peak, as in every earlier session (historical values stay comparable with those).
   */
  peakMethod?: "refined";
  causalPeak?: number;
  /**
   * FIX-09 (camera remediation): counting and form are separate. `full` = counted (the movement reached its range and
   * hold); form problems no longer un-count a rep, they are recorded here.
   * - "completed": counted, no form deviation seen;
   * - "completed-deviation": counted, with the form deviations in `faults`;
   * - "partial": a recognisable attempt that did not reach the range (recorded, not counted);
   * - "uncertain": the movement could not be confirmed (unreliable landmarks or an observation that disagrees); never
   *   counted, kept in SessionResult.uncertain, not in `reps`.
   */
  classification?: RepClassification;
  /** FIX-09: the rep had form deviations (same as faults.length > 0). */
  formDeviation?: boolean;
  /** FIX-10: the corroborating observation for this rep, when the exercise has one. */
  corroboration?: { label: string; value: number | null; required: number; ok: boolean };
  /** Why an "uncertain" attempt was not counted. */
  uncertainReason?: string;
  /** FIX-11 / FIX-12: what the camera could and could not observe in this rep (observations, not measurements). */
  observations?: RepObservations;
}

export type RepClassification = "completed" | "completed-deviation" | "partial" | "uncertain";

export interface RepObservations {
  /** Lunge with lungeAnyView: the front knee's own deepest angle (degrees); null when it was not seen well enough. */
  /** exerciseIdentity: the joint angle the exercise is named after, in the body's own planes. Report only; not clinically validated. */
  jointAngle?: number;
  frontKnee?: number | null;
  /**
   * FIX-11: possible use of external support (wall, door, chair) from hand and arm positions. "possible" is an
   * observation, never proof that weight was taken through the hands; "unknown" when the hands were not seen.
   */
  support?: "not-seen" | "possible" | "unknown";
  /** FIX-12: which signal measured the movement: the heel/toe landmarks directly, or a movement proxy. */
  source?: "direct" | "proxy";
  /**
   * Body turn at the rep's peak, degrees (0 = facing the camera, 90 = side-on; the value the view gate reads); null when
   * unknown. 28 Dec 2026, diagnostics only: picture-plane measurements read low away from the intended view
   * (docs/CAMERA_VIEW_SENSITIVITY.md). Never used to change a reading or a decision.
   */
  turnAtPeak?: number | null;
}

export interface HoldRecord {
  side: Side | null;
  /** When the hold started and ended (same clock as the frames, ms). */
  startMs: number;
  endMs: number;
  seconds: number;
  completed: boolean;
  best: number;
  faults: string[];
  quality: number;
  secondary: Record<string, number>;
}

export type TrackerEvent =
  | { type: "rep"; rep: RepRecord }
  | { type: "partial"; rep: RepRecord; cue: LocalisedText }
  /** FIX-09 / FIX-10: an attempt that could not be confirmed; not counted, no "do it again". */
  | { type: "uncertain"; rep: RepRecord; reason: string }
  /** wholeRepIdentity: a movement during which the patient was not confirmed throughout. Carries no measurement. */
  | { type: "discarded"; startMs: number; endMs: number; side: Side | null; reason: string }
  | { type: "fault"; side: Side | null; fault: FaultRule }
  | { type: "hold-complete"; hold: HoldRecord }
  | { type: "visibility"; ok: boolean; missing: number[] }
  /** The person is turned the wrong way for this exercise (e.g. facing the camera for a side-on exercise). */
  | { type: "view"; ok: boolean; want: "front" | "side" }
  | { type: "baseline-ready" }
  /** The start reading was thrown away (the person moved, or wasn't in the start position); it is being taken again. */
  | { type: "baseline-retry" }
  /** The person came into the box in the starting position (ok) or left it (counting pauses). */
  | { type: "placement"; ok: boolean; issue?: FramingIssue | null }
  /** Fix 2.2: while not in place, what is out of frame changed (and stayed changed for a second). */
  | { type: "framing"; issue: FramingIssue }
  /** A hold ended before its target (e.g. the lifted foot touched down): the timer starts again. */
  | { type: "hold-broken"; seconds: number }
  /** Phase 3 (LR1): a one-arm exercise, and the other arm made a rep-sized movement while the set's arm stayed still. Not counted. */
  | { type: "wrong-side"; expected: Side; moved: Side };

export type TrackerStatus = "placing" | "calibrating" | "not-visible" | "wrong-view" | "ready" | "active" | "holding";

export interface TrackerSnapshot {
  status: TrackerStatus;
  /** Current metric value per tracked side. */
  values: Partial<Record<Side, number | null>>;
  /** Current progress toward target (0..1) of the most advanced side. */
  progress: number;
  reps: { total: number; full: number; partial: number; left: number; right: number; fullLeft: number; fullRight: number };
  /** The person is inside the box in the starting position (always true without the placement option). */
  placed: boolean;
  /**
   * FIX-15 (camera remediation): why reps cannot be counted right now (null = counting is possible). Diagnostics and
   * specific guidance; the same reason the tracker acts on.
   */
  notCounting?: string | null;
  /** FIX-15: why the last attempt did not count (null when it counted or none was made). */
  lastRejection?: string | null;
  /** FIX-09: attempts not counted because the movement could not be confirmed. */
  uncertain?: number;
  /** Movements that started but did not become an attempt (SmallMovement), so far. */
  small?: number;
  /** Fix 2.2: what keeps the person from being in place (null when in place or not known). */
  framing?: FramingIssue | null;
  /** Fix 2.2: form-check landmarks out of view now (form checks skip; counting goes on). */
  formUnseen?: number[];
  holdSeconds: number;
  holdTarget: number;
  holdsCompleted: number;
  activeFaults: FaultRule[];
  /** Joints of each confirmed fault right now (24 Dec 2026, live red joints). Only reliably seen joints ever confirm a fault. */
  faultJoints: Record<string, number[]>;
  visibility: number;
  /** Required landmarks currently off-screen or undetected (for "I can't see your knees"). */
  missing: number[];
  /** Body turn from facing the camera, 0..90 degrees (null if unknown). */
  turn: number | null;
  best: Partial<Record<Side, number>>;
  calibrationProgress: number;
  /** Phase 3 (PH3): where the most advanced side is in its movement. */
  phase?: MovePhase;
}

/**
 * Movement intelligence (owner, 27 Dec 2026: "movement detected" is a separate outcome from "repetition attempted"): a
 * movement that started (passed the rule's `enter` level) but ended before it became an attempt (below `partial`, too
 * quick, or a step). Recorded only, never counted; no clinical meaning. Before this it was kept only in `lastRejection`.
 */
export interface SmallMovement {
  startMs: number;
  endMs: number;
  side: Side | null;
  /** Furthest metric value reached (metric units) and its share of the target. */
  peak: number;
  progress: number;
  reason: string;
}

/** wholeRepIdentity: when a discarded movement happened and why; deliberately no peak, range or form. */
export interface DiscardedMovement { startMs: number; endMs: number; side: Side | null; reason: string }

export interface SessionResult {
  exerciseId: string;
  startedAt: number;
  endedAt: number;
  sides: Side[];
  reps: RepRecord[];
  /** FIX-09: attempts that could not be confirmed (not counted, not partial). */
  uncertain: RepRecord[];
  /** wholeRepIdentity: movements discarded because the patient was not confirmed throughout (no measurement kept). */
  discarded?: DiscardedMovement[];
  /** Movements that started but did not become an attempt (see SmallMovement). At most 200 kept. */
  small?: SmallMovement[];
  /** Sprint 3 (switch measurementEpisodes, off by default): the independent measurement stream summary and its movement
   * episodes, including movements below the counting threshold. Absent when the switch is off. */
  measurement?: MeasurementSummary;
  holds: HoldRecord[];
  /** Best range of motion per side (metric units). */
  best: Partial<Record<Side, number>>;
  /** Mean peak across full + partial reps per side. */
  mean: Partial<Record<Side, number>>;
  quality: number;
  faultCounts: Record<string, number>;
  /** Each confirmed form fault from start to end (24 Dec 2026): for the live red joints and the video recap. */
  faultEpisodes: FaultEpisode[];
  visibleRatio: number;
  activeSeconds: number;
  secondaryBest: Record<string, number>;
  thresholds: { reps?: RepRule; hold?: HoldRule };
  /** Assessment coverage (28 Dec 2026): how much of the session the camera could assess, and why not. Diagnostics only. */
  coverage?: AssessmentCoverage;
}

/**
 * Assessment coverage (directive engines 9 and 11, 28 Dec 2026; criteria bench/results/2026-12-28-assessment-coverage).
 * Each frame-to-frame interval is given to the status the tracker was in after the earlier frame; the part of an
 * interval beyond 200 ms (no pose frame arrived) is `untracked`. Whole milliseconds on the frames' clock, so the buckets
 * add up to round(endedAt) - round(startedAt). Engineering diagnostics: no clinical meaning, never shown to patients.
 */
export interface AssessmentCoverage {
  ms: Record<TrackerStatus | "untracked", number>;
  /** (ready + active + holding) / total; 0 for an empty session. */
  assessableShare: number;
  /** Intervals with no pose frame for TRACKING_GAP_MS or more. */
  trackingGaps: number;
  /** Frames marked as a re-acquired person (identity not established: counting paused for re-placement). */
  reacquisitions: number;
}

/** Longest frame-to-frame interval still counted as tracked time (the same cap as activeMs). */
const COVERAGE_FRAME_MS = 200;

/** Sprint 3 Day 1: summary of the measurement stream (counts per reason) and the movement episodes. */
export interface MeasurementSummary {
  frames: number;
  measured: number;
  notMeasured: Partial<Record<NotMeasuredReason, number>>;
  episodes: MovementEpisode[];
  /** Candidate movements smaller than the reliable size, per side (reported as a count only). */
  belowReliable: Partial<Record<Side, number>>;
}

export interface TrackerOptions {
  /** Side for unilateral exercises. Defaults to the side closest to the camera. */
  side?: Side;
  overrides?: ExerciseOverrides;
  /** Duration of neutral-baseline capture. */
  baselineMs?: number;
  /** Minimum mean landmark visibility to track. */
  minVisibility?: number;
  /**
   * Only count once the whole body is inside the on-screen box, in the exercise's starting
   * position (standing, lying...), for a moment. Leaving the box pauses counting.
   */
  placement?: boolean;
  /** Live practice has no placement pause. Explicit identity breaks must drop an open rep. */
  resetCycleOnReacquisition?: boolean;
  /**
   * 25 Dec 2026 candidate FP (docs/camera-evidence/2026-12-25_failing-clips-and-first-placement-criteria.md): apply the
   * re-placement guard at the first placement too, so a placement accepted mid-movement cannot let the rest of that
   * movement count as a rep (dr-lunges-7). Default off.
   */
  restBeforeFirstRep?: boolean;
  /**
   * 25 Dec 2026 candidate FP attempt 2: the first movement cycle after the first placement is not counted when its
   * deepest point lies within UNSEEN_PEAK_MS of the cycle's first observed frame (only its way back was seen). Default off.
   */
  unseenPeakFirstRep?: boolean;
  /**
   * 24 Dec 2026 (owner-approved, docs/camera-evidence/2026-12-24_brief-loss-criteria.md): on a frame marked briefGap, a
   * rep under way that had already reached full depth is kept and can finish through the normal return seen after the
   * loss; any other rep under way is dropped as before. Off: unchanged.
   */
  briefGapResume?: boolean;
  /**
   * 28 Dec 2026 (switch reacquiredReference, off by default; criteria
   * bench/results/2026-12-28-gap-sweep/CRITERIA-reacquired-reference.md): after a re-acquisition, an exercise with a
   * standing reference adopts its previous reference again once every tracked side reads within the steadiness tolerance
   * of it for REFERENCE_MATCH_MS, instead of always needing a fresh 1.5 s capture. The fresh placement is still required.
   */
  reacquiredReference?: boolean;
  /**
   * 28 Dec 2026 (switch formNeedsSight, off by default; criteria
   * bench/results/2026-12-28-form-sweep/CRITERIA-form-needs-sight.md): a rep reports a form check as passed only if the
   * check was seen, during the movement, for one unbroken stretch long enough to confirm a fault (FAULT_DEBOUNCE_MS and
   * FAULT_MIN_FRAMES); otherwise the check is "not assessed". Attempt 2: a frame on which a check cannot be judged pauses
   * that fault's confirmation instead of resetting it. No limit changes.
   */
  formNeedsSight?: boolean;
  /**
   * 28 Dec 2026 (switch sideModeUnassessed, off by default; criteria
   * bench/results/2026-12-28-form-sweep/CRITERIA-side-mode-unassessed.md, D-FORM-2): a rep closed in side-on mode lists
   * every check of the front definition that the side variant does not run as "not assessed", so no form score is implied
   * for checks that never ran. Reporting only.
   */
  sideModeUnassessed?: boolean;
  /** Start-only foot room (framing.ts START_FOOT_ROOM): first placement needs the counting ankles at or above this image y. */
  startFootRoom?: number;
  /**
   * What must be inside the box: "full" (head to feet; seated: head to knees) or "upper" (head to
   * hips, for upper-body exercises, so the phone can stand closer). Defaults to "full".
   */
  framing?: Framing;
  /**
   * Rep peak refinement (camera switch repPeakRefinement; off by default). When a rep closes, its peak is re-estimated
   * from the rep's UNSMOOTHED metric (PoseFrame.unsmoothed, same hidden-joint gate) with a local quadratic fit, which
   * neither lags nor flattens the peak as the causal measurement smoother does. Only the full/partial decision, the
   * reported peak and the hold time use it; whether a rep is counted at all, and when, is unchanged.
   */
  peakRefinement?: boolean;
  /**
   * Forward lunge counted at any camera angle (2 Jan 2027, bench/results/2027-01-02-lunge-march/; default off). The
   * angle check stopped counting although the knee angle was read well. The lunge keeps its own proof (hips drop, one
   * foot ahead), and form is still not judged below SIDE_MIN_TURN.
   */
  lungeAnyView?: boolean;
  /** Marching needs one leg standing while the other lifts (same folder; default off), so sitting down is not a step. */
  marchOneLeg?: boolean;
  /** Refuse a repetition that is clearly another movement (exercises/right-movement.ts). Off by default. */
  rightMovement?: boolean;
  /** The same question for the other exercises, and a personal resting angle for sit-to-stand and marching. Off for everyone. */
  exerciseIdentity?: boolean;
  /** Elbow curls only: put back the depth the pose model loses (elbow-depth.ts). FAILED its limits on 2 Jan 2027: stays off for everyone. */
  elbowDepth?: boolean;
  /**
   * Whole-rep identity check (29 Dec 2026, bench/results/2026-12-29-whole-rep/, attempt 1 passed its frozen criteria
   * on recordings; default off until the owner's phone check). A rep that would be counted is counted only if, between
   * its start and its end, no camera frame was missing (miss()) and no frame was re-acquired or flagged
   * PoseFrame.identityDoubt by the person guard. Otherwise it is recorded as uncertain ("patient not confirmed for the
   * whole rep"): not counted, no "do it again". It protects counted reps, not live feedback during the rep. Reps only.
   * Measurement transaction (owner, 29 Dec): such a movement is "discarded": no rep, partial, unconfirmed or small
   * record is kept, its peak and form results are dropped, and fault counts and episodes that began during it are rolled
   * back. Only a `discarded` event (times, side, reason; no measurement) and SessionResult.discarded remain.
   */
  wholeRepIdentity?: boolean;
  /**
   * Hold timing (27 Dec 2026, attempt 1, bench/results/2026-12-27-hold-timing/CRITERIA.md): the hold at the top starts
   * and ends where the movement crosses the full level, interpolated between the frames either side, instead of at the
   * first and last frame past it (which reads short by about one frame interval). The hold requirement is unchanged.
   * Default off.
   */
  holdInterpolation?: boolean;
  /**
   * Calf-raise reference (27 Dec 2026, attempt 1, bench/results/2026-12-27-calf-reference/CRITERIA.md): replaces the
   * metric's restFloor.below (cm), so a steady standing level lower than the reference by less than 1.5 cm also lowers
   * it. Default off (the definition's value).
   */
  restFloorBelowCm?: number;
  /**
   * Calf-raise reference (27 Dec 2026, attempt 2, bench/results/2026-12-27-calf-reference/CRITERIA-attempt2.md): for
   * the range and hold decision only, a movement's unsmoothed readings are measured from the standing level of the
   * rest just before it (median of rest frames in the last 1000 ms: at least 5 frames, range <= 1.0, correction
   * <= 1.5 either way). Counting (start / end of a movement) is unchanged. Metrics with restFloor only. Default off.
   */
  /**
   * "steadiest" (attempt 3, owner-approved, CRITERIA-attempt3.md): the standing level is the median of the steadiest
   * stretch (>= 300 ms, >= 3 frames, smallest range, range <= 1.0) of rest frames in the 1500 ms before the movement.
   */
  repLocalReference?: boolean | "steadiest";
  /** Sprint 3 Day 1 (criteria bench/results/2026-12-30-sprint3-day1/CRITERIA.md): record the tracker's own per-frame
   * metric as a measurement stream and find movement episodes independently of counting. Off by default; counting and
   * every other output are unchanged when off (and when on). */
  measurementEpisodes?: boolean;
  /** Sprint 3C (docs/sprint-3c/): with measurementEpisodes on, find movements with noise handling and the person's own
   * standing-still limit (measurement/robust.ts). Off by default; not clinically validated. */
  robustEpisodes?: boolean;
  /** Sprint 3 Day 6 (bench/results/2026-12-31-sprint3-day6/CRITERIA.md): with measurementEpisodes on, receives each
   * measurement-stream sample (read only, for the measurement series). Absent by default: nothing changes. */
  onMeasureSample?: (side: Side, sample: Readonly<MeasureSample>) => void;
  squatOnset?: boolean;
  /**
   * Measurement-side continuity (camera switch measurementSideContinuity; off by default). For both-sided exercises
   * measured on the side nearest the camera: the side is chosen once, switched only when the other side has been
   * clearly more visible (by SIDE_MARGIN) for SIDE_SWITCH_MS, and never during a rep (a rep is measured on one leg or
   * arm from start to end). Without it, the side is re-picked on every frame.
   */
  sideContinuity?: boolean;
  /**
   * Phase 3 (P3.1): required joints hidden ONLY because a guard marked them suspect (PoseFrame.suspect) are bridged for
   * up to this long: those frames are skipped quietly, exactly like the existing short-dropout grace, so a rep under
   * way is not interrupted. Nothing is measured on skipped frames and no position is invented. 0/absent = off.
   */
  suspectGraceMs?: number;
  /** FIX-10: clinician-set movement range (PlanItem.rangeLevel); default "standard" (the definition as written). */
  range?: RangeLevel;
}

/** Measurement-side continuity: visibility margin and persistence needed to change the measured side. */
export const SIDE_MARGIN = 0.1;
export const SIDE_SWITCH_MS = 500;



/** How much of the body the camera must see. */
export type Framing = "full" | "upper" | "head";

/**
 * Head-and-shoulders framing (23 Dec 2026, investigation; bench/results/2026-12-23-neck-head-framing): only for exercises
 * whose required points are all head or shoulder points (the neck exercises). Never chosen by framingFor: a caller must
 * ask for it, so the app is unchanged until the owner decides.
 */
export function headFramingEligible(def: ExerciseDefinition): boolean {
  if (def.position !== "standing" && def.position !== "seated") return false;
  return [...def.required("left"), ...def.required("right")].every((i) => i <= 12);
}

/** Head to hips is enough when an upright exercise never checks the knees, ankles or feet. */
export function framingFor(def: ExerciseDefinition): Framing {
  if (def.position !== "standing" && def.position !== "seated") return "full";
  const joints = [...def.required("left"), ...def.required("right")];
  return joints.every((i) => i <= 24) ? "upper" : "full";
}

/** The on-screen box the whole body must be inside, in camera-image coordinates (0..1). */
export interface PlacementBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Upright exercises use a tall box; floor exercises a wide, low one. */
export function boxFor(position: Position): PlacementBox {
  return position === "standing" || position === "seated"
    ? { x0: 0.06, y0: 0.02, x1: 0.94, y1: 0.98 }
    : { x0: 0.02, y0: 0.12, x1: 0.98, y1: 0.98 };
}

/** The body points that must be inside the box: head to feet (seated: head to knees). */
/** FP attempt 2 (frozen 25 Dec 2026). */
const UNSEEN_PEAK_MS = 150;
const BOX_POINTS: Record<Position, number[]> = {
  standing: [0, 11, 12, 23, 24, 25, 26, 27, 28],
  seated: [0, 11, 12, 23, 24, 25, 26],
  supine: [0, 11, 12, 23, 24, 25, 26, 27, 28],
  prone: [0, 11, 12, 23, 24, 25, 26, 27, 28],
  quadruped: [0, 11, 12, 23, 24, 25, 26, 27, 28],
};

/** How long the person must be in place before counting starts, and out of it before it pauses. */
const PLACE_IN_MS = 1000;
/**
 * Camera sprint C: coming back into place after the first placement needs only this long (same framing and start-position
 * tests; attempt 2: the run must be continuous and the next rep needs the rest zone first). On the owner's phone the app's own wait after walking back in was the full 1 s debounce. Engineering timing.
 */
export const REPLACE_IN_MS = 500;
/**
 * Camera sprint C (attempt 2): for re-placement, a gap between frames longer than this breaks the run of good framing (the
 * tracker never sees frames without a pose, so a walk-out with dropouts could look continuous). Above every gap inside
 * the owner's real squat sets (max 192 ms).
 */
const REPLACE_MAX_GAP_MS = 250;
const PLACE_OUT_MS = 600;

/** Head, shoulders and hips: the box points for upper-body exercises. */
const UPPER_POINTS = [0, 11, 12, 23, 24];
/** Nose and shoulders: the box points for head-and-shoulders framing. */
const HEAD_POINTS = [0, 11, 12];

/** Every box point inside the box (`slack` widens it, so small wobbles at the edge don't pause counting). */
export function inBox(f: PoseFrame, position: Position, slack = 0, framing: Framing = "full"): boolean {
  const b = boxFor(position);
  return (framing === "head" ? HEAD_POINTS : framing === "upper" ? UPPER_POINTS : BOX_POINTS[position]).every((i) => {
    const p = f.image[i];
    return !!p && p.x >= b.x0 - slack && p.x <= b.x1 + slack && p.y >= b.y0 - slack && p.y <= b.y1 + slack;
  });
}

/**
 * In the exercise's starting position: upright (trunk within 50 degrees of vertical) for
 * standing and seated exercises, lying or on all fours (trunk more than 50 degrees from vertical)
 * for floor exercises. Stops walking to the mat from counting as reps.
 */
export function inStartPosition(f: PoseFrame, position: Position, framing: Framing = "full"): boolean {
  if (framing === "head" && (position === "standing" || position === "seated")) {
    // No hips in view: upright = the nose above the shoulders, the shoulder-to-nose line within 50 degrees of vertical.
    const n = f.image[0], l = f.image[11], r = f.image[12];
    if (!n || !l || !r) return false;
    const dx = Math.abs(n.x - (l.x + r.x) / 2) * (f.aspect || 1), up = (l.y + r.y) / 2 - n.y;
    return up > 0 && (Math.atan2(dx, up) * 180) / Math.PI < 50;
  }
  const sh = { x: ((f.image[11]?.x ?? 0) + (f.image[12]?.x ?? 0)) / 2, y: ((f.image[11]?.y ?? 0) + (f.image[12]?.y ?? 0)) / 2 };
  const hp = { x: ((f.image[23]?.x ?? 0) + (f.image[24]?.x ?? 0)) / 2, y: ((f.image[23]?.y ?? 0) + (f.image[24]?.y ?? 0)) / 2 };
  const dx = Math.abs(sh.x - hp.x) * (f.aspect || 1);
  const dy = Math.abs(sh.y - hp.y);
  const fromVertical = (Math.atan2(dx, dy) * 180) / Math.PI;
  return position === "standing" || position === "seated" ? fromVertical < 50 : fromVertical > 50;
}

/** Side-on exercises need the body turned at least this far from facing the camera (degrees). */
export const SIDE_MIN_TURN = 35;
/** Facing exercises allow at most this much turn. */
export const FRONT_MAX_TURN = 55;
/** How long the wrong orientation must persist before tracking pauses (avoids flicker). */
const VIEW_DEBOUNCE_MS = 700;
/** Phase 3: hysteresis (degrees) before a side-view variant hands back to the front definition. */
const SIDE_MODE_HYSTERESIS = 10;

/** Body turn from the picture alone: shoulder width relative to torso length (about 0.8 facing, 0 side-on). */
function imageTurn(f: PoseFrame): number | null {
  const [ls, rs, lh, rh] = [f.image[LM.leftShoulder], f.image[LM.rightShoulder], f.image[LM.leftHip], f.image[LM.rightHip]];
  if (!ls || !rs || !lh || !rh) return null;
  const a = f.aspect || 1;
  const torso = Math.hypot(((ls.x + rs.x - lh.x - rh.x) / 2) * a, (ls.y + rs.y - lh.y - rh.y) / 2);
  if (!(torso > 0.02)) return null;
  const ratio = Math.hypot((ls.x - rs.x) * a, ls.y - rs.y) / torso;
  return (Math.acos(Math.max(0, Math.min(1, ratio / 0.8))) * 180) / Math.PI;
}

export const PARTIAL_CUE: LocalisedText = {
  // Safety fix H17 (owner-approved 30 Dec 2026): never ask the patient to go further than is comfortable.
  en: "Good. Move only as far as is comfortable.",
  hi: "अच्छा। जितना आराम से हो सके, उतना ही कीजिए।",
};
export const HOLD_CUE: LocalisedText = {
  en: "Hold the end position a little longer.",
  hi: "आख़िरी स्थिति में थोड़ा और रुकिए।",
};

/**
 * Persistence gate: a fault must be seen on this many frames in a row, for at least this long,
 * before it is treated as real (one or two jittery frames are not a fault). R-LL-1: the time decides; the frame minimum
 * (was 8, which took 533 ms at 15 fps) only rules out single jittery frames, so 15-30 fps behave the same.
 */
const FAULT_MIN_FRAMES = 3;
const FAULT_DEBOUNCE_MS = 400;
/**
 * A rep is judged once, at its end: a fault fails the rep only if it was there at the top of the
 * movement (within this much progress of the peak), or for this share of the rep.
 */
const PEAK_WINDOW = 0.08;
const FAULT_REP_SHARE = 0.4;
/** RepRule.restAdapt: a resting position = the metric stays within REST_STEADY units for REST_STEADY_MS. */
const REST_STEADY_MS = 1000;
const REST_STEADY = 8;
/** Gap kept between the (shifted) start and return thresholds, progress units. */
const REST_HYSTERESIS = 0.1;
/** RepRule.restAdapt: going back down by this much (progress) after a top near rest ends the rep there. */
const REST_REVERSAL = 0.2;
/** Joints may drop out for this long (and this many frames) before tracking says it can't see them. R-LL-2: frame minimum was 8. */
const HIDDEN_GRACE_MS = 350;
/**
 * Camera sprint, defect A (attempt 1, accepted by the owner 8 Dec 2026): a gap of at least this long between frames given
 * to the tracker (no pose: the person left the picture or tracking was lost; or counting was paused) abandons the rep
 * under way and requires the rest zone to be seen before the next rep. The app only passes frames with a pose, so without this a re-entry glitch (first frames read as deep) closed
 * a rep. Above every gap inside real squat sets (max 192 ms on the owner's phone) and E2E1's 700 ms; below the app's
 * 1.5 s "lost" line. Engineering timing, not a clinical threshold.
 */
export const TRACKING_GAP_MS = 1000;
/** Brief pose loss (24 Dec 2026 criteria): a rep under way that had reached full depth may finish across a loss under this. */
export const BRIEF_GAP_MAX_MS = 1500;
const HIDDEN_GRACE_FRAMES = 3;
const FAULT_CUE_INTERVAL_MS = 3500;
const HOLD_DROPOUT_MS = 400;
/** Phase 3 (engineering): resting value window (TR2); feet averaged over the first/last part of a rep (D-MR-1 attempt 2). */
const REST_WINDOW_MS = 1000;
/**
 * D-MR-1 attempt 2 (stepping is not a squat rep): net feet travel limit, body heights. Engineering limit, not clinical.
 * **Off by default**: it failed SR1 (CAMERA_ROADMAP.md). Test switch only: `overrides: { reps: { plantedFeet: STEPPING_TEST_LIMIT } }`.
 */
export const STEPPING_TEST_LIMIT = 0.2;
const FEET_END_MS = 300;
/** PH3 live phase: a rise this large restarts "out"; no rise for this long means "peak". */
const LIVE_RISE = 0.02;
const LIVE_PEAK_MS = 200;

/** One confirmed form fault: the existing debounced rule, from its first frame to the last frame it was confirmed. */
export interface FaultEpisode {
  faultId: string;
  side: Side | null;
  /** Attempt number when it started: reps and holds already recorded, plus one. */
  attempt: number;
  startMs: number;
  /** Last frame it was confirmed; null while still open. */
  endMs: number | null;
  /** Landmark indices the rule uses: the joints to highlight. */
  joints: number[];
  severity: "minor" | "major";
}

interface FaultState {
  since: number | null;
  /** Frames in a row the fault has been seen. */
  frames: number;
  active: boolean;
  lastCue: number;
  episode?: FaultEpisode;
  lastHit?: number;
}

interface SecondaryAcc {
  value: number;
  n: number;
  sum: number;
  sumSq: number;
}

/** D-MR-1: midpoint of the ankles in the picture (x corrected for aspect) and the shoulders-to-ankles height. */
function feetOf(f: PoseFrame): { x: number; y: number; h: number } | null {
  // Attempt 2: only frames where both ankles are reliably seen (a guessed ankle can jump; SR1, SR4).
  if (!reliable(f, [LM.leftAnkle, LM.rightAnkle])) return null;
  const la = f.image[LM.leftAnkle], ra = f.image[LM.rightAnkle], ls = f.image[LM.leftShoulder], rs = f.image[LM.rightShoulder];
  if (!la || !ra || !ls || !rs) return null;
  const a = f.aspect || 1;
  const x = ((la.x + ra.x) / 2) * a, y = (la.y + ra.y) / 2;
  const h = Math.abs(y - (ls.y + rs.y) / 2);
  return h > 0.05 ? { x, y, h } : null;
}

class SideMachine {
  phase: "rest" | "active" = "rest";
  startT = 0;
  /** Fast reps attempt 3: last frame in the rest zone before the rep (whole-movement duration) and a pending return. */
  lastRestT = -Infinity;
  moveT = 0;
  returnT: number | null = null;
  /** Per-side metric range during the rep (left min, left max, right min, right max), for `fastBilateral`. */
  bil: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
  /** Feet position range during the rep (x min, x max, body height), for `fastBilateral`. */
  feetX: [number, number, number] = [Infinity, -Infinity, 0];
  /** Set while a rep is closed by the continuous-reps split (no return to rest): no brisk-rep allowance. */
  splitClose = false;
  peakP = -Infinity;
  peakV = NaN;
  /** Body turn when peakP was reached (RepObservations.turnAtPeak). */
  peakTurn: number | null = null;
  atPeakSince: number | null = null;
  heldMs = 0;
  /** holdInterpolation: the previous measured sample of this rep (time, progress). */
  holdPrev: { t: number; p: number } | null = null;
  faultsInRep = new Set<string>();
  faults = new Map<string, FaultState>();
  lastFormFrame = -1;
  lastFormTime: number | null = null;
  lastFormSide: Side | null = null;
  /** Per rep: how long each fault was active, and which were active at the top of the movement. */
  faultMs = new Map<string, number>();
  /** FA1: active time per fault rule with its landmarks seen / not seen, this rep. */
  checkSeenMs = new Map<string, [number, number]>();
  /** formNeedsSight: per check, the current unbroken seen stretch this rep, and whether one was long enough. */
  checkRun = new Map<string, { since: number | null; frames: number; enough: boolean }>();
  peakFaults = new Set<string>();
  secondary = new Map<string, SecondaryAcc>();
  value: number | null = null;
  progress = 0;
  /** Recent resting values of relative fault measures (see FaultRule.measure). */
  restMeasures = new Map<string, number[]>();
  // hold
  holdStart: number | null = null;
  lastInZone = 0;
  lastInZoneFrame = -1;
  holdAccMs = 0;
  holdBest = NaN;
  holdDoneThisSegment = false;
  best = NaN;
  /** RepRule.trackedCycle: time of the last frame this side's reps were stepped on (a tracked frame). */
  lastStepT: number | null = null;
  /** Learned resting progress (RepRule.restAdapt): 0 = rests at the definition's `rest`. */
  restP = 0;
  /** Recent progress samples, for detecting a steady resting position. */
  recentP: { t: number; p: number }[] = [];
  /** Lowest progress since the bottom of the current rep, and when (turning-point detection). */
  troughP = Infinity;
  troughT = 0;
  /**
   * D-MR-1 attempt 2: reliable feet positions during the rep (picture, aspect-corrected). A step is judged at the end of
   * the rep: where the feet are now (last 300 ms) against where they were at its start (first 300 ms).
   */
  feetS: { t: number; x: number; y: number; h: number }[] = [];
  /** Phase 3: this rep's frames (movement.ts), and the metric while resting before it. */
  samples: RepSample[] = [];
  /** Peak refinement: this frame's metric on the unsmoothed landmarks (null when unavailable), and this rep's series. */
  rawValue: number | null = null;
  rawS: { t: number; v: number }[] = [];
  /** repLocalReference: unsmoothed readings of rest frames (last 1500 ms of rest). */
  restRawS: { t: number; v: number }[] = [];
  restBuf: { t: number; v: number }[] = [];
  restValue: number | null = null;
  /** Phase 4 AV: frames since the previous movement cycle ended (rest phase), for the cycle start. */
  cycleBuf: SignalSample[] = [];
  /** Phase 4 UN: the last STATIONARY_WINDOW_MS of the metric, the stationary windows found, the session reference. */
  statBuf: SignalSample[] = [];
  stationary: { t0: number; t1: number; noise: number; value: number; windows: number }[] = [];
  sessionRef: { t: number; value: number } | null = null;
  /** Live phase (PH3): the running top of the movement and when it last rose. */
  livePhase: MovePhase = "rest";
  topP = -Infinity;
  topT = 0;
  /** LR1: the other arm's movement while this (one-arm) set's arm rests. */
  shadow: { startT: number; peakP: number } | null = null;
  /** Defect A: after a tracking gap, no rep may start until a rest-zone frame is seen. */
  rearm = false;
  /**
   * Defect A attempt 3: the rest-side turning point (progress) of this person's most recent completed rep (the top a
   * continuous rep came back to), or null before one has been seen.
   */
  lastTop: number | null = null;
  /** Defect A attempt 3: since when (and the progress range) the person has held still at their own return level after a gap. */
  rearmHold: { t: number; lo: number; hi: number } | null = null;
  /** FIX-10: corroboration reference values on recent resting frames, and this rep's largest measure. */
  corrRef: number[] = [];
  /** This rep's measures with the progress they were taken at (judged near the top of the movement). */
  corrS: { p: number; c: number }[] = [];
  /** restFloor: readings below the reference while at rest (start time, baselineOf readings, metric values). */
  floorStart: number | null = null;
  floorRaw: number[] = [];
  floorVal: number[] = [];
  steadyLo = Infinity;
  steadyHi = -Infinity;
  /** FIX-11 / FIX-12: this rep's per-frame observations (MetricDefinition.observe). */
  obs: FrameObservation[] = [];
  /** FIX-15: side votes with their progress (RepRule.attributeSide). */
  sideVotes: { p: number; s: Side | null }[] = [];
  /** RepRule.proofs: per check, pictures of the deep part that said yes and no. */
  proof: [number, number][] = [];
  /** lungeAnyView: both knee angles through the movement (unsmoothed where kept), for the front knee's own depth. */
  /** exerciseIdentity: [progress, true joint angle] at the deepest picture (exercises/anatomy.ts). */
  jointAt: [number, number] = [-Infinity, NaN];
  knees: { t: number; left: number; right: number }[] = [];
  readonly side: Side;

  constructor(side: Side) {
    this.side = side;
  }

  resetRep(): void {
    this.returnT = null;
    this.bil = [Infinity, -Infinity, Infinity, -Infinity];
    this.feetX = [Infinity, -Infinity, 0];
    this.feetS = [];
    this.samples = [];
    this.rawS = [];
    this.topP = -Infinity;
    this.peakP = -Infinity;
    this.peakV = NaN;
    this.peakTurn = null;
    this.atPeakSince = null;
    this.heldMs = 0;
    this.holdPrev = null;
    this.faultsInRep.clear();
    this.faultMs.clear();
    this.checkSeenMs.clear();
    this.checkRun.clear();
    this.peakFaults.clear();
    this.secondary.clear();
    this.troughP = Infinity;
    this.troughT = 0;
    this.corrS = [];
    this.steadyLo = Infinity;
    this.steadyHi = -Infinity;
    this.obs = [];
    this.sideVotes = [];
    this.proof = [];
    this.jointAt = [-Infinity, NaN];
    this.knees = [];
  }

  /** Faults active right now (past the persistence gate). */
  activeFaultIds(): string[] {
    const ids: string[] = [];
    for (const [id, st] of this.faults) if (st.active) ids.push(id);
    return ids;
  }
}

/** FIX-15: the side that led at the top of the rep (frames within PEAK_WINDOW of the peak); null if not told apart. */
function votedSide(votes: { p: number; s: Side | null }[], peakP: number, all = false): Side | null {
  const top = votes.filter((v) => (all || v.p >= peakP - PEAK_WINDOW) && v.s !== null);
  if (!top.length) return null;
  const left = top.filter((v) => v.s === "left").length;
  return left * 2 === top.length ? null : left * 2 > top.length ? "left" : "right";
}

/**
 * FIX-11 / FIX-12: one rep's frame observations. Support is "possible" only when the hands were seen on most frames and
 * looked like holding on most of those; "unknown" when the hands were mostly not seen. The source is the majority.
 */
export function aggregateObservations(obs: FrameObservation[]): RepObservations {
  const out: RepObservations = {};
  const sup = obs.filter((o) => o.support !== undefined);
  if (sup.length) {
    const seen = sup.filter((o) => o.support !== null);
    if (seen.length < 0.5 * sup.length) out.support = "unknown";
    else out.support = seen.filter((o) => o.support).length >= 0.6 * seen.length ? "possible" : "not-seen";
  }
  const src = obs.filter((o) => o.source);
  if (src.length) out.source = src.filter((o) => o.source === "proxy").length > src.length / 2 ? "proxy" : "direct";
  return out;
}

/**
 * A start reading is steady when most samples sit close to the middle value: a few jittery
 * frames are fine, a person still moving is not.
 */
/** How long a re-acquired person must read the previous standing reference before it is adopted again. */
const REFERENCE_MATCH_MS = 300;
const steadyTolerance = (unit: string) => (unit === "deg" ? 8 : unit === "cm" ? 3 : Infinity);

function steadyStart(samples: number[], mid: number, unit: string, toUnit: (d: number) => number = (d) => d, share = 0.8): boolean {
  const tolerance = steadyTolerance(unit);
  const close = samples.filter((v) => Math.abs(toUnit(v - mid)) <= tolerance).length;
  return close >= share * samples.length;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

function qualityOf(faultIds: Iterable<string>, rules: FaultRule[], full: boolean): number {
  let q = full ? 100 : 75;
  for (const id of faultIds) {
    const r = rules.find((x) => x.id === id);
    q -= r?.severity === "major" ? 25 : 10;
  }
  return Math.max(0, Math.min(100, q));
}

/**
 * Real-time tracker for one exercise. Feed it smoothed PoseFrames; it returns events
 * (reps, faults, holds) and exposes a snapshot for UI rendering.
 */
export class ExerciseTracker {
  /** The definition in use: the exercise's own, or its side-view variant while the person is seen side-on. */
  def: ExerciseDefinition;
  /** Phase 3: the front-view definition and its derived side-view variant (null when the exercise has none). */
  private readonly frontDef: ExerciseDefinition;
  private readonly sideDef: ExerciseDefinition | null;
  private sideMode = false;
  private sideModeSince: number | null = null;
  private near: Side = "left";
  readonly repRule: (Required<Omit<RepRule, "corroborate" | "attributeSide" | "fastBilateral" | "steady" | "proofs">> & Pick<RepRule, "corroborate" | "attributeSide" | "fastBilateral" | "steady" | "proofs">) | null;
  private elbow: ElbowDepth | null = null;
  readonly holdRule: HoldRule | null;
  /** FP attempt 2: the first cycle after the first placement is still to be judged. */
  private firstCycleWatch = false;
  private readonly opts: Required<Pick<TrackerOptions, "baselineMs" | "minVisibility">> & TrackerOptions;
  private machines: SideMachine[] = [];
  /** Sprint 3 measurement stream: frame time at which the metric loop last ran, finders per side, counts. */
  private metricLoopT = -Infinity;
  private finders = new Map<Side, EpisodeFinder>();
  private streamFrames = 0;
  private streamMeasured = 0;
  private streamReasons: Partial<Record<NotMeasuredReason, number>> = {};
  private lockedSide: Side | null;
  private baseline = new Map<Side, number>();
  private baselineSamples = new Map<Side, number[]>();
  private baselineStart: number | null = null;
  private lastBaselineSample: number | null = null;
  private baselineDone: boolean;
  private reps: RepRecord[] = [];
  private uncertain: RepRecord[] = [];
  private discarded: DiscardedMovement[] = [];
  private small: SmallMovement[] = [];
  /** FIX-10: corroboration reference values over the last 3 s (all frames). */
  private corrRecent: { t: number; v: number }[] = [];
  /** FIX-15: why the last attempt (or the current frame) did not count, for diagnostics. */
  private lastRejection: string | null = null;
  private holds: HoldRecord[] = [];
  private faultCounts: Record<string, number> = {};
  private faultEpisodes: FaultEpisode[] = [];
  private firstT: number | null = null;
  private lastT = 0;
  /** wholeRepIdentity: times of missing frames and identity doubts (bounded, oldest dropped). */
  private identityDoubts: number[] = [];
  private missPending = false;
  private frames = 0;
  private visibleFrames = 0;
  private activeMs = 0;
  private coverageMs: Record<TrackerStatus | "untracked", number> = { placing: 0, calibrating: 0, "not-visible": 0, "wrong-view": 0, ready: 0, active: 0, holding: 0, untracked: 0 };
  private trackingGaps = 0;
  /** reacquiredReference: the standing reference held before the last re-acquisition, and since when it matches. */
  private priorBaseline: Map<Side, number> | null = null;
  private priorMatchSince: number | null = null;
  private reacquisitions = 0;
  private wasVisible = true;
  private lastVisibility = 0;
  private status: TrackerStatus = "ready";
  private missing: number[] = [];
  private suspectSince: number | null = null;
  /** Diagnostics: frames bridged by suspectGraceMs. */
  suspectBridged = 0;
  private turn: number | null = null;
  private wrongView = false;
  private wrongViewSince: number | null = null;
  private rightViewSince: number | null = null;
  private placed: boolean;
  private readonly countPts: number[];
  private readonly formPts: number[];
  private framingNow: FramingIssue | null = null;
  private readonly framing: Framing;
  private formUnseen: number[] = [];
  private issueSince: number | null = null;
  private announced: FramingIssue | null = null;
  private placeSince: number | null = null;
  /** Camera sprint C: placed at least once (re-placement uses REPLACE_IN_MS). */
  private everPlaced = false;
  private footRoom: number | null = null;
  /** Camera sprint C: time of the previous frame seen by the placement gate. */
  private placeLastT: number | null = null;
  private outSince: number | null = null;
  private hiddenSince: number | null = null;
  private hiddenFrames = 0;
  /** Phase 3: best excursion per side so far (TR2), and the side of the last recorded rep (LR2). */
  private bestExc = new Map<Side, number>();
  private lastRepSide: Side | null = null;

  constructor(def: ExerciseDefinition, options: TrackerOptions = {}) {
    this.def = def;
    this.frontDef = def;
    const sv = def.sideView;
    this.sideDef = sv
      ? {
          ...def,
          view: "side",
          required: () => sv.joints.map((j) => idx(this.near, j)),
          metric: { ...def.metric, compute: (f) => sv.measure(f, this.near), perSide: (f, s) => (s === this.near ? sv.measure(f, s) : null) },
          faults: def.faults.filter((r) => sv.faults.includes(r.id)),
        }
      : null;
    this.opts = { baselineMs: 1500, minVisibility: 0.5, ...options };
    if (options.elbowDepth && def.id === "elbow-flexion") this.elbow = new ElbowDepth();
    this.repRule = def.reps
      ? {
          enter: 0.35,
          exit: 0.15,
          full: 0.85,
          partial: 0.5,
          minRepMs: 500,
          holdMs: 0,
          restAdapt: 0,
          plantedFeet: 0,
          trackedCycle: false,
          ...def.reps,
          ...(options.marchOneLeg && def.id === "marching" ? { corroborate: oneLegLift, minRepMs: 250 } : {}),
          ...(options.lungeAnyView && def.id === "forward-lunge" ? { attributeSide: aheadSide } : {}),
          ...(options.exerciseIdentity && def.id === "sit-to-stand" ? { restAdapt: 20, corroborate: hipRise } : {}),
          ...(options.exerciseIdentity && def.id === "marching" ? { restAdapt: 20 } : {}),
          proofs: [
            ...(options.marchOneLeg && def.id === "marching" ? [marchProof] : []),
            ...(options.lungeAnyView && def.id === "forward-lunge" ? [lungeProof] : []),
            ...(options.rightMovement ? proofsFor(def) : []),
            ...(options.exerciseIdentity ? identityProofsFor(def) : []),
          ],
          ...options.overrides?.reps,
        }
      : null;
    // FIX-10: clinician-set range. Only the target moves (toward or beyond rest); the start / return levels and the
    // corroboration stay, so a reduced range never lowers the bar for what counts as movement below the noise floor.
    if (this.repRule && options.range && options.range !== "standard") {
      const r = this.repRule;
      r.target = r.rest + (r.target - r.rest) * RANGE_FACTOR[options.range];
    }
    this.holdRule = def.hold ? { ...def.hold, ...options.overrides?.hold } : null;
    this.lockedSide = options.side ?? null;
    this.sideOpen = def.laterality === "unilateral" && def.view === "side" && !options.side;
    this.placed = !options.placement;
    this.footRoom = options.startFootRoom ?? null;
    this.framing = options.framing ?? "full";
    this.countPts = countingPoints(def, this.framing);
    this.formPts = formPoints(def, this.countPts);
    this.baselineDone = !def.metric.baselineOf;
    if (def.laterality === "alternating" && !this.repRule?.attributeSide) {
      this.machines = [new SideMachine("left"), new SideMachine("right")];
    }
  }

  private ensureMachines(f: PoseFrame): void {
    if (this.machines.length) {
      if (this.sideOpen) this.reconsiderSide(f);
      return;
    }
    const side = this.lockedSide ?? nearSide(f);
    if (this.def.laterality === "unilateral") this.lockedSide = side;
    this.machines = [new SideMachine(side)];
  }

  /**
   * R4 (camera reconciliation, 19 Dec 2026): a side-view one-sided exercise without a prescribed side chooses its side
   * when the exercise starts, not from the first frame. The first frame often shows the person facing the camera or a
   * close-up while the phone is set down; locking there picked the far, hidden side once they turned side-on (0 reps).
   * Until the first rep or hold starts, the side changes only when the other side is clearly more visible (SIDE_MARGIN)
   * for SIDE_SWITCH_MS; nothing is under way, so nothing measured is lost. Front-view exercises keep the first-frame
   * choice. Port of b9f5de0 (original line, never merged) with hysteresis; `lib/motion` is unchanged.
   */
  private sideOpen: boolean;
  private sideOtherSince: number | null = null;
  /** Diagnostics: side changes made before the first rep or hold. */
  sideRechosen = 0;
  private reconsiderSide(f: PoseFrame): void {
    const m = this.machines[0];
    if (!m || m.phase === "active" || m.holdStart !== null) return;
    const ids = (s: Side) => (s === "left"
      ? [LM.leftShoulder, LM.leftHip, LM.leftKnee, LM.leftAnkle, LM.leftElbow]
      : [LM.rightShoulder, LM.rightHip, LM.rightKnee, LM.rightAnkle, LM.rightElbow]);
    const other: Side = m.side === "left" ? "right" : "left";
    if (visibility(f, ids(other)) <= visibility(f, ids(m.side)) + SIDE_MARGIN) { this.sideOtherSince = null; return; }
    this.sideOtherSince ??= f.t;
    if (f.t - this.sideOtherSince < SIDE_SWITCH_MS) return;
    this.sideOtherSince = null;
    this.lockedSide = other;
    this.machines = [new SideMachine(other)];
    this.sideRechosen++;
  }

  /** FIX-15: one cycle detector with per-rep side attribution (RepRule.attributeSide). */
  private get attributed(): boolean {
    return this.def.laterality === "alternating" && !!this.repRule?.attributeSide;
  }

  /** For bilateral exercises viewed from the side (and attributed alternating ones), follow the near side each frame. */
  private sideFor(m: SideMachine, f: PoseFrame): Side {
    if ((this.def.laterality === "bilateral" || this.attributed) && !this.opts.side) return this.opts.sideContinuity ? this.continuousSide(m, f) : nearSide(f);
    return m.side;
  }

  /** Measurement-side continuity (TrackerOptions.sideContinuity). Called once per machine per frame. */
  private measured: Side | null = null;
  private otherSince: number | null = null;
  /** Brief pose losses handled by briefGapResume (diagnostics). */
  briefGapsKept = 0;
  /** Frame time of the last kept brief loss: the unseen-cycle rule below does not drop that rep again. */
  private briefKeptAt: number | null = null;
  /** Side changes made by the continuity rule (diagnostics). */
  sideSwitches = 0;
  private continuousSide(m: SideMachine, f: PoseFrame): Side {
    const near = nearSide(f);
    if (this.measured === null) { this.measured = near; return near; }
    const sideIds = (s: Side) => (s === "left"
      ? [LM.leftShoulder, LM.leftHip, LM.leftKnee, LM.leftAnkle, LM.leftElbow]
      : [LM.rightShoulder, LM.rightHip, LM.rightKnee, LM.rightAnkle, LM.rightElbow]);
    const other: Side = this.measured === "left" ? "right" : "left";
    const clearlyOther = visibility(f, sideIds(other)) > visibility(f, sideIds(this.measured)) + SIDE_MARGIN;
    if (!clearlyOther || m.phase === "active") { if (!clearlyOther) this.otherSince = null; return this.measured; }
    this.otherSince ??= f.t;
    if (f.t - this.otherSince >= SIDE_SWITCH_MS) { this.measured = other; this.otherSince = null; this.sideSwitches++; }
    return this.measured;
  }

  /** wholeRepIdentity: drop every measurement of a movement whose patient was not confirmed throughout. */
  private discardMovement(m: SideMachine, t: number, events: TrackerEvent[]): void {
    const side = this.def.laterality === "bilateral" ? null : m.side;
    const reason = "patient not confirmed for the whole rep";
    // Roll back the fault episodes that began during this movement (same side), and their counts.
    this.faultEpisodes = this.faultEpisodes.filter((e) => {
      const mine = e.startMs >= Math.min(m.moveT, m.startT) && e.startMs <= t && (e.side === null || e.side === side);
      if (mine && this.faultCounts[e.faultId]) {
        this.faultCounts[e.faultId]!--;
        if (!this.faultCounts[e.faultId]) delete this.faultCounts[e.faultId];
      }
      return !mine;
    });
    if (this.discarded.length < 500) this.discarded.push({ startMs: Math.min(m.moveT, m.startT), endMs: t, side, reason });
    this.lastRejection = reason;
    events.push({ type: "discarded", startMs: Math.min(m.moveT, m.startT), endMs: t, side, reason });
    m.resetRep();
  }

  /** Explicitly missing camera samples break timing evidence without fabricating a pose. */
  miss(): void {
    if (this.opts.wholeRepIdentity) this.missPending = true;
    for (const m of this.machines) {
      m.lastInZoneFrame = -1;
      m.lastFormFrame = -1;
    }
  }

  update(f: PoseFrame): TrackerEvent[] {
    if (this.elbow) f = this.elbow.apply(f);
    const events = this.updateCore(f);
    if (this.opts.measurementEpisodes && f.t === this.lastT) this.observe(f);
    return events;
  }

  /** Sprint 3 Day 1: one measurement-stream sample per side from what the tracker measured on this frame (read only). */
  private observe(f: PoseFrame): void {
    const held: { side: Side; sample: MeasureSample }[] = [];
    const rule = this.repRule;
    const doubt = !!(f.identityDoubt || f.reacquired);
    const looped = this.metricLoopT === f.t;
    for (const m of this.machines) {
      let reason: NotMeasuredReason | null = null;
      if (doubt) reason = "identity-doubt";
      else if (!looped) reason = this.status === "placing" || this.status === "calibrating" || this.status === "not-visible" || this.status === "wrong-view" ? this.status : "bridged";
      else if (m.value === null) reason = "no-value";
      // Sprint 3 Day 4 (O-1): this side's lowest required-joint visibility and the tracker's own body turn, per frame.
      let minVis = 1;
      for (const i of this.def.required(this.sideFor(m, f))) minVis = Math.min(minVis, f.image[i]?.visibility ?? 0);
      const sample: MeasureSample = { t: f.t, v: reason ? null : m.value, reason, confidence: this.lastVisibility, raw: reason ? null : m.rawValue, minVis, turn: this.turn ?? null };
      this.streamFrames++;
      if (reason) this.streamReasons[reason] = (this.streamReasons[reason] ?? 0) + 1;
      else this.streamMeasured++;
      this.opts.onMeasureSample?.(m.side, sample);
      if (!rule) continue;
      let fd = this.finders.get(m.side);
      if (!fd) {
        const o: EpisodeOptions = { direction: rule.target >= rule.rest ? 1 : -1, minMs: rule.minRepMs ?? 400, countRest: rule.rest, countTarget: rule.target, countFull: rule.full ?? 0.85,
          restOver: this.opts.robustEpisodes ? (from, to) => { const p = this.steadier?.still(from, to, m.side); return p ? this.steadyValue(p, m.side) : null; } : null,
          peakNear: this.opts.robustEpisodes ? (t, half) => {
            const vs = (this.steadier?.timesNear(t, 150) ?? []).map((x) => { const p = this.steadier!.fitAt(x, half); return p ? this.steadyValue(p, m.side) : null; });
            return vs.length && vs.every((v) => v !== null) ? (rule.target >= rule.rest ? Math.max(...vs as number[]) : Math.min(...vs as number[])) : null;
          } : null };
        fd = this.opts.robustEpisodes ? new RobustEpisodeFinder(m.side, o, this.machines.length > 1) : new EpisodeFinder(m.side, o);
        this.finders.set(m.side, fd);
      }
      if (this.opts.robustEpisodes) held.push({ side: m.side, sample });
      else fd.push(sample);
    }
    if (!this.opts.robustEpisodes || !held.length) return;
    // Sprint 3C: the same metric on joints steadied before the angle is worked out; a frame that was not measured stays so.
    this.steadier ??= new JointSteadier((_, average, fit, sides) => {
      for (const h of sides) {
        const at = (p: PoseFrame) => (h.sample.reason ? null : this.steadyValue(p, h.side));
        this.finders.get(h.side)!.push({ ...h.sample, v: at(average) ?? h.sample.v, raw: at(fit) });
      }
    }, smoothHalfMs(rule?.minRepMs ?? 400));
    this.steadier.push(f, held, doubt);
  }
  /** Sprint 3C: the exercise's metric on steadied joints. An exercise done with both sides together, seen from the front with
   * both sides clear, uses the average of the two: "the nearer side" flips from frame to frame there. */
  private steadyValue(p: PoseFrame, side: Side): number | null {
    const one = (s: Side) => { const v = this.def.metric.compute(p, s, { baseline: this.baseline.get(side) ?? null }); return v !== null && Number.isFinite(v) ? v : null; };
    if (this.def.laterality !== "bilateral") return one(side);
    const clear = (["left", "right"] as const).every((s) => this.def.required(s).every((i) => (p.image[i]?.visibility ?? 0) >= 0.5));
    if (clear && Math.abs(this.turn ?? 0) <= 30) { const l = one("left"), r = one("right"); if (l !== null && r !== null) return (l + r) / 2; }
    return one(this.opts.side ?? nearSide(p));
  }
  private steadier: JointSteadier<{ side: Side; sample: MeasureSample }[]> | null = null;

  private updateCore(f: PoseFrame): TrackerEvent[] {
    const events: TrackerEvent[] = [];
    // Never let a duplicated or delayed camera result rewind a live movement.
    if (!Number.isFinite(f.t) || (this.frames > 0 && f.t <= this.lastT)) return events;
    if (this.firstT === null) this.firstT = f.t;
    if (this.opts.wholeRepIdentity) {
      // A missing frame lies between the last frame seen and this one; a doubted or re-acquired frame is this one.
      if (this.missPending && this.frames > 0) this.identityDoubts.push((this.lastT + f.t) / 2);
      if (f.identityDoubt || f.reacquired) this.identityDoubts.push(f.t);
      this.missPending = false;
      if (this.identityDoubts.length > 1000) this.identityDoubts.splice(0, this.identityDoubts.length - 1000);
    }
    const dt = this.frames > 0 ? Math.min(f.t - this.lastT, 200) : 0;
    if (this.frames > 0) {
      const iv = Math.round(f.t) - Math.round(this.lastT);
      const seen = Math.min(iv, COVERAGE_FRAME_MS);
      this.coverageMs[this.status] += seen;
      this.coverageMs.untracked += iv - seen;
      if (f.t - this.lastT >= TRACKING_GAP_MS) this.trackingGaps++;
    }
    if (f.reacquired) this.reacquisitions++;
    if (this.frames > 0 && (f.reacquired || f.t - this.lastT >= TRACKING_GAP_MS)) {
      // A new subject epoch can begin sooner than the normal gap timeout.
      // Practice has no placement pause to discard a half-finished cycle.
      const gap = f.t - this.lastT;
      const brief = !!this.opts.briefGapResume && !!f.briefGap && !f.reacquired && gap < BRIEF_GAP_MAX_MS;
      if (this.repRule && brief) {
        // Keep only a rep that already went deep enough; it still needs the return to rest, seen after the loss.
        for (const m of this.machines) if (!(m.phase === "active" && m.peakP >= this.repRule.full)) this.abandonRep(m, events);
        this.briefGapsKept++;
        this.briefKeptAt = f.t;
      } else if (this.repRule && (gap >= TRACKING_GAP_MS || this.opts.resetCycleOnReacquisition)) this.abandonAfterGap(events);
      if (this.holdRule) for (const m of this.machines) this.breakHold(m, events);
    }
    this.lastT = f.t;
    this.frames++;
    this.ensureMachines(f);
    // FIX-10: corroboration reference from every frame (including while being placed, standing in the start position),
    // so the first rep after placement has one too.
    if (f.reacquired) this.corrRecent = [];
    const cref = this.repRule?.corroborate?.reference(f);
    if (cref !== null && cref !== undefined && Number.isFinite(cref)) {
      this.corrRecent.push({ t: f.t, v: cref });
      while (this.corrRecent.length && this.corrRecent[0]!.t < f.t - 3000) this.corrRecent.shift();
    }

    // Person re-acquisition (13 Dec): identity is not established by re-acquisition, so counting pauses and needs a
    // fresh readiness confirmation: the existing re-placement (start position for REPLACE_IN_MS, then the rest zone).
    // Reps and holds already recorded are kept; the rep under way was already dropped by the gap rule above.
    if (f.reacquired) {
      this.placeSince = null;
      if (this.opts.reacquiredReference && this.baseline.size) this.priorBaseline = new Map(this.baseline);
      this.priorMatchSince = null;
      this.baseline.clear();
      this.baselineSamples.clear();
      this.lastBaselineSample = this.baselineStart = null;
      this.baselineDone = !this.def.metric.baselineOf;
      for (const m of this.machines) {
        m.restMeasures.clear();
        m.lastTop = null;
        m.restP = 0;
      }
      if (this.opts.placement && this.placed) this.pausePlacement(events, null);
      else for (const m of this.machines) { m.rearm = true; m.rearmHold = null; }
    }

    // Placement gate: whole body in the box, in the starting position.
    if (this.opts.placement && !this.stepPlacement(f, events)) {
      this.status = "placing";
      return events;
    }

    // Phase 3: a front-view exercise with a side-view variant switches measurement when seen side-on (before the
    // visibility gate, which otherwise rejects the far limbs hidden behind the near ones).
    if (this.sideDef) this.stepSideMode(f);

    // Visibility gate.
    const req = new Set<number>();
    for (const m of this.machines) for (const i of this.def.required(this.sideFor(m, f))) req.add(i);
    const vis = visibility(f, [...req]);
    this.lastVisibility = vis;
    // Every required joint must be on screen: a joint MediaPipe has to guess gives false angles.
    this.missing = hiddenLandmarks(f, [...req]);
    const seenNow = vis >= this.opts.minVisibility && this.missing.length === 0;
    // Persistence gate: a joint that drops out for a few frames doesn't stop tracking or trigger
    // "I can't see your ..."; those frames are skipped quietly.
    let visible = seenNow;
    // P3.1: only guard-suspect joints missing -> bridge quietly for suspectGraceMs (no measurement on these frames).
    const suspectOnly = !seenNow && !!f.suspect?.length && this.missing.length > 0 && this.missing.every((i) => f.suspect!.includes(i));
    if (!suspectOnly) this.suspectSince = null;
    if (suspectOnly && this.wasVisible && (this.opts.suspectGraceMs ?? 0) > 0) {
      this.suspectSince ??= f.t;
      if (f.t - this.suspectSince < this.opts.suspectGraceMs!) { this.suspectBridged++; return events; }
    }
    if (seenNow) {
      this.hiddenSince = null;
      this.hiddenFrames = 0;
    } else if (this.wasVisible) {
      this.hiddenSince ??= f.t;
      this.hiddenFrames++;
      if (f.t - this.hiddenSince < HIDDEN_GRACE_MS || this.hiddenFrames < HIDDEN_GRACE_FRAMES) return events;
    }
    if (visible !== this.wasVisible) {
      events.push({ type: "visibility", ok: visible, missing: this.missing });
      this.wasVisible = visible;
    }
    if (!visible) {
      this.status = "not-visible";
      return events;
    }
    this.visibleFrames++;

    // Orientation gate: a side-on exercise measured from the front (or vice versa) gives nonsense numbers.
    this.turn = this.def.viewTurn === "trunk" ? trunkTurn(f) : bodyTurn(f);
    if (this.turn !== null && !this.sideDef && !(this.opts.lungeAnyView && this.def.id === "forward-lunge")) {
      const wrong = this.def.view === "side" ? this.turn < SIDE_MIN_TURN : this.turn > FRONT_MAX_TURN;
      if (wrong) {
        this.rightViewSince = null;
        if (this.wrongViewSince === null) this.wrongViewSince = f.t;
      } else {
        this.wrongViewSince = null;
        if (this.rightViewSince === null) this.rightViewSince = f.t;
      }
      if (!this.wrongView && this.wrongViewSince !== null && f.t - this.wrongViewSince >= VIEW_DEBOUNCE_MS) {
        this.wrongView = true;
        events.push({ type: "view", ok: false, want: this.def.view });
      } else if (this.wrongView && this.rightViewSince !== null && f.t - this.rightViewSince >= VIEW_DEBOUNCE_MS / 2) {
        this.wrongView = false;
        events.push({ type: "view", ok: true, want: this.def.view });
        // VP2/VP3 (12 Dec): the rep machines saw nothing while the view was rejected. A rep under way whose cycle went
        // unseen for TRACKING_GAP_MS (the Defect A/E rule) is not completed from the next frame: it is kept as an
        // unverified attempt and rest must be seen before the next rep. Shorter interruptions continue (VP1).
        if (this.repRule) {
          for (const m of this.machines) {
            if (m.phase !== "active" || m.lastStepT === null) continue;
            const unseen = f.t - m.lastStepT;
            if (unseen >= TRACKING_GAP_MS) this.abandonRep(m, events, `movement not observed: camera angle lost for ${(unseen / 1000).toFixed(1)} s`);
          }
        }
      }
    }
    if (this.wrongView) {
      this.status = "wrong-view";
      return events;
    }

    // Neutral baseline capture.
    if (!this.baselineDone) {
      this.status = "calibrating";
      if (this.priorBaseline && this.readsPriorBaseline(f)) {
        this.priorMatchSince ??= f.t;
        if (f.t - this.priorMatchSince >= REFERENCE_MATCH_MS) {
          for (const [side, v] of this.priorBaseline) this.baseline.set(side, v);
          this.priorBaseline = null;
          this.priorMatchSince = null;
          this.baselineDone = true;
          events.push({ type: "baseline-ready" });
          return events;
        }
      } else this.priorMatchSince = null;
      if (this.lastBaselineSample === null || f.t - this.lastBaselineSample > 500) {
        this.baselineStart = null;
        this.baselineSamples.clear();
      }
      this.lastBaselineSample = f.t;
      if (this.baselineStart === null) this.baselineStart = f.t;
      for (const m of this.machines) {
        const s = this.sideFor(m, f);
        const v = this.def.metric.baselineOf?.(f, s);
        if (v !== null && v !== undefined && Number.isFinite(v)) {
          const arr = this.baselineSamples.get(m.side) ?? [];
          arr.push(v);
          this.baselineSamples.set(m.side, arr);
        }
      }
      if (f.t - this.baselineStart >= this.opts.baselineMs) {
        const taken = new Map<Side, number>();
        let usable = true;
        for (const m of this.machines) {
          const arr = this.baselineSamples.get(m.side);
          if (!arr || arr.length < (this.opts.baselineMs > 0 ? 3 : 1)) { usable = false; continue; }
          const mid = median(arr);
          const toUnit = this.def.metric.baselineDelta ? (d: number) => this.def.metric.baselineDelta!(f, d) : undefined;
          // reacquiredReference attempt 2: while the pre-re-acquisition reference is held, a fresh capture must be still
          // throughout (every sample within tolerance), so a window spanning part of a movement is not taken.
          const share = this.priorBaseline ? 1 : 0.8;
          if (!steadyStart(arr, mid, this.def.metric.unit, toUnit, share) || Math.abs(mid) > (this.def.metric.baselineLimit ?? Infinity)) usable = false;
          taken.set(m.side, mid);
        }
        if (!usable) {
          // Moving, or not in the start position (e.g. still looking aside): take it again.
          this.baselineStart = f.t;
          this.baselineSamples.clear();
          events.push({ type: "baseline-retry" });
          return events;
        }
        for (const [s, v] of taken) this.baseline.set(s, v);
        this.priorBaseline = null;
        this.baselineDone = true;
        events.push({ type: "baseline-ready" });
      }
      return events;
    }

    // Defect A (attempt 2): measured from the last frame the reps could be counted on, so a gap in frames, joints out of
    // view, the wrong view or being out of place all count as a tracking gap.
    let anyActive = false;
    let anyHolding = false;
    this.metricLoopT = f.t;
    for (const m of this.machines) {
      const side = this.sideFor(m, f);
      let v = this.def.metric.compute(f, side, { baseline: this.baseline.get(m.side) ?? null });
      if (v !== null && Number.isFinite(v) && this.restFloorStep(m, f, side, v)) v = this.def.metric.compute(f, side, { baseline: this.baseline.get(m.side) ?? null });
      m.value = v !== null && Number.isFinite(v) ? v : null;
      if (m.value === null) continue;
      m.rawValue = null;
      if (this.opts.peakRefinement && f.unsmoothed) {
        const rv = this.def.metric.compute({ ...f, image: f.unsmoothed.image, world: f.unsmoothed.world }, side, { baseline: this.baseline.get(m.side) ?? null });
        m.rawValue = rv !== null && Number.isFinite(rv) ? rv : null;
        if (this.opts.repLocalReference && this.def.metric.restFloor && m.phase === "rest" && m.rawValue !== null) {
          m.restRawS.push({ t: f.t, v: m.rawValue });
          while (m.restRawS.length && f.t - m.restRawS[0]!.t > 1500) m.restRawS.shift();
        }
      }

      if (this.holdRule && m.holdStart !== null && f.t - m.lastInZone >= TRACKING_GAP_MS)
        this.breakHold(m, events);
      this.updateSecondary(m, f, side);
      this.evaluateFaults(m, f, side, dt, events);

      if (this.repRule) {
        this.stepReps(m, f.t, events, f);
        if (m.phase === "active") anyActive = true;
      }
      if (this.holdRule) {
        if (this.stepHold(m, f.t, events, f)) anyHolding = true;
      }
    }
    if (anyActive || anyHolding) this.activeMs += dt;
    // R4: the first rep or hold under way fixes the side for the rest of the set.
    if (anyActive || anyHolding) this.sideOpen = false;
    this.status = anyHolding ? "holding" : anyActive ? "active" : "ready";
    return events;
  }

  /** reacquiredReference: every tracked side reads within the steadiness tolerance of the reference held before. */
  private readsPriorBaseline(f: PoseFrame): boolean {
    const prior = this.priorBaseline;
    if (!prior || !this.machines.length) return false;
    const tol = steadyTolerance(this.def.metric.unit);
    const toUnit = this.def.metric.baselineDelta ? (d: number) => this.def.metric.baselineDelta!(f, d) : (d: number) => d;
    return this.machines.every((m) => {
      const old = prior.get(m.side);
      const v = this.def.metric.baselineOf?.(f, this.sideFor(m, f));
      return old !== undefined && v !== null && v !== undefined && Number.isFinite(v) && Math.abs(toUnit(v - old)) <= tol;
    });
  }

  /**
   * Returns whether the person is in place (counting allowed). Fix 2.2: only the landmarks this exercise counts with
   * must be in frame (presence or position, see framing.ts), and the same test is used to pause and to resume.
   */
  private stepPlacement(f: PoseFrame, events: TrackerEvent[]): boolean {
    const pos = this.def.position;
    const inFrame = framingIssue(f, this.countPts, pos, this.def.view);
    // Foot room is checked before the first placement only: an active set is never interrupted by it.
    const issue = inFrame ?? (!this.placed && !this.everPlaced && this.footRoom !== null ? footRoomIssue(f, this.countPts, this.footRoom, this.def.view) : null);
    this.framingNow = issue;
    this.formUnseen = this.formPts.filter((i) => outAt(f, i, pos) !== null);
    const gapBefore = this.placeLastT === null ? 0 : f.t - this.placeLastT;
    this.placeLastT = f.t;
    if (!this.placed) {
      // Initial placement also needs continuous evidence, not two snapshots around a stall.
      if (gapBefore > (this.everPlaced ? REPLACE_MAX_GAP_MS : 500)) this.placeSince = null;
      if (issue === null && inStartPosition(f, pos, this.framing)) {
        this.issueSince = null;
        this.placeSince ??= f.t;
        if (f.t - this.placeSince >= (this.everPlaced ? REPLACE_IN_MS : PLACE_IN_MS)) {
          // Camera sprint C (attempt 2): back in place, a rep starts only once the rest zone has been seen.
          if (!this.everPlaced && this.opts.unseenPeakFirstRep) this.firstCycleWatch = true;
          if (this.everPlaced || this.opts.restBeforeFirstRep) for (const m of this.machines) { m.rearm = true; m.rearmHold = null; }
          this.placed = true;
          this.everPlaced = true;
          this.outSince = null;
          this.announced = null;
          events.push({ type: "placement", ok: true });
        }
      } else {
        this.placeSince = null;
        // Guidance while waiting: say it again only when what is out changes, and the change lasts a second.
        if (issue && !sameIssue(issue, this.announced)) {
          this.issueSince ??= f.t;
          if (f.t - this.issueSince >= PLACE_IN_MS) {
            this.announced = issue;
            this.issueSince = null;
            events.push({ type: "framing", issue });
          }
        } else this.issueSince = null;
      }
      return this.placed;
    }
    if (issue === null) {
      this.outSince = null;
      return true;
    }
    this.outSince ??= f.t;
    if (f.t - this.outSince < PLACE_OUT_MS) return true;
    // Out of the box: pause, and drop the rep or hold that was under way.
    this.pausePlacement(events, issue);
    return false;
  }

  /** Pause for re-placement: drop the rep or hold under way (holds of 1 s or more are closed as broken). */
  private pausePlacement(events: TrackerEvent[], issue: FramingIssue | null): void {
    this.placed = false;
    this.placeSince = null;
    this.issueSince = null;
    this.announced = issue;
    for (const m of this.machines) {
      m.phase = "rest";
      m.resetRep();
      m.livePhase = "rest";
      m.restBuf = [];
      m.cycleBuf = [];
      m.statBuf = [];
      m.shadow = null;
      this.breakHold(m, events);
    }
    events.push({ type: "placement", ok: false, issue });
  }

  private updateSecondary(m: SideMachine, f: PoseFrame, side: Side): void {
    const active = m.phase === "active" || m.holdStart !== null;
    if (!active || !this.def.secondary) return;
    for (const s of this.def.secondary) {
      const v = s.compute(f, side);
      if (v === null || !Number.isFinite(v)) continue;
      const acc = m.secondary.get(s.id) ?? { value: NaN, n: 0, sum: 0, sumSq: 0 };
      acc.n++;
      acc.sum += v;
      acc.sumSq += v * v;
      if (s.keep === "min") acc.value = Number.isNaN(acc.value) ? v : Math.min(acc.value, v);
      else if (s.keep === "max") acc.value = Number.isNaN(acc.value) ? v : Math.max(acc.value, v);
      else {
        const mean = acc.sum / acc.n;
        acc.value = Math.sqrt(Math.max(0, acc.sumSq / acc.n - mean * mean));
      }
      m.secondary.set(s.id, acc);
    }
  }

  private evaluateFaults(m: SideMachine, f: PoseFrame, side: Side, dt: number, events: TrackerEvent[]): void {
    const moving = m.phase === "active" || m.holdStart !== null;
    // Debounce only consecutive observations of the same limb. Keep the
    // speech cooldown across gaps, but discard the old correction evidence.
    const elapsed = m.lastFormTime === null ? 0 : f.t - m.lastFormTime;
    const consecutive = m.lastFormFrame === this.frames - 1 && elapsed > 0 &&
      elapsed <= FAULT_DEBOUNCE_MS / 2 && m.lastFormSide === side && !f.reacquired;
    if (f.reacquired || m.lastFormSide !== side || elapsed >= TRACKING_GAP_MS) m.restMeasures.clear();
    m.lastFormFrame = this.frames;
    m.lastFormTime = f.t;
    m.lastFormSide = side;
    const viewOK = this.turn !== null && Number.isFinite(this.turn) &&
      (this.def.view === "side" ? this.turn >= SIDE_MIN_TURN : this.turn <= FRONT_MAX_TURN);
    for (const rule of this.def.faults) {
      const st = m.faults.get(rule.id) ?? { since: null, frames: 0, active: false, lastCue: -Infinity };
      if (!consecutive) {
        this.closeEpisode(st);
        st.active = false;
        st.frames = 0;
        st.since = null;
      }
      const applies = rule.phase === "any" || moving;
      const ids = rule.uses?.(side) ?? this.def.required(side);
      let hit = false;
      let seen = viewOK && !f.reacquired && reliable(f, ids) && ids.every(i => {
        const p = f.image[i], w = f.world[i];
        return p && w && !f.suspect?.includes(i) && Number.isFinite(p.visibility ?? 1) &&
          Number.isFinite(p.presence ?? 1) && Number.isFinite(p.x + p.y + p.z) &&
          Number.isFinite(w.x + w.y + w.z);
      });
      try {
        if (seen && rule.assessable) seen = rule.assessable(f, side);
        if (seen && rule.measure) {
          const v = rule.measure(f, side);
          const rest = m.restMeasures.get(rule.id) ?? [];
          if (v === null || !Number.isFinite(v)) seen = false;
          else if (!moving) {
            rest.push(v);
            if (rest.length > 15) rest.shift();
            m.restMeasures.set(rule.id, rest);
          } else if (rest.length < 5) seen = false;
          else if (applies) hit = v - median(rest) > (rule.rise ?? 0);
        } else if (seen && applies) hit = rule.test(f, side);
      } catch {
        seen = false;
      }
      if (m.phase === "active") {
        const c = m.checkSeenMs.get(rule.id) ?? [0, 0];
        if (consecutive) c[seen ? 0 : 1] += dt;
        else c[1] += Math.max(0, elapsed);
        m.checkSeenMs.set(rule.id, c);
        const run = m.checkRun.get(rule.id) ?? { since: null, frames: 0, enough: false };
        if (!seen) { run.since = null; run.frames = 0; }
        else if (!consecutive || run.since === null) { run.since = f.t; run.frames = 1; }
        else run.frames++;
        if (run.since !== null && f.t - run.since >= FAULT_DEBOUNCE_MS && run.frames >= FAULT_MIN_FRAMES) run.enough = true;
        m.checkRun.set(rule.id, run);
      }
      if (hit) {
        if (st.since === null) st.since = f.t;
        st.frames++;
        if (!st.active && f.t - st.since >= FAULT_DEBOUNCE_MS && st.frames >= FAULT_MIN_FRAMES) {
          st.active = true;
          this.faultCounts[rule.id] = (this.faultCounts[rule.id] ?? 0) + 1;
          st.episode = {
            faultId: rule.id, side: this.def.laterality === "bilateral" ? null : m.side,
            attempt: this.reps.length + this.holds.length + 1, startMs: st.since, endMs: null,
            joints: [...(rule.highlight?.(side) ?? ids)], severity: rule.severity,
          };
          this.faultEpisodes.push(st.episode);
        }
        st.lastHit = f.t;
        if (st.active) {
          m.faultsInRep.add(rule.id);
          if (m.phase === "active") m.faultMs.set(rule.id, (m.faultMs.get(rule.id) ?? 0) + dt);
          if (f.t - st.lastCue >= FAULT_CUE_INTERVAL_MS) {
            st.lastCue = f.t;
            events.push({ type: "fault", side: this.def.laterality === "bilateral" ? null : m.side, fault: rule });
          }
        }
      } else if (this.opts.formNeedsSight && !seen && consecutive) {
        // formNeedsSight attempt 2: a frame the check cannot judge pauses the confirmation instead of resetting it.
      } else {
        this.closeEpisode(st);
        st.since = null;
        st.frames = 0;
        st.active = false;
      }
      m.faults.set(rule.id, st);
    }
  }

  private closeEpisode(st: FaultState): void {
    if (st.episode && st.episode.endMs === null) st.episode.endMs = st.lastHit ?? st.episode.startMs;
    st.episode = undefined;
  }

  private openFaultJoints(): Record<string, number[]> {
    const out: Record<string, number[]> = {};
    for (const e of this.faultEpisodes) if (e.endMs === null) out[e.faultId] = [...new Set([...(out[e.faultId] ?? []), ...e.joints])];
    return out;
  }

  /** Form faults confirmed right now (open episodes): the joints a live screen may highlight. */
  activeFaults(): FaultEpisode[] {
    return this.faultEpisodes.filter((e) => e.endMs === null).map((e) => ({ ...e, joints: [...e.joints] }));
  }

  private progressOf(v: number): number {
    const r = this.repRule ?? { rest: 0, target: this.holdRule?.threshold ?? 1 };
    const span = r.target - r.rest;
    if (span === 0) return 0;
    return (v - r.rest) / span;
  }

  /**
   * RepRule.restAdapt. Some metrics never read their nominal resting value for some people or pose
   * models: on real front-view squat videos a visibly straight standing knee read 142-157 deg in 3D
   * (rest 168), so the rep never "returned" and later reps were not counted at all. When the metric
   * holds still near the top (1 s within 8 units, no further than restAdapt from `rest`), that value
   * becomes the person's resting value for the start/return thresholds. A steadier, more extended
   * rest moves it back. Depth targets are untouched.
   */
  private learnRest(m: SideMachine, t: number, p: number): void {
    const r = this.repRule!;
    const span = Math.abs(r.target - r.rest);
    if (!r.restAdapt || span === 0) return;
    const buf = m.recentP;
    buf.push({ t, p });
    while (buf.length && buf[0]!.t < t - REST_STEADY_MS) buf.shift();
    if (t - buf[0]!.t < REST_STEADY_MS * 0.9) return;
    let lo = Infinity, hi = -Infinity, sum = 0;
    for (const x of buf) { lo = Math.min(lo, x.p); hi = Math.max(hi, x.p); sum += x.p; }
    const maxP = r.restAdapt / span;
    if ((hi - lo) * span > REST_STEADY || hi > r.exit + maxP) return;
    m.restP = Math.max(0, Math.min(maxP, sum / buf.length));
  }

  /**
   * Defect A: drop the rep under way (no rep, no partial) and wait for the rest zone before the next one. Attempt 3: a rep
   * already completed before the gap is kept, and the person's own return level, held still, also re-arms.
   */
  private abandonAfterGap(events: TrackerEvent[]): void {
    for (const m of this.machines) this.abandonRep(m, events);
  }

  /**
   * Defect A attempt 3: this person's own return level, progress. A rest-side turning point is accepted up to the level
   * of their last completed rep's top (or the rest zone, if higher) plus REST_STEADY units (the engine's existing
   * "same resting position" tolerance), never beyond the restAdapt band in which the continuous-rep rule already accepts
   * a top. Exercises without restAdapt: the rest zone, unchanged.
   */
  private returnLevel(m: SideMachine, exitP: number): number {
    const r = this.repRule!;
    const span = Math.abs(r.target - r.rest);
    if (!r.restAdapt || span === 0) return exitP;
    const band = r.exit + r.restAdapt / span;
    return Math.max(exitP, Math.min(band, Math.max(exitP, m.lastTop ?? -Infinity) + REST_STEADY / span));
  }

  /**
   * Defect A attempt 3: was the rep under way already complete before the interruption? It went deep enough, came back
   * to the person's own return level, and had stopped there (no further return of LIVE_RISE in the last LIVE_PEAK_MS
   * seen, the live-phase rule for "the movement stopped"). Returns the time it got back, or null.
   */
  private returnedBeforeGap(m: SideMachine): number | null {
    const r = this.repRule!;
    if (m.phase !== "active" || !r.restAdapt || m.peakP < r.partial || !Number.isFinite(m.troughP)) return null;
    if (m.troughP > this.returnLevel(m, r.exit + m.restP)) return null;
    const last = m.samples[m.samples.length - 1];
    if (!last) return null;
    // Already at the turning level LIVE_PEAK_MS before the last frame seen.
    const deepest = this.peakTime(m);
    const settled = m.samples.some((x) => x.t >= deepest && x.t <= last.t - LIVE_PEAK_MS && x.p <= m.troughP + LIVE_RISE);
    return settled ? m.troughT : null;
  }

  /** Time of the deepest frame of the rep under way. */
  private peakTime(m: SideMachine): number {
    let best = m.samples[0];
    for (const x of m.samples) if (best && x.p > best.p) best = x;
    return best ? best.t : m.startT;
  }

  private abandonRep(m: SideMachine, events: TrackerEvent[], unseenReason?: string): void {
    // Defect A attempt 3: a rep whose whole cycle was seen before the interruption is completed where it got back; the
    // unseen time adds nothing to it (A3-14). Anything else is dropped as before.
    const back = this.returnedBeforeGap(m);
    if (back !== null) {
      m.lastTop = m.troughP;
      m.samples = m.samples.filter((x) => x.t <= back);
      m.feetS = m.feetS.filter((x) => x.t <= back);
      this.closeRep(m, back, events);
    } else if (unseenReason !== undefined && m.phase === "active" && m.lastStepT !== null && m.peakP >= this.repRule!.partial) {
      // Only a movement that reached partial range before it went unseen is kept as an attempt; smaller starts are
      // dropped as the gap rule always did (no attempt is invented from noise).
      this.closeRep(m, m.lastStepT, events, unseenReason);
    }
    m.phase = "rest";
    m.livePhase = "rest";
    m.resetRep();
    m.shadow = null;
    m.restBuf = [];
    m.cycleBuf = [];
    m.statBuf = [];
    m.rearm = true;
    m.rearmHold = null;
  }

  /**
   * Phase 3: side-on (turn above FRONT_MAX_TURN for VIEW_DEBOUNCE_MS) -> the side-view variant on the nearer side;
   * back below the limit minus SIDE_MODE_HYSTERESIS for as long -> the front definition. Never switches during a rep or
   * hold, so one rep is measured one way. Turn from depth when available, else from the shoulder width in the picture.
   */
  /** sideModeUnassessed (D-FORM-2): front-definition checks the current side-on variant does not run; empty otherwise. */
  private notRunHere(): string[] {
    if (!this.opts.sideModeUnassessed || this.def === this.frontDef) return [];
    const run = new Set(this.def.faults.map((r) => r.id));
    return this.frontDef.faults.map((r) => r.id).filter((id) => !run.has(id));
  }

  private stepSideMode(f: PoseFrame): void {
    const t = bodyTurn(f) ?? imageTurn(f);
    if (t === null) return;
    const want = this.sideMode ? t >= FRONT_MAX_TURN - SIDE_MODE_HYSTERESIS : t > FRONT_MAX_TURN;
    if (want === this.sideMode) { this.sideModeSince = null; return; }
    this.sideModeSince ??= f.t;
    if (f.t - this.sideModeSince < VIEW_DEBOUNCE_MS) return;
    if (this.machines.some((m) => m.phase === "active" || m.holdStart !== null)) return;
    this.sideModeSince = null;
    this.sideMode = want;
    if (want) this.near = nearSide(f);
    this.def = want ? this.sideDef! : this.frontDef;
  }

  private stepReps(m: SideMachine, t: number, events: TrackerEvent[], f: PoseFrame): void {
    const r = this.repRule!;
    // Defect E attempt 4: a rep whose cycle went unseen for TRACKING_GAP_MS has no evidence it happened.
    if (r.trackedCycle && m.phase === "active" && m.lastStepT !== null && t - m.lastStepT >= TRACKING_GAP_MS && this.briefKeptAt !== f.t) this.abandonRep(m, events);
    m.lastStepT = t;
    const v = m.value!;
    const p = this.progressOf(v);
    m.progress = p;
    this.learnRest(m, t, p);
    const exitP = r.exit + m.restP;
    const enterP = Math.max(r.enter, exitP + REST_HYSTERESIS);
    // Phase 4 UN: stationary windows, independent of the rep state (analysis only).
    const sig: SignalSample = { t, v, p, ok: reliable(f, this.def.required(this.sideFor(m, f))) };
    this.stepStationary(m, sig, exitP);
    // Fast reps attempt 3: a return seen on the previous frame is confirmed unless this frame jumped straight back to
    // the start level or above (a one-frame dip: a spike, the same rep continues). The rep ends at the return frame and
    // this frame is handled as a rest frame, exactly as it was before the confirmation existed.
    if (m.phase === "active" && m.returnT !== null) {
      if (p >= enterP) m.returnT = null;
      else {
        const back = m.returnT;
        this.closeRep(m, back, events);
        m.phase = "rest";
        m.livePhase = "rest";
        m.restBuf = [];
        m.cycleBuf = [];
        m.lastRestT = back;
      }
    }
    if (m.phase === "rest") {
      // Phase 4 AV: frames since the previous cycle, for the cycle start.
      m.cycleBuf.push(sig);
      while (m.cycleBuf.length && m.cycleBuf[0]!.t < t - CYCLE_LOOKBACK_MS) m.cycleBuf.shift();
      // TR2: the person's own resting value, from the last REST_WINDOW_MS before a rep.
      // Phase 4 attempt 2 (BM6): only frames in the rest zone (progress at or below the exit level), so the start of the
      // movement toward the rep's start level does not pull the resting value (seen on shallow reps).
      if (p <= exitP) {
        m.lastRestT = t;
        m.restBuf.push({ t, v });
        while (m.restBuf.length && m.restBuf[0]!.t < t - REST_WINDOW_MS) m.restBuf.shift();
        const c = r.corroborate?.reference(f);
        if (c !== null && c !== undefined && Number.isFinite(c)) {
          m.corrRef.push(c);
          if (m.corrRef.length > 45) m.corrRef.shift();
        }
      }
      this.stepShadow(m, f, t, enterP, exitP, events);
      if (m.rearm && p <= exitP) m.rearm = false;
      else if (m.rearm) {
        // Defect A attempt 3: or once the person has held still for LIVE_PEAK_MS at their own return level (frames after
        // the interruption only; the first pose seen is never enough on its own).
        const span = Math.abs(r.target - r.rest);
        const h = m.rearmHold;
        if (p > this.returnLevel(m, exitP)) m.rearmHold = null;
        else if (!h || (Math.max(h.hi, p) - Math.min(h.lo, p)) * span > REST_STEADY) m.rearmHold = { t, lo: p, hi: p };
        else {
          h.lo = Math.min(h.lo, p);
          h.hi = Math.max(h.hi, p);
          if (t - h.t >= LIVE_PEAK_MS) m.rearm = false;
        }
      }
      if (p >= enterP && !m.rearm) {
        m.phase = "active";
        m.startT = t;
        m.resetRep();
        // Include a short observed rise out of rest in the duration. Keep
        // the normal entry threshold, minimum duration and return guards.
        if (this.opts.squatOnset && this.def.id === "squat" && sig.ok) {
          let next = sig;
          for (let k = m.cycleBuf.length - 2; k >= 0; k--) {
            const prev = m.cycleBuf[k]!;
            if (!prev.ok || prev.t >= next.t || next.t - prev.t > 120 ||
                t - prev.t > 160 || prev.p <= exitP || prev.p >= next.p) break;
            m.samples.unshift({ ...prev });
            m.startT = prev.t;
            next = prev;
          }
        }
        m.shadow = null;
        m.restValue = m.restBuf.length >= 3 ? medianOf(m.restBuf.map((x) => x.v)) : null;
        // Fast reps attempt 3: the minimum duration covers the whole movement, from the last rest-zone frame.
        m.moveT = m.startT - m.lastRestT <= CYCLE_LOOKBACK_MS ? Math.min(m.lastRestT, m.startT) : m.startT;
      } else {
        m.livePhase = "rest";
      }
    }
    if (m.phase === "active") {
      m.samples.push(this.sampleOf(m, f, t, v, p));
      if (m.rawValue !== null) m.rawS.push({ t, v: m.rawValue });
      if (r.attributeSide) m.sideVotes.push({ p, s: r.attributeSide(f) });
      if (this.opts.lungeAnyView && this.attributed) {
        const g = f.unsmoothed ? { ...f, image: f.unsmoothed.image, world: f.unsmoothed.world } : f;
        m.knees.push({ t, left: joint(g, "left", "Hip", "Knee", "Ankle") ?? NaN, right: joint(g, "right", "Hip", "Knee", "Ankle") ?? NaN });
      }
      if (this.opts.exerciseIdentity && p > m.jointAt[0]) { const a = anatomical(this.def.id, f, this.sideFor(m, f)); if (a !== null) m.jointAt = [p, a]; }
      if (p >= r.partial) r.proofs?.forEach((q, i) => { const a = q.test(f, this.sideFor(m, f)); if (a !== null) (m.proof[i] ??= [0, 0])[a ? 0 : 1]++; });
      if (r.fastBilateral) {
        const [a, b] = r.fastBilateral.perSide(f);
        if (a !== null && Number.isFinite(a)) { m.bil[0] = Math.min(m.bil[0], a); m.bil[1] = Math.max(m.bil[1], a); }
        if (b !== null && Number.isFinite(b)) { m.bil[2] = Math.min(m.bil[2], b); m.bil[3] = Math.max(m.bil[3], b); }
        const ft = feetOf(f);
        if (ft) { m.feetX[0] = Math.min(m.feetX[0], ft.x); m.feetX[1] = Math.max(m.feetX[1], ft.x); m.feetX[2] = Math.max(m.feetX[2], ft.h); }
      }
      if (this.def.metric.observe) m.obs.push(this.def.metric.observe(f, this.sideFor(m, f), { baseline: this.baseline.get(m.side) ?? null }));
      const ref = this.corrReference(m);
      if (r.corroborate && ref !== null) {
        const c = r.corroborate.measure(f, ref, this.sideFor(m, f));
        if (c !== null && Number.isFinite(c)) m.corrS.push({ p, c });
      }
      const sv = r.steady?.value(f);
      if (sv !== null && sv !== undefined && Number.isFinite(sv)) { m.steadyLo = Math.min(m.steadyLo, sv); m.steadyHi = Math.max(m.steadyHi, sv); }
      if (r.plantedFeet) {
        const ft = feetOf(f);
        if (ft) m.feetS.push({ t, ...ft });
      }
      if (p > m.peakP) {
        // A new top of the movement: the faults that matter are the ones present up here.
        if (p > m.peakP + PEAK_WINDOW) m.peakFaults.clear();
        m.peakP = p;
        m.peakV = v;
        m.peakTurn = this.turn;
      }
      // PH3: live phase. Out while the movement still goes further; peak once it stops for LIVE_PEAK_MS; return below the window.
      if (p > m.topP + LIVE_RISE) {
        m.topP = p;
        m.topT = t;
      }
      m.livePhase = p < m.peakP - PEAK_WINDOW ? "return" : t - m.topT >= LIVE_PEAK_MS ? "peak" : m.livePhase === "return" ? "return" : "out";
      if (p >= m.peakP - PEAK_WINDOW) for (const id of m.activeFaultIds()) m.peakFaults.add(id);
      if (this.opts.holdInterpolation) {
        const q = m.holdPrev;
        const cross = (a: { t: number; p: number }) => a.t + ((r.full - a.p) / (p - a.p)) * (t - a.t);
        if (p >= r.full) {
          if (m.atPeakSince === null) m.atPeakSince = q && q.p < r.full && p > q.p ? cross(q) : t;
          m.heldMs = Math.max(m.heldMs, t - m.atPeakSince);
        } else {
          if (m.atPeakSince !== null && q && q.p >= r.full && q.p > p) m.heldMs = Math.max(m.heldMs, cross(q) - m.atPeakSince);
          m.atPeakSince = null;
        }
        m.holdPrev = { t, p };
      } else if (p >= r.full) {
        if (m.atPeakSince === null) m.atPeakSince = t;
        m.heldMs = Math.max(m.heldMs, t - m.atPeakSince);
      } else {
        m.atPeakSince = null;
      }
      if (r.restAdapt && m.peakP >= r.partial) {
        // Continuous reps without a pause at the top: the person came back up to a top within the
        // restAdapt band and is going down again, so that top ended the rep and starts the next.
        const maxP = r.restAdapt / Math.abs(r.target - r.rest);
        if (p < m.troughP) { m.troughP = p; m.troughT = t; }
        if (m.troughP <= r.exit + maxP && p >= m.troughP + REST_REVERSAL) {
          const top = m.troughT;
          m.lastTop = m.troughP;
          // The frames after the top belong to the next rep.
          const nextSamples = m.samples.filter((x) => x.t >= top);
          const nextFeet = m.feetS.filter((x) => x.t >= top);
          const nextRaw = m.rawS.filter((x) => x.t >= top);
          m.samples = m.samples.filter((x) => x.t <= top);
          m.rawS = m.rawS.filter((x) => x.t <= top);
          m.splitClose = true;
          this.closeRep(m, top, events);
          m.splitClose = false;
          m.phase = "active";
          m.startT = top;
          m.moveT = top;
          m.peakP = p;
          m.peakV = v;
          m.peakTurn = this.turn;
          m.samples = nextSamples;
          m.feetS = nextFeet;
          m.rawS = nextRaw;
          m.topP = p;
          m.topT = t;
          m.livePhase = "out";
          return;
        }
      }
      // Fast reps attempt 3: a return to the rest zone is confirmed by the next frame (see the start of stepReps).
      if (p <= exitP && m.returnT === null) m.returnT = t;
    }
  }

  /** Phase 4 UN: tests the last STATIONARY_WINDOW_MS for stillness; merges overlapping stationary windows into segments. */
  private stepStationary(m: SideMachine, sig: SignalSample, exitP: number): void {
    m.statBuf.push(sig);
    while (m.statBuf.length && m.statBuf[0]!.t < sig.t - STATIONARY_WINDOW_MS) m.statBuf.shift();
    if (sig.t - m.statBuf[0]!.t < STATIONARY_WINDOW_MS * 0.9) return;
    const w = stationaryWindow(m.statBuf);
    if (!w) return;
    const t0 = m.statBuf[0]!.t;
    const last = m.stationary[m.stationary.length - 1];
    if (last && t0 <= last.t1) {
      // Overlapping windows form one segment; its noise and value are the means over its windows.
      last.noise = (last.noise * last.windows + w.noise) / (last.windows + 1);
      last.value = (last.value * last.windows + w.value) / (last.windows + 1);
      last.windows++;
      last.t1 = sig.t;
    } else {
      m.stationary.push({ t0, t1: sig.t, noise: w.noise, value: w.value, windows: 1 });
      if (m.stationary.length > 200) m.stationary.shift();
    }
    // Session reference posture: the first stationary window at rest level.
    if (!m.sessionRef && this.progressOf(w.value) <= exitP) m.sessionRef = { t: sig.t, value: w.value };
  }

  /** Phase 4 UN: stationary segments found so far, per side (diagnostics and replay checks). */
  stationarySegments(): { side: Side; t0: number; t1: number; noise: number; value: number }[] {
    return this.machines.flatMap((m) => m.stationary.map((x) => ({ side: m.side, t0: x.t0, t1: x.t1, noise: Math.round(x.noise * 100) / 100, value: Math.round(x.value * 10) / 10 })));
  }

  /** One frame of the rep for the analysis: counting landmarks reliable, and the per-side metric where it applies. */
  private sampleOf(m: SideMachine, f: PoseFrame, t: number, v: number, p: number): RepSample {
    // CF1 attempt 2: the landmarks the metric uses (the framing points include both sides, and the far side is always
    // hidden in a side view).
    const s: RepSample = { t, v, p, ok: reliable(f, this.def.required(this.sideFor(m, f))), turn: this.turn };
    const per = this.def.laterality === "bilateral" ? this.def.metric.perSide : this.def.metric.compute;
    if (per) {
      // LR1 attempt 2: a side counts only on frames where its own landmarks are reliable (a hidden far arm is guessed).
      const at = (side: Side) => {
        if (!reliable(f, this.def.required(side))) return null;
        const x = per(f, side, { baseline: this.baseline.get(side) ?? this.baseline.get(m.side) ?? null });
        return x !== null && x !== undefined && Number.isFinite(x) ? x : null;
      };
      s.left = at("left");
      s.right = at("right");
    }
    return s;
  }

  /** LR1: for a one-arm set, the other arm making a rep-sized movement while this arm rests is reported (not counted). */
  private stepShadow(m: SideMachine, f: PoseFrame, t: number, enterP: number, exitP: number, events: TrackerEvent[]): void {
    if (this.def.laterality !== "unilateral") return;
    const other: Side = m.side === "left" ? "right" : "left";
    const ov = this.def.metric.compute(f, other, { baseline: this.baseline.get(m.side) ?? null });
    if (ov === null || ov === undefined || !Number.isFinite(ov)) return;
    const op = this.progressOf(ov);
    if (!m.shadow) {
      if (op >= enterP) m.shadow = { startT: t, peakP: op };
      return;
    }
    m.shadow.peakP = Math.max(m.shadow.peakP, op);
    if (op <= exitP) {
      const r = this.repRule!;
      if (m.shadow.peakP >= r.partial && t - m.shadow.startT >= r.minRepMs) events.push({ type: "wrong-side", expected: m.side, moved: other });
      m.shadow = null;
    }
  }

  /** Ends the current rep at `t`: records it (full / partial) if it was long and deep enough. */
  private closeRep(m: SideMachine, t: number, events: TrackerEvent[], forceUncertain?: string): void {
    const r = this.repRule!;
    if (this.firstCycleWatch) {
      this.firstCycleWatch = false;
      const first = m.samples[0];
      const deepest = m.samples.reduce<RepSample | undefined>((a, b) => (!a || b.p > a.p ? b : a), undefined);
      if (forceUncertain === undefined && first && deepest && deepest.t - first.t <= UNSEEN_PEAK_MS) forceUncertain = "deepest point was before tracking started";
    }
    const dur = t - m.startT;
    // Fast reps attempt 3: the minimum duration is checked on the whole movement; a brisk one counts only if both sides
    // moved together (fastBilateral).
    // A piece cut off by the continuous-reps split is timed exactly as before (from its start threshold).
    const whole = m.splitClose ? dur : t - Math.min(m.moveT, m.startT);
    let longEnough = whole >= r.minRepMs;
    if (!longEnough && r.fastBilateral && !m.splitClose && whole >= r.fastBilateral.minMs) {
      const cl = m.bil[1] - m.bil[0], cr = m.bil[3] - m.bil[2];
      const travel = m.feetX[2] > 0 ? (m.feetX[1] - m.feetX[0]) / m.feetX[2] : Infinity;
      longEnough = Number.isFinite(cl) && Number.isFinite(cr) && Math.max(cl, cr) > 0 &&
        Math.min(cl, cr) >= r.fastBilateral.ratio * Math.max(cl, cr) && travel <= r.fastBilateral.maxTravel;
    }
    // D-MR-1 attempt 2: net feet travel between the start and the end of the rep, on reliable ankle frames only.
    const feetTravel = r.plantedFeet ? this.feetTravel(m, t) : null;
    const stepped = feetTravel !== null && feetTravel > r.plantedFeet;
    // Attempt 2 (29 Dec 2026, bench/results/2026-12-29-whole-rep/RESULT-attempt2.md): the span starts where the movement
    // left rest (moveT), not at the start threshold, so a loss on the way into the rep is inside it too.
    const spanStart = Math.min(m.moveT, m.startT);
    if (this.opts.wholeRepIdentity && m.peakP >= r.enter && this.identityDoubts.some((d) => d >= spanStart && d <= t)) {
      this.discardMovement(m, t, events);
      return;
    }
    if (forceUncertain !== undefined || (longEnough && m.peakP >= r.partial && !stepped)) {
      const refined = this.refinePeak(m);
      const peakV = refined ? refined.peak : m.peakV;
      const peakP = refined ? refined.progress : m.peakP;
      const heldMs = refined ? Math.max(m.heldMs, refined.heldMs) : m.heldMs;
      const reachedFull = peakP >= r.full;
      const heldEnough = heldMs >= r.holdMs;
      // Judged once per rep: a fault at the top of the movement, or for a large share of the rep,
      // means the rep is not counted ("not complete", do it again). Brief wobbles on the way don't.
      const repFaults = new Set<string>();
      for (const id of m.faultsInRep) {
        if (m.peakFaults.has(id) || (m.faultMs.get(id) ?? 0) >= FAULT_REP_SHARE * dur) repFaults.add(id);
      }
      const faulty = repFaults.size > 0;
      // FIX-09: the count no longer depends on form. A completed movement counts; its form deviations are recorded.
      const completed = reachedFull && heldEnough;
      // ... unless an independent observation disagrees with the metric (FIX-10): then the movement is not confirmed;
      // never counted, never "do it again". (Low landmark reliability alone does not un-count a rep: CF1 / Defect E
      // keep counting such reps and flag them low confidence in the analysis.)
      // Judged at the top of the movement (the frames within PEAK_WINDOW of the peak), where the metric made its claim.
      const atTop = m.corrS.filter((x) => x.p >= m.peakP - PEAK_WINDOW).map((x) => x.c);
      const corrTop = atTop.length ? Math.max(...atTop) : null;
      const corr = r.corroborate
        ? { label: r.corroborate.label, value: corrTop === null ? null : Math.round(corrTop * 1000) / 1000, required: Math.round(r.corroborate.required(m.peakV) * 1000) / 1000, ok: false }
        : undefined;
      if (corr) corr.ok = corr.value !== null && corr.value >= corr.required;
      // lungeAnyView: the step must be seen on at least half of the deep part of the movement. A one-picture left / right
      // swap makes a false deepest point with the ankles crossing, so that moment alone is not asked.
      const deep = this.opts.lungeAnyView ? m.sideVotes.filter((v) => v.p >= r.partial) : [];
      const stepVote = this.opts.lungeAnyView ? votedSide(deep, Infinity, true) : votedSide(m.sideVotes, m.peakP);
      const noStep = this.attributed && (this.opts.lungeAnyView
        ? !deep.length || deep.filter((v) => v.s !== null).length * 2 < deep.length
        : stepVote === null);
      const wrong = r.proofs?.find((_, i) => m.proof[i] && m.proof[i]![1] > m.proof[i]![0]);
      const unsteady = r.steady && m.steadyHi - m.steadyLo > r.steady.maxRange;
      const uncertainReason = forceUncertain !== undefined ? forceUncertain : noStep ? "no forward step seen (feet together at the bottom)" : corr && !corr.ok ? (corr.value === null ? `${corr.label} not measurable` : `${corr.label} too small for the measured angle`) : wrong ? wrong.label : unsteady ? `${r.steady!.label} changed during the rep` : null;
      const full = completed && uncertainReason === null;
      const secondary: Record<string, number> = {};
      for (const [k, acc] of m.secondary) if (Number.isFinite(acc.value)) secondary[k] = acc.value;
      const side = this.attributed ? stepVote : this.def.laterality === "bilateral" ? null : m.side;
      const unassessed = [...m.checkSeenMs].filter(([id, [seen, unseen]]) => unseen > seen ||
        (this.opts.formNeedsSight && !m.faultsInRep.has(id) && !m.checkRun.get(id)?.enough)).map(([id]) => id);
      for (const id of this.notRunHere()) if (!unassessed.includes(id)) unassessed.push(id);
      const rep: RepRecord = {
        index: this.reps.length + 1,
        side,
        startMs: m.startT,
        endMs: t,
        peak: peakV,
        progress: peakP,
        full,
        heldMs,
        ...(refined ? { peakMethod: "refined" as const, causalPeak: m.peakV } : {}),
        faults: [...repFaults],
        quality: qualityOf(repFaults, this.def.faults, full),
        secondary,
        unassessed,
        classification: uncertainReason !== null ? "uncertain" : full ? (faulty ? "completed-deviation" : "completed") : "partial",
        formDeviation: faulty,
        ...(corr ? { corroboration: corr } : {}),
        ...(uncertainReason !== null ? { uncertainReason } : {}),
      };
      if (m.obs.length) rep.observations = aggregateObservations(m.obs);
      // The count follows whichever knee bends more, which from the front is often the back one. Depth belongs to the front knee.
      if (this.opts.lungeAnyView && this.attributed && side) {
        const S = m.knees.map((k) => ({ t: k.t, v: k[side] })).filter((k) => Number.isFinite(k.v));
        const fit = S.length >= 5 && S.length * 2 >= m.knees.length ? localQuadratic(S, REFINE_HALF_WIDTH_MS).filter(Number.isFinite) : [];
        rep.observations = { ...rep.observations, frontKnee: fit.length ? Math.round(Math.min(...fit)) : null };
      }
      if (this.opts.exerciseIdentity && Number.isFinite(m.jointAt[1])) rep.observations = { ...rep.observations, jointAngle: Math.round(m.jointAt[1]) };
      rep.observations = { ...rep.observations, turnAtPeak: m.peakTurn === null ? null : Math.round(m.peakTurn) };
      if (uncertainReason !== null) {
        rep.index = this.uncertain.length + 1;
        this.uncertain.push(rep);
        this.lastRejection = uncertainReason;
        events.push({ type: "uncertain", rep, reason: uncertainReason });
        m.resetRep();
        return;
      }
      rep.analysis = this.analyse(m, rep, { reachedFull, heldEnough, feetTravel });
      this.reps.push(rep);
      if (this.isBetter(peakV, m.best)) m.best = peakV;
      this.lastRejection = full ? null : !reachedFull ? "range not reached" : "end position not held long enough";
      if (full) events.push({ type: "rep", rep });
      else events.push({ type: "partial", rep, cue: reachedFull ? HOLD_CUE : PARTIAL_CUE });
    } else if (m.peakP >= r.enter) {
      this.lastRejection = !longEnough ? "movement too quick to be a rep" : stepped ? "feet moved (a step, not a rep)" : "movement too small";
      if (this.small.length < 200) {
        const side = this.attributed ? votedSide(m.sideVotes, m.peakP) : this.def.laterality === "bilateral" ? null : m.side;
        this.small.push({ startMs: m.startT, endMs: t, side, peak: m.peakV, progress: m.peakP, reason: this.lastRejection });
      }
    }
    m.resetRep();
  }

  /**
   * Rep peak refinement (TrackerOptions.peakRefinement): the rep's unsmoothed metric, locally quadratic-smoothed, its
   * best value, that value's progress, and the longest time it stayed at or past the full level. Null when off or when
   * fewer than 5 unsmoothed samples were seen (the causal peak is then used, as without refinement).
   */
  private refinePeak(m: SideMachine): { peak: number; progress: number; heldMs: number } | null {
    if (!this.opts.peakRefinement || m.rawS.length < 5) return null;
    let S = m.rawS;
    if (this.opts.repLocalReference && this.def.metric.restFloor && this.repRule) {
      let level: number | null = null;
      if (this.opts.repLocalReference === "steadiest") {
        const pre = m.restRawS.filter((x) => x.t >= m.startT - 1500 && x.t < m.startT);
        let best = Infinity;
        for (let i = 0, j = 0; i < pre.length; i++) {
          j = Math.max(j, i);
          while (j < pre.length && pre[j]!.t - pre[i]!.t < 300) j++;
          if (j >= pre.length || j - i + 1 < 3) break;
          const w = pre.slice(i, j + 1).map((x) => x.v);
          const range = Math.max(...w) - Math.min(...w);
          if (range < best) { best = range; level = range <= 1.0 ? medianOf(w) : null; }
        }
      } else {
        const pre = m.restRawS.filter((x) => x.t >= m.startT - 1000 && x.t < m.startT).map((x) => x.v);
        if (pre.length >= 5 && Math.max(...pre) - Math.min(...pre) <= 1.0) level = medianOf(pre);
      }
      if (level !== null) {
        const off = level - this.repRule.rest;
        if (Math.abs(off) <= 1.5) S = S.map((x) => ({ t: x.t, v: x.v - off }));
      }
    }
    const dts = S.slice(1).map((x, i) => x.t - S[i]!.t).sort((a, b) => a - b);
    const dt = dts[Math.floor(dts.length / 2)] ?? 33;
    const sm = localQuadratic(S, Math.max(REFINE_HALF_WIDTH_MS, 2.5 * dt));
    let best = NaN;
    for (const v of sm) if (Number.isFinite(v) && (Number.isNaN(best) || this.isBetter(v, best))) best = v;
    if (!Number.isFinite(best)) return null;
    const full = this.repRule!.full;
    let held = 0, since: number | null = null;
    const interp = !!this.opts.holdInterpolation;
    for (let i = 0; i < sm.length; i++) {
      const pi = this.progressOf(sm[i]!), ti = S[i]!.t;
      const pp = i > 0 ? this.progressOf(sm[i - 1]!) : NaN, tp = i > 0 ? S[i - 1]!.t : NaN;
      const cross = () => tp + ((full - pp) / (pi - pp)) * (ti - tp);
      if (pi >= full) {
        since ??= interp && Number.isFinite(pp) && pp < full && pi > pp ? cross() : ti;
        held = Math.max(held, ti - since);
      } else {
        if (interp && since !== null && Number.isFinite(pp) && pp >= full && pp > pi) held = Math.max(held, cross() - since);
        since = null;
      }
    }
    return { peak: best, progress: this.progressOf(best), heldMs: held };
  }

  /** Net feet travel over the rep in body heights; null when the feet were not reliably seen at both ends. */
  private feetTravel(m: SideMachine, t: number): number | null {
    const a = m.feetS.filter((x) => x.t <= m.startT + FEET_END_MS);
    const b = m.feetS.filter((x) => x.t >= t - FEET_END_MS && x.t <= t);
    if (!a.length || !b.length) return null;
    const h = medianOf(a.map((x) => x.h));
    const dx = medianOf(b.map((x) => x.x)) - medianOf(a.map((x) => x.x));
    const dy = medianOf(b.map((x) => x.y)) - medianOf(a.map((x) => x.y));
    return Math.round((Math.hypot(dx, dy) / h) * 1000) / 1000;
  }

  /** Phase 3 / 4 per-rep analysis (movement.ts); counting is already decided. */
  private analyse(m: SideMachine, rep: RepRecord, x: { reachedFull: boolean; heldEnough: boolean; feetTravel: number | null }): RepAnalysis {
    const S = m.samples;
    const side = rep.side ?? m.side;
    const rest = m.restValue;
    const confidence = confidenceOf(S, rep.startMs, rep.endMs);
    const low = confidence.level === "low";
    // PV1: what can be assessed for this rep; a measurement not assessed carries no value.
    const range: Assessed = low ? "low-confidence" : rest === null ? "no-rest" : "ok";
    const timing: Assessed = low ? "low-confidence" : "ok";
    const excursion = range === "ok" ? Math.round(Math.abs(rep.peak - rest!) * 10) / 10 : null;
    if (excursion !== null) this.bestExc.set(side, Math.max(this.bestExc.get(side) ?? 0, excursion));
    const best = this.bestExc.get(side);
    const phases = timing === "ok" ? phasesOf(S, rep.startMs, rep.endMs, rep.progress, PEAK_WINDOW) : null;
    // BM2: mean speed over the out and return phases (metric change / time), from the interpolated metric.
    let speed: RepAnalysis["speed"] = { out: null, return: null };
    if (range === "ok" && phases) {
      const ta = rep.startMs + phases.outMs, tb = ta + phases.peakMs;
      const per = (t0: number, t1: number) => {
        const v0 = valueAt(S, t0), v1 = valueAt(S, t1);
        return t1 - t0 > 0 && v0 !== null && v1 !== null ? Math.round((Math.abs(v1 - v0) * 1000 * 10) / (t1 - t0)) / 10 : null;
      };
      speed = { out: per(rep.startMs, ta), return: per(tb, rep.endMs) };
    }
    // Phase 4 AV: cycle start = least-progress reliable observed sample from the previous cycle's end up to the peak.
    const peakT = S.reduce((b, x) => (x.p > b.p ? x : b), S[0] ?? { t: rep.startMs, p: -Infinity }).t;
    const span: SignalSample[] = [...m.cycleBuf.filter((x) => x.t >= rep.startMs - CYCLE_LOOKBACK_MS && x.t < rep.startMs), ...S.filter((x) => x.t <= peakT).map((x) => ({ t: x.t, v: x.v, p: x.p, ok: x.ok }))];
    const okSpan = span.filter((x) => x.ok);
    const startS = okSpan.length ? okSpan.reduce((b, x) => (x.p < b.p ? x : b)) : null;
    let cycleA: Assessed = low ? "low-confidence" : startS ? "ok" : "no-cycle-start";
    if (cycleA === "ok") {
      const from = span.filter((x) => x.t >= startS!.t);
      for (let k = 1; k < from.length; k++) if (from[k]!.t - from[k - 1]!.t > CONF_MAX_GAP_MS) cycleA = "gap";
    }
    const r1 = (x: number) => Math.round(x * 10) / 10;
    const cycle: RepAnalysis["cycle"] = cycleA === "ok" ? { start: r1(startS!.v), excursion: r1(Math.abs(rep.peak - startS!.v)), assessed: "ok" } : { start: null, excursion: null, assessed: cycleA };
    const ref = m.sessionRef && m.sessionRef.t <= rep.startMs ? m.sessionRef.value : null;
    const sessA: Assessed = low ? "low-confidence" : ref === null ? "no-reference" : "ok";
    const session: RepAnalysis["session"] = sessA === "ok" ? { reference: r1(ref!), excursion: r1(Math.abs(rep.peak - ref!)), assessed: "ok" } : { reference: null, excursion: null, assessed: sessA };
    const dir = OUT_DIRECTION[this.def.id];
    const turns = S.map((s) => s.turn).filter((v): v is number => typeof v === "number").map(Math.abs);
    const checks: RepAnalysis["form"]["checks"] = {};
    const listed = this.opts.sideModeUnassessed && this.def !== this.frontDef ? this.frontDef.faults : this.def.faults;
    for (const rule of listed) checks[rule.id] = rep.faults.includes(rule.id) ? "fault" : (rep.unassessed ?? []).includes(rule.id) ? "not-assessed" : "ok";
    const a: RepAnalysis = {
      movement: { depth: x.reachedFull && x.heldEnough ? "full" : "partial", reachedFull: x.reachedFull, heldEnough: x.heldEnough },
      depth: Math.round(rep.progress * 1000) / 1000,
      form: { faults: rep.faults, unassessed: rep.unassessed ?? [], checks },
      counted: rep.full,
      phases,
      trajectory: trajectoryOf(S, rep.startMs, rep.endMs),
      rom: {
        rest: rest === null ? null : Math.round(rest * 10) / 10,
        excursion,
        ofTarget: Math.round(rep.progress * 1000) / 1000,
        ofSessionBest: excursion !== null && best ? Math.round((excursion / best) * 1000) / 1000 : null,
      },
      cycle,
      session,
      durationMs: timing === "ok" ? Math.round(rep.endMs - rep.startMs) : null,
      speed,
      muscle:
        dir && phases
          ? dir === "concentric"
            ? { concentricMs: phases.outMs, eccentricMs: phases.returnMs }
            : { concentricMs: phases.returnMs, eccentricMs: phases.outMs }
          : null,
      hold: { peakMs: phases ? phases.peakMs : null, heldMs: Math.round(rep.heldMs) },
      assessed: { range, speed: range, timing },
      view: { turnDeg: turns.length ? Math.round(medianOf(turns)) : null },
      reliability: reliabilityOf(this.def.id, turns.length ? Math.round(medianOf(turns)) : null),
      confidence,
    };
    if (this.repRule!.plantedFeet) a.feetTravel = x.feetTravel;
    const extreme = (k: "left" | "right") => {
      const vs = S.map((s) => s[k]).filter((v): v is number => typeof v === "number");
      if (!vs.length) return null;
      return vs.reduce((b, v) => (this.progressOf(v) > this.progressOf(b) ? v : b));
    };
    const moved = (k: "left" | "right") => {
      const vs = S.map((s) => s[k]).filter((v): v is number => typeof v === "number");
      // A side seen reliably on fewer than half of the rep's frames is not judged.
      return vs.length >= S.length / 2 && vs.length ? Math.round(Math.max(...vs.map((v) => Math.abs(v - vs[0]!))) * 10) / 10 : null;
    };
    if (this.def.laterality === "bilateral") {
      if (this.def.metric.perSide) {
        a.sides = { left: extreme("left"), right: extreme("right") };
        // BM5: symmetry, only where both sides are in view (not side-view exercises) and each is seen reliably.
        const l = moved("left"), r = moved("right");
        const sym: Assessed = this.def.view === "side" ? "side-view" : l === null || r === null ? "side-not-seen" : "ok";
        a.assessed.symmetry = sym;
        if (sym === "ok") {
          const diff = Math.round(Math.abs(l! - r!) * 10) / 10;
          const big = Math.max(l!, r!);
          a.symmetry = { left: l!, right: r!, diff, rel: big > 0 ? Math.round((diff / big) * 1000) / 1000 : 0, within: sidesTie(l!, r!) };
        } else a.symmetry = null;
      }
    } else {
      const exc = { left: moved("left"), right: moved("right") };
      // LR-TIE: a difference within the measurement uncertainty names no side.
      const ambiguous = exc.left !== null && exc.right !== null && sidesTie(exc.left, exc.right);
      const more: Side | null = exc.left === null || exc.right === null || ambiguous ? null : exc.left >= exc.right ? "left" : "right";
      // LR1: a mismatch is flagged for one-arm sets only; in alternating exercises each side has its own machine (and both
      // arms may rise together), so the flag there is the repeat (LR2).
      const mismatch = this.def.laterality === "unilateral" && more !== null && more !== side;
      a.sideCheck = { expected: side, moved: more, excursion: exc, mismatch, ambiguous };
      if (this.def.laterality === "alternating") a.sideCheck.sameAsPrevious = this.lastRepSide === side;
    }
    this.lastRepSide = side;
    return a;
  }

  /** Larger progress = better, regardless of whether the metric rises or falls. */
  private isBetter(v: number, current: number): boolean {
    if (Number.isNaN(current)) return true;
    return this.progressOf(v) > this.progressOf(current);
  }

  private breakHold(m: SideMachine, events: TrackerEvent[]): void {
    if (m.holdStart === null) return;
    if (!m.holdDoneThisSegment && m.holdAccMs >= 1000) {
      const record = this.closeHold(m, false);
      events.push({ type: "hold-broken", seconds: record.seconds });
    }
    m.holdStart = null;
    m.holdAccMs = 0;
    m.lastInZoneFrame = -1;
    m.progress = 0;
  }

  /** Returns true while the side is in the hold zone. */
  private stepHold(m: SideMachine, t: number, events: TrackerEvent[], f?: PoseFrame): boolean {
    const h = this.holdRule!;
    const v = m.value!;
    // FIX-13: entering needs the threshold; once holding, only passing `release` (hysteresis) leaves the zone.
    const edge = m.holdStart !== null ? (h.release ?? h.threshold) : h.threshold;
    const right = this.opts.exerciseIdentity && f ? HOLD_PROOFS[this.def.id]?.test(f, m.side) : null;
    const inZone = (h.comparator === "gte" ? v >= edge : v <= edge) && right !== false;
    m.progress = Math.max(0, Math.min(1, m.holdStart === null ? 0 : m.holdAccMs / (h.targetSeconds * 1000)));

    if (inZone) {
      if (m.holdStart === null) {
        m.holdStart = t;
        m.holdAccMs = 0;
        m.holdBest = v;
        m.holdDoneThisSegment = false;
        m.faultsInRep.clear();
        m.secondary.clear();
      } else if (m.lastInZoneFrame === this.frames - 1) {
        // Hysteresis keeps the hold alive. Only consecutive observed samples earn time.
        m.holdAccMs += Math.min(200, t - m.lastInZone);
      }
      m.lastInZone = t;
      m.lastInZoneFrame = this.frames;
      m.progress = Math.min(1, m.holdAccMs / (h.targetSeconds * 1000));
      if (h.comparator === "gte" ? v > m.holdBest : v < m.holdBest) m.holdBest = v;
      if (!m.holdDoneThisSegment && m.holdAccMs >= h.targetSeconds * 1000) {
        m.holdDoneThisSegment = true;
        events.push({ type: "hold-complete", hold: this.closeHold(m, true) });
      }
      return true;
    }

    if (m.holdStart !== null && t - m.lastInZone > (h.releaseMs ?? HOLD_DROPOUT_MS)) {
      this.breakHold(m, events);
    }
    return m.holdStart !== null;
  }

  private closeHold(m: SideMachine, completed: boolean): HoldRecord {
    const secondary: Record<string, number> = {};
    for (const [k, acc] of m.secondary) if (Number.isFinite(acc.value)) secondary[k] = acc.value;
    const rec: HoldRecord = {
      side: this.def.laterality === "bilateral" ? null : m.side,
      startMs: m.holdStart ?? this.lastT,
      endMs: m.lastInZone,
      seconds: Math.round(m.holdAccMs / 100) / 10,
      completed,
      best: m.holdBest,
      faults: [...m.faultsInRep],
      quality: qualityOf(m.faultsInRep, this.def.faults, completed),
      secondary,
    };
    this.holds.push(rec);
    if (Number.isNaN(m.best) || (this.holdRule!.comparator === "gte" ? m.holdBest > m.best : m.holdBest < m.best)) {
      m.best = m.holdBest;
    }
    return rec;
  }

  snapshot(): TrackerSnapshot {
    const values: Partial<Record<Side, number | null>> = {};
    const best: Partial<Record<Side, number>> = {};
    let progress = 0;
    let holdSeconds = 0;
    let phase: MovePhase = "rest";
    let phaseP = -Infinity;
    const active = new Map<string, FaultRule>();
    for (const m of this.machines) {
      values[m.side] = m.value;
      if (Number.isFinite(m.best)) best[m.side] = m.best;
      progress = Math.max(progress, m.progress);
      if (m.phase === "active" && m.progress > phaseP) {
        phaseP = m.progress;
        phase = m.livePhase;
      }
      holdSeconds = Math.max(holdSeconds, m.holdAccMs / 1000);
      for (const [id, st] of m.faults) {
        if (m.lastFormFrame === this.frames && st.active) {
          const r = this.def.faults.find((x) => x.id === id);
          if (r) active.set(id, r);
        }
      }
    }
    const full = this.reps.filter((r) => r.full).length;
    const calibrationProgress =
      this.baselineDone || this.baselineStart === null
        ? this.baselineDone
          ? 1
          : 0
        : Math.min(1, (this.lastT - this.baselineStart) / this.opts.baselineMs);
    return {
      status: this.status,
      values,
      progress: Math.max(0, Math.min(1, progress)),
      reps: {
        total: this.reps.length,
        full,
        partial: this.reps.length - full,
        left: this.reps.filter((r) => r.side === "left").length,
        right: this.reps.filter((r) => r.side === "right").length,
        fullLeft: this.reps.filter((r) => r.full && r.side === "left").length,
        fullRight: this.reps.filter((r) => r.full && r.side === "right").length,
      },
      placed: this.placed,
      notCounting: this.notCounting(),
      lastRejection: this.lastRejection,
      uncertain: this.uncertain.length,
      small: this.small.length,
      framing: this.placed ? null : this.framingNow,
      formUnseen: this.formUnseen,
      holdSeconds,
      holdTarget: this.holdRule?.targetSeconds ?? 0,
      holdsCompleted: this.holds.filter((h) => h.completed).length,
      activeFaults: [...active.values()],
      faultJoints: this.openFaultJoints(),
      visibility: this.lastVisibility,
      missing: this.missing,
      turn: this.turn,
      best,
      calibrationProgress,
      phase,
    };
  }

  /** Reps and holds recorded so far (read-only, does not close open holds). */
  history(): { reps: readonly RepRecord[]; holds: readonly HoldRecord[] } {
    return { reps: this.reps.slice(), holds: this.holds.slice() };
  }

  /** Close any open hold and return the session result. */
  /**
   * FIX-10: the resting reference for corroboration: the median over recent rest-zone frames, or, before three of those
   * exist (first rep right after placement), the most upright 20% of the last 3 s (the largest reference values).
   */
  private corrReference(m: SideMachine): number | null {
    if (m.corrRef.length >= 3) return median(m.corrRef);
    if (this.corrRecent.length < 5) return null;
    const v = this.corrRecent.map((x) => x.v).sort((a, b) => a - b);
    return v[Math.floor(v.length * 0.8)]!;
  }

  private notCounting(): string | null {
    switch (this.status) {
      case "placing": return this.framingNow ? `out of frame: ${[...this.framingNow.missing].join(", ") || this.framingNow.edges.join(", ")}` : "not yet in the starting position";
      case "not-visible": return this.missing.length ? `body points not seen: ${this.missing.join(",")}` : "body points not seen clearly";
      case "wrong-view": return this.def.view === "side" ? "needs a side-on view" : "needs a front view";
      case "calibrating": return "measuring the starting position";
      default: return null;
    }
  }

  finish(): SessionResult {
    this.steadier?.flush();
    // Fast reps attempt 3: a return still waiting for its confirming frame when the exercise ends is complete.
    if (this.repRule) for (const m of this.machines) {
      if (m.phase === "active" && m.returnT !== null) {
        const back = m.returnT;
        m.samples = m.samples.filter((x) => x.t <= back);
        m.rawS = m.rawS.filter((x) => x.t <= back);
        this.closeRep(m, back, []);
        m.phase = "rest";
        m.resetRep();
      }
    }
    for (const m of this.machines) {
      if (this.holdRule && m.holdStart !== null && !m.holdDoneThisSegment && m.holdAccMs >= 1000) {
        this.closeHold(m, false);
        m.holdStart = null;
      }
      for (const st of m.faults.values()) this.closeEpisode(st);
    }
    return this.result();
  }

  /** Times restFloor moved a reference down (diagnostics). */
  restLowered = 0;

  /** restFloor (see types.ts): true when the reference was moved down on this frame. */
  private restFloorStep(m: SideMachine, f: PoseFrame, side: Side, v: number): boolean {
    const fl = this.def.metric.restFloor;
    const clear = () => { m.floorStart = null; m.floorRaw = []; m.floorVal = []; };
    if (!fl || !this.repRule || m.phase !== "rest" || !this.def.metric.baselineOf) return (clear(), false);
    const rest = this.repRule.rest;
    if (v >= rest - (this.opts.restFloorBelowCm ?? fl.below)) return (clear(), false);
    const raw = this.def.metric.baselineOf(f, side);
    if (raw === null || !Number.isFinite(raw)) return false;
    if (m.floorStart === null) m.floorStart = f.t;
    m.floorRaw.push(raw);
    m.floorVal.push(v);
    if (Math.max(...m.floorVal) - Math.min(...m.floorVal) > fl.steady) {
      // Still moving: start the window again from this frame.
      m.floorStart = f.t; m.floorRaw = [raw]; m.floorVal = [v];
      return false;
    }
    if (f.t - m.floorStart < fl.holdMs) return false;
    this.baseline.set(m.side, median(m.floorRaw));
    this.restLowered++;
    clear();
    return true;
  }

  /**
   * What finish() would return so far, without ending anything: a rep or hold still in progress is not closed or
   * included, and the tracker keeps counting. Used to checkpoint an unfinished exercise (criteria 2026-12-23 manual fallback).
   */
  peek(): SessionResult {
    const r = this.result();
    return { ...r, reps: [...r.reps], holds: [...r.holds], uncertain: [...r.uncertain], small: [...(r.small ?? [])], faultEpisodes: r.faultEpisodes.map((e) => ({ ...e, joints: [...e.joints] })) };
  }

  private measurementSummary(): MeasurementSummary {
    const episodes = [...this.finders.values()].flatMap((f) => f.snapshot()).sort((a, b) => a.startMs - b.startMs);
    linkEpisodes(episodes, { reps: this.reps, uncertain: this.uncertain, small: this.small });
    // Sprint 3 Day 4 (O-3): outside the exercise's measured view limit (SIMULATED) = not used for comparisons.
    for (const e of episodes) {
      const outside = viewLimitReason(this.def.id, e.turnAtPeak);
      if (outside) { e.exclusions = [...e.exclusions, outside]; e.reliable = false; }
    }
    const belowReliable: Partial<Record<Side, number>> = {};
    for (const [s, f] of this.finders) belowReliable[s] = f.belowReliable;
    return { frames: this.streamFrames, measured: this.streamMeasured, notMeasured: { ...this.streamReasons }, episodes, belowReliable };
  }

  private result(): SessionResult {
    const best: Partial<Record<Side, number>> = {};
    const mean: Partial<Record<Side, number>> = {};
    for (const m of this.machines) {
      if (Number.isFinite(m.best)) best[m.side] = m.best;
      const peaks = this.reps.filter((r) => (r.side ?? m.side) === m.side).map((r) => r.peak);
      if (peaks.length) mean[m.side] = peaks.reduce((a, b) => a + b, 0) / peaks.length;
    }
    const qs = [...this.reps.map((r) => r.quality), ...this.holds.map((h) => h.quality)];
    const quality = qs.length ? Math.round(qs.reduce((a, b) => a + b, 0) / qs.length) : 0;
    const secondaryBest: Record<string, number> = {};
    for (const s of this.def.secondary ?? []) {
      const vals = [...this.reps, ...this.holds].map((r) => r.secondary[s.id]).filter((x): x is number => x !== undefined);
      if (vals.length) secondaryBest[s.id] = s.keep === "min" ? Math.min(...vals) : s.keep === "max" ? Math.max(...vals) : Math.min(...vals);
    }
    return {
      exerciseId: this.def.id,
      uncertain: this.uncertain,
      ...(this.opts.wholeRepIdentity ? { discarded: [...this.discarded] } : {}),
      small: this.small,
      ...(this.opts.measurementEpisodes ? { measurement: this.measurementSummary() } : {}),
      startedAt: this.firstT ?? 0,
      endedAt: this.lastT,
      sides: this.machines.map((m) => m.side),
      reps: this.reps,
      holds: this.holds,
      best,
      mean,
      quality,
      faultCounts: { ...this.faultCounts },
      faultEpisodes: this.faultEpisodes,
      visibleRatio: this.frames ? this.visibleFrames / this.frames : 0,
      activeSeconds: Math.round(this.activeMs / 100) / 10,
      secondaryBest,
      thresholds: { reps: this.repRule ?? undefined, hold: this.holdRule ?? undefined },
      coverage: this.coverage(),
    };
  }

  private coverage(): AssessmentCoverage {
    const ms = { ...this.coverageMs };
    const total = Object.values(ms).reduce((a, b) => a + b, 0);
    const assessable = ms.ready + ms.active + ms.holding;
    return {
      ms,
      assessableShare: total ? Math.round((assessable / total) * 1000) / 1000 : 0,
      trackingGaps: this.trackingGaps,
      reacquisitions: this.reacquisitions,
    };
  }
}

