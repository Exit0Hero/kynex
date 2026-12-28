import { reliabilityOf } from "./reliability.ts";
import { bodyInPicture, countingPoints, type FramingIssue, formPoints, framingIssue, MIN_BODY_SIZE, outAt, type PlaceReason, type PlaceState, sameIssue, STEADY_DRIFT } from "./framing.ts";
import { bodyTurn, hiddenLandmarks, nearSide, visibility } from "./geometry.ts";
import { LM, type Side } from "./landmarks.ts";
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
  /** A counted rep that peaked short of the whole range (below ALL_THE_WAY_RANGE): counted, and told so kindly. */
  shortOfRange?: boolean;
  /** First-rep range: this rep's range as a share of the person's own first rep (1 = as far as the first one). */
  ofOwnRange?: number;
  /** How long the end position was held, ms. */
  heldMs: number;
  faults: string[];
  quality: number;
  secondary: Record<string, number>;
  /** FIX-10: the corroborating observation for this rep, when the exercise has one. */
  corroboration?: { label: string; value: number | null; required: number; ok: boolean };
  /** Why an "uncertain" attempt was not counted. */
  uncertainReason?: string;
  /**
   * Fix 2.2 / FA1: form checks that could not be assessed in this rep (their landmarks were out of view for more than
   * half of the rep's active time). The rep is not evidence that these checks passed.
   */
  unassessed?: string[];
  /** Phase 3: movement, depth, form, phases, trajectory, relative range, confidence and side checks (movement.ts). */
  analysis?: RepAnalysis;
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
  /** FIX-10 / FIX-15: a movement the camera could not confirm (an independent observation disagrees, or no step was seen). Not counted, no "do it again". */
  | { type: "uncertain"; rep: RepRecord; reason: string }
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
  /**
   * While not in place: the one reason that is not about the picture's edges (too far, turned the wrong way, not in the
   * starting posture, still moving), once it has lasted a second. Edge reasons keep coming as "framing".
   */
  | { type: "place-reason"; reason: PlaceReason }
  /** A hold ended before its target (e.g. the lifted foot touched down): the timer starts again. */
  | { type: "hold-broken"; seconds: number }
  /** Phase 3 (LR1): a one-arm exercise, and the other arm made a rep-sized movement while the set's arm stayed still. Not counted. */
  | { type: "wrong-side"; expected: Side; moved: Side }
  /** First-rep range: the person is at rest and the next movement sets their range (said once per exercise run). */
  | { type: "range-start"; sides: number }
  /** First-rep range: this side's range is set; `remaining` sides still to learn (0 = counting starts now). */
  | { type: "range-set"; side: Side | null; peak: number; progress: number; remaining: number; small?: boolean; revised?: boolean }
  /**
   * First-rep range: the one response of an exercise run. "small": the first rep (or two small clear movements) was too
   * small; "form": it had a major form fault; "waiting": nothing has moved for RANGE_WAIT_MS. `small` on range-set: the
   * range was set at the safe minimum; `revised`: a normal-sized rep replaced such a range (that rep is counted).
   */
  | { type: "range-retry"; side: Side | null; reason: "small" | "form" | "waiting"; fault?: string };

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
  /** Fix 2.2: what keeps the person from being in place (null when in place or not known). */
  framing?: FramingIssue | null;
  /** In the right place, and if not, the one reason that helps (28 Dec 2026). Words: framing.ts placeText. */
  place?: PlaceState;
  /** Fix 2.2: form-check landmarks out of view now (form checks skip; counting goes on). */
  formUnseen?: number[];
  holdSeconds: number;
  holdTarget: number;
  holdsCompleted: number;
  activeFaults: FaultRule[];
  visibility: number;
  /** Required landmarks currently off-screen or undetected (for "I can't see your knees"). */
  missing: number[];
  /** Body turn from facing the camera, 0..90 degrees (null if unknown). */
  turn: number | null;
  best: Partial<Record<Side, number>>;
  calibrationProgress: number;
  /** Phase 3 (PH3): where the most advanced side is in its movement. */
  phase?: MovePhase;
  /** First-rep range: true until every side's range is set (the movements so far are not counted). */
  rangeLearning?: boolean;
  /** First-rep range: the range was set at the safe minimum because the movements stayed small (show "small movement"). */
  rangeSmall?: boolean;
  /** The value of the side that is moving now (the most advanced side), for the number on screen. */
  shownValue?: number | null;
}

export interface SessionResult {
  exerciseId: string;
  startedAt: number;
  endedAt: number;
  sides: Side[];
  reps: RepRecord[];
  /** Attempts that could not be confirmed (not counted, not in `reps`). */
  uncertain?: RepRecord[];
  holds: HoldRecord[];
  /** Best range of motion per side (metric units). */
  best: Partial<Record<Side, number>>;
  /** Mean peak across full + partial reps per side. */
  mean: Partial<Record<Side, number>>;
  quality: number;
  faultCounts: Record<string, number>;
  visibleRatio: number;
  activeSeconds: number;
  secondaryBest: Record<string, number>;
  thresholds: { reps?: RepRule; hold?: HoldRule };
  /** First-rep range: the range rep of each side (not counted, not in `reps`). */
  range?: { side: Side | null; peak: number; progress: number; tries: number; belowMinimum?: boolean; provisional?: boolean }[];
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
   * The first rep of each side sets the person's range and is not counted (see MIN_FIRST_RANGE). Also: no rep may start
   * before the resting position has been learned from a still second. The app turns this on for every exercise run
   * (web lib/engine.ts); it is off by default so the engine's own tests state it explicitly.
   */
  firstRepRange?: boolean;
  /**
   * Only count once the whole body is inside the on-screen box, in the exercise's starting
   * position (standing, lying...), for a moment. Leaving the box pauses counting.
   */
  placement?: boolean;
  /**
   * What must be inside the box: "full" (head to feet; seated: head to knees) or "upper" (head to
   * hips, for upper-body exercises, so the phone can stand closer). Defaults to "full".
   */
  framing?: Framing;
}

/** How much of the body the camera must see. */
export type Framing = "full" | "upper";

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

/** Every box point inside the box (`slack` widens it, so small wobbles at the edge don't pause counting). */
export function inBox(f: PoseFrame, position: Position, slack = 0, framing: Framing = "full"): boolean {
  const b = boxFor(position);
  return (framing === "upper" ? UPPER_POINTS : BOX_POINTS[position]).every((i) => {
    const p = f.image[i];
    return !!p && p.x >= b.x0 - slack && p.x <= b.x1 + slack && p.y >= b.y0 - slack && p.y <= b.y1 + slack;
  });
}

/**
 * In the exercise's starting position: upright (trunk within 50 degrees of vertical) for
 * standing and seated exercises, lying or on all fours (trunk more than 50 degrees from vertical)
 * for floor exercises. Stops walking to the mat from counting as reps.
 */
export function inStartPosition(f: PoseFrame, position: Position): boolean {
  const sh = { x: ((f.image[11]?.x ?? 0) + (f.image[12]?.x ?? 0)) / 2, y: ((f.image[11]?.y ?? 0) + (f.image[12]?.y ?? 0)) / 2 };
  const hp = { x: ((f.image[23]?.x ?? 0) + (f.image[24]?.x ?? 0)) / 2, y: ((f.image[23]?.y ?? 0) + (f.image[24]?.y ?? 0)) / 2 };
  const dx = Math.abs(sh.x - hp.x) * (f.aspect || 1);
  const dy = Math.abs(sh.y - hp.y);
  const fromVertical = (Math.atan2(dx, dy) * 180) / Math.PI;
  return position === "standing" || position === "seated" ? fromVertical < 50 : fromVertical > 50;
}

/** Side-on exercises need the body turned at least this far from facing the camera (degrees). */
const SIDE_MIN_TURN = 35;
/** Facing exercises allow at most this much turn. */
const FRONT_MAX_TURN = 55;
/** How long the wrong orientation must persist before tracking pauses (avoids flicker). */
const VIEW_DEBOUNCE_MS = 700;

export const PARTIAL_CUE: LocalisedText = {
  en: "Good. Try to go a little further next time.",
  hi: "अच्छा। अगली बार थोड़ा और आगे तक जाइए।",
};
export const HOLD_CUE: LocalisedText = {
  en: "Hold the end position a little longer.",
  hi: "आख़िरी पोज़िशन में थोड़ा और रुकिए।",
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
/**
 * The rep rule for every exercise (the project head, 18 Dec 2026: a rep counts from half of the range of motion, "near-misses:
 * yes"; he first said 60%). The share of the range, from the person's own rest position to the exercise's target, at which a
 * rep counts. The ONE place to change it.
 */
export const COUNT_FROM_RANGE = 0.5;
/** Below this share of the range a movement is ignored, with no message (the head: very small movements, under half). */
export const IGNORE_BELOW_RANGE = 0.5;
/**
 * A counted rep that peaked below this share of the range did not go "all the way": it still counts, and the coach says so
 * kindly ("That one didn't go all the way, but I've counted it."). The old "full" line of the engine (85%).
 */
export const ALL_THE_WAY_RANGE = 0.85;
/**
 * First-rep range (the project head, 28 Dec 2026: "the first rep [is] setting a baseline. Once the baseline is set, from
 * that on, we start the count"). With TrackerOptions.firstRepRange the first movement on each side is not counted: it
 * sets that person's own range for this exercise run, and counting and "all the way" are judged against it.
 * - A first rep must cover at least MIN_FIRST_RANGE of the textbook range above the person's resting position and have
 *   no major form fault; otherwise it is asked for ONCE more (three tries is too many for someone in pain), then the
 *   better of the two is taken. A range that stayed under the minimum is marked (`belowMinimum`) for the physio.
 * - The standard is never above the textbook target, so nobody is pushed beyond what they showed or what is asked.
 * Draft engineering values, for the physio to review.
 */
export const MIN_FIRST_RANGE = 0.3;
export const RANGE_MAX_TRIES = 2;
/**
 * The resting position is learned from one still second (in place, right view) no further than this share of the way to
 * the target, and re-learned whenever the person rests still again. Reps close against it, so a straight arm that reads
 * 150 degrees instead of 165 no longer merges several push-ups into one.
 */
export const REST_MAX_P = 0.4;
/**
 * Small first movements (28 Dec 2026, after a check with made-up small squats: a person who can only move a little got
 * no response at all). DRAFT values for the physio:
 * - START_ABOVE_REST: with the first-rep range on, a movement starts once it is this share of the textbook range above
 *   the person's own rest (about a quarter).
 * - SMALL_MOVE_P: while the first rep is awaited, a movement at least this far above the rest (a tenth) that lasts at
 *   least the exercise's shortest rep and comes back to rest is a "small clear movement". Smaller is treated as noise.
 * - Two small clear movements, or RANGE_WAIT_MS in place with no first rep: the app responds ONCE per exercise run.
 *   The same again after that: no more asking; the range is set at the safe minimum (MIN_FIRST_RANGE above the rest),
 *   marked for the physio, and counting starts. That range is provisional: a later rep of NORMAL_REP_P or more above the
 *   rest is counted, becomes the range, and takes the mark off.
 */
export const START_ABOVE_REST = 0.25;
/** Keep measuring the same side: how much clearer the other side must look, and for how long, before the side changes. */
export const SIDE_MARGIN = 0.1;
export const SIDE_SWITCH_MS = 500;
export const SMALL_MOVE_P = 0.1;
export const SMALL_MOVES_TO_ACT = 2;
export const RANGE_WAIT_MS = 15000;
export const NORMAL_REP_P = 0.5;
/** A small movement still open after this long is a change of resting posture, not a movement. */
const SMALL_MOVE_MAX_MS = 8000;
/** The person's own rest may read beyond the textbook rest by up to this share of the range. */
const REST_BELOW_P = 0.3;
/** "Still" for learning the rest: the metric moves by no more than this share of the range (or 8 degrees / 1 cm) in a second. */
const REST_STILL_P = 0.12;
/** While the rest has not been learned, how long before the person is asked to stay still, and how often after that. */
const REST_NUDGE_MS = 4000;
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

interface FaultState {
  since: number | null;
  /** Frames in a row the fault has been seen. */
  frames: number;
  active: boolean;
  lastCue: number;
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

/** FIX-15: the side that led at the top of the rep (frames within PEAK_WINDOW of the peak); null if not told apart. */
function votedSide(votes: { p: number; s: Side | null }[], peakP: number): Side | null {
  const top = votes.filter((v) => v.p >= peakP - PEAK_WINDOW && v.s !== null);
  if (!top.length) return null;
  const left = top.filter((v) => v.s === "left").length;
  return left * 2 === top.length ? null : left * 2 > top.length ? "left" : "right";
}

class SideMachine {
  phase: "rest" | "active" = "rest";
  startT = 0;
  peakP = -Infinity;
  peakV = NaN;
  atPeakSince: number | null = null;
  heldMs = 0;
  faultsInRep = new Set<string>();
  faults = new Map<string, FaultState>();
  /** Per rep: how long each fault was active, and which were active at the top of the movement. */
  faultMs = new Map<string, number>();
  /** FA1: active time per fault rule with its landmarks seen / not seen, this rep. */
  checkSeenMs = new Map<string, [number, number]>();
  peakFaults = new Set<string>();
  secondary = new Map<string, SecondaryAcc>();
  value: number | null = null;
  progress = 0;
  /** Recent resting values of relative fault measures (see FaultRule.measure). */
  restMeasures = new Map<string, number[]>();
  // hold
  holdStart: number | null = null;
  lastInZone = 0;
  holdAccMs = 0;
  holdBest = NaN;
  holdDoneThisSegment = false;
  best = NaN;
  /** RepRule.trackedCycle: time of the last frame this side's reps were stepped on (a tracked frame). */
  lastStepT: number | null = null;
  /** Learned resting progress (RepRule.restAdapt): 0 = rests at the definition's `rest`. */
  restP = 0;
  /** First-rep range: the rest has been seen still (no rep may start before); the person's own top (progress), tries so far. */
  restLearned = false;
  rangeRef: number | null = null;
  rangeTries = 0;
  rangeBest = -Infinity;
  /** The person's own rest (progress), not clamped to the textbook rest; null until learned. */
  rest0: number | null = null;
  /** When this side was last in a movement (the rest is learned only from time wholly after it). */
  lastActiveT = -Infinity;
  /** A small movement under way while the first rep is awaited. */
  small: { t: number; peak: number } | null = null;
  /** The range was set at the safe minimum (movements stayed small); provisional until a normal-sized rep replaces it. */
  rangeSmall = false;
  rangeProvisional = false;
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
  /** FIX-10: corroboration reference values on recent resting frames, and this rep's measures with the progress they were taken at. */
  corrRef: number[] = [];
  corrS: { p: number; c: number }[] = [];
  /** FIX-15: side votes with their progress (RepRule.attributeSide). */
  sideVotes: { p: number; s: Side | null }[] = [];
  side: Side;

  constructor(side: Side) {
    this.side = side;
  }

  resetRep(): void {
    this.corrS = [];
    this.sideVotes = [];
    this.feetS = [];
    this.samples = [];
    this.topP = -Infinity;
    this.peakP = -Infinity;
    this.peakV = NaN;
    this.atPeakSince = null;
    this.heldMs = 0;
    this.faultsInRep.clear();
    this.faultMs.clear();
    this.checkSeenMs.clear();
    this.peakFaults.clear();
    this.secondary.clear();
    this.troughP = Infinity;
    this.troughT = 0;
  }

  /** Faults active right now (past the persistence gate). */
  activeFaultIds(): string[] {
    const ids: string[] = [];
    for (const [id, st] of this.faults) if (st.active) ids.push(id);
    return ids;
  }
}

/**
 * A start reading is steady when most samples sit close to the middle value: a few jittery
 * frames are fine, a person still moving is not.
 */
function steadyStart(samples: number[], mid: number, unit: string): boolean {
  const tolerance = unit === "deg" ? 8 : unit === "cm" ? 3 : Infinity;
  const close = samples.filter((v) => Math.abs(v - mid) <= tolerance).length;
  return close >= 0.8 * samples.length;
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
  readonly def: ExerciseDefinition;
  readonly repRule: (Required<Omit<RepRule, "corroborate" | "attributeSide">> & Pick<RepRule, "corroborate" | "attributeSide">) | null;
  readonly holdRule: HoldRule | null;
  private readonly opts: Required<Pick<TrackerOptions, "baselineMs" | "minVisibility">> & TrackerOptions;
  private machines: SideMachine[] = [];
  private lockedSide: Side | null;
  private baseline = new Map<Side, number>();
  private baselineSamples = new Map<Side, number[]>();
  private baselineStart: number | null = null;
  private baselineDone: boolean;
  private reps: RepRecord[] = [];
  private uncertain: RepRecord[] = [];
  /** First-rep range (TrackerOptions.firstRepRange; rep exercises only). */
  private readonly rangeOn: boolean;
  private ranges: { side: Side | null; peak: number; progress: number; tries: number; belowMinimum?: boolean; provisional?: boolean }[] = [];
  /** Small first movements: small clear movements seen, time waited, and whether the one response has been given. */
  private smallMoves = 0;
  private learnMs = 0;
  private rangeAsked = false;
  private noRangeRetry = false;
  private rangeAnnounced = false;
  private restWaitSince: number | null = null;
  private restNudgedAt = -Infinity;
  /** Balance on either leg: a front-view one-sided hold with no side given follows whichever foot is lifted. */
  private autoSide = false;
  private baselineTurns: number[] = [];
  /** FIX-10: corroboration reference values over the last 3 s (all frames). */
  private corrRecent: { t: number; v: number }[] = [];
  private holds: HoldRecord[] = [];
  private faultCounts: Record<string, number> = {};
  private firstT: number | null = null;
  private lastT = 0;
  private frames = 0;
  private visibleFrames = 0;
  private activeMs = 0;
  private wasVisible = true;
  private lastVisibility = 0;
  private status: TrackerStatus = "ready";
  private missing: number[] = [];
  private turn: number | null = null;
  private wrongView = false;
  private wrongViewSince: number | null = null;
  private rightViewSince: number | null = null;
  private placed: boolean;
  private readonly countPts: number[];
  private readonly formPts: number[];
  private readonly checkStart: boolean;
  private framingNow: FramingIssue | null = null;
  private formUnseen: number[] = [];
  private issueSince: number | null = null;
  private announced: FramingIssue | null = null;
  private placeSince: number | null = null;
  /** Camera sprint C: placed at least once (re-placement uses REPLACE_IN_MS). */
  private everPlaced = false;
  /** In the right place: the reason now, the reason last said, and where the body was when the steady moment began. */
  private placeWhy: PlaceReason | null = null;
  private whySince: number | null = null;
  private whySaid: PlaceReason | null = null;
  private steadyAt: { size: number; x: number; y: number } | null = null;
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
    this.opts = { baselineMs: 1500, minVisibility: 0.5, ...options };
    this.repRule = def.reps
      ? {
          enter: 0.35,
          exit: 0.15,
          full: COUNT_FROM_RANGE,
          partial: IGNORE_BELOW_RANGE,
          minRepMs: 500,
          holdMs: 0,
          restAdapt: 0,
          plantedFeet: 0,
          trackedCycle: false,
          ...def.reps,
          ...options.overrides?.reps,
        }
      : null;
    this.holdRule = def.hold ? { ...def.hold, ...options.overrides?.hold } : null;
    this.lockedSide = options.side ?? null;
    this.placed = !options.placement;
    this.countPts = countingPoints(def, options.framing ?? "full");
    this.formPts = formPoints(def, this.countPts);
    // The trunk check (upright or lying) looks at shoulders and hips: skipped when the exercise does not track the hips.
    this.checkStart = this.countPts.includes(23) || this.countPts.includes(24);
    this.baselineDone = !def.metric.baselineOf;
    this.rangeOn = !!options.firstRepRange && !!this.repRule;
    if (def.laterality === "alternating" && !this.repRule?.attributeSide) {
      this.machines = [new SideMachine("left"), new SideMachine("right")];
    }
  }

  private ensureMachines(f: PoseFrame): void {
    if (this.machines.length) return;
    const side = this.lockedSide ?? nearSide(f);
    // Balance on either leg (28 Dec 2026): a one-sided hold seen from the front, with no side given, is not locked to the
    // leg that happened to look nearer on the first frame; it follows the lifted foot (see sideFor).
    this.autoSide = this.def.laterality === "unilateral" && !this.lockedSide && !!this.holdRule && !this.repRule && this.def.view === "front";
    if (this.def.laterality === "unilateral" && !this.autoSide) this.lockedSide = side;
    this.machines = [new SideMachine(side)];
  }

  /** For bilateral exercises viewed from the side, follow the near side each frame. */
  /** FIX-15: one cycle detector with per-rep side attribution (RepRule.attributeSide). */
  private get attributed(): boolean {
    return this.def.laterality === "alternating" && !!this.repRule?.attributeSide;
  }

  /**
   * Keep measuring the same side (28 Dec 2026). A both-sides exercise seen from the side is measured on the side nearer
   * the camera. Picking that side afresh on every frame made the reading jump between the left and the right limb when
   * the two looked about equally clear. Now the side is picked once and changed only when the other side has been
   * clearly better seen (by SIDE_MARGIN) for SIDE_SWITCH_MS, and never in the middle of a rep or a hold. Draft values.
   */
  private measured: Side | null = null;
  private otherSince: number | null = null;
  private measuredAt = -Infinity;
  /** The side being measured now, for a both-sides exercise (null before the first frame). */
  get measuredSide(): Side | null {
    return this.measured;
  }
  private steadySide(m: SideMachine, f: PoseFrame): Side {
    if (this.measured !== null && f.t === this.measuredAt) return this.measured;
    this.measuredAt = f.t;
    const near = nearSide(f);
    if (this.measured === null) return (this.measured = near);
    if (near === this.measured) {
      this.otherSince = null;
      return this.measured;
    }
    if (m.phase === "active" || m.holdStart !== null) return this.measured;
    const limb = (s: Side) => [LM[`${s}Shoulder`], LM[`${s}Hip`], LM[`${s}Knee`], LM[`${s}Ankle`], LM[`${s}Elbow`]];
    if (visibility(f, limb(near)) <= visibility(f, limb(this.measured)) + SIDE_MARGIN) {
      this.otherSince = null;
      return this.measured;
    }
    this.otherSince ??= f.t;
    if (f.t - this.otherSince >= SIDE_SWITCH_MS) {
      this.measured = near;
      this.otherSince = null;
    }
    return this.measured;
  }

  private sideFor(m: SideMachine, f: PoseFrame): Side {
    if ((this.def.laterality === "bilateral" || this.attributed) && !this.opts.side) return this.steadySide(m, f);
    if (this.autoSide && m.holdStart === null) {
      // Not holding: the side is whichever reads further toward the hold (the lifted foot). Kept while a hold is under way.
      const ctx = { baseline: this.baseline.get(m.side) ?? null };
      const l = this.def.metric.compute(f, "left", ctx), r = this.def.metric.compute(f, "right", ctx);
      if (l !== null && r !== null && Number.isFinite(l) && Number.isFinite(r)) {
        const gte = this.holdRule!.comparator === "gte";
        m.side = (gte ? l >= r : l <= r) ? "left" : "right";
      }
    }
    return m.side;
  }

  update(f: PoseFrame): TrackerEvent[] {
    const events: TrackerEvent[] = [];
    if (this.firstT === null) this.firstT = f.t;
    const dt = this.frames > 0 ? Math.min(f.t - this.lastT, 200) : 0;
    if (this.frames > 0 && f.t - this.lastT >= TRACKING_GAP_MS) this.abandonAfterGap();
    this.lastT = f.t;
    this.frames++;
    this.ensureMachines(f);

    // FIX-10: corroboration reference from every frame (including while being placed, standing in the start position),
    // so the first rep after placement has one too.
    const cref = this.repRule?.corroborate?.reference(f);
    if (cref !== null && cref !== undefined && Number.isFinite(cref)) {
      this.corrRecent.push({ t: f.t, v: cref });
      while (this.corrRecent.length && this.corrRecent[0]!.t < f.t - 3000) this.corrRecent.shift();
    }

    // Person re-acquisition (13 Dec, from the external developer's work): identity is not established by re-acquisition, so
    // counting pauses and needs a fresh readiness confirmation: the existing re-placement (start position for
    // REPLACE_IN_MS, then the rest zone). Reps and holds already recorded are kept.
    if (f.reacquired) {
      if (this.opts.placement && this.placed) this.pausePlacement(events, null);
      else for (const m of this.machines) m.rearm = true;
      // 28 Dec 2026: the person was lost and found again, so they may stand differently now. The starting position is
      // learned again before counting goes on: the start reading, the resting position and the measured side. The count
      // so far and the person's range are kept.
      this.baselineDone = !this.def.metric.baselineOf;
      this.baselineStart = null;
      this.baselineSamples.clear();
      this.baselineTurns = [];
      this.measured = null;
      this.otherSince = null;
      for (const m of this.machines) {
        m.rearm = true;
        m.restLearned = false;
        m.recentP = [];
        m.small = null;
      }
    }

    // Placement gate: whole body in the box, in the starting position.
    if (this.opts.placement && !this.stepPlacement(f, events)) {
      this.status = "placing";
      return events;
    }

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
    this.turn = bodyTurn(f);
    if (this.turn !== null) {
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
      }
    }
    if (this.wrongView) {
      this.status = "wrong-view";
      return events;
    }

    // Neutral baseline capture.
    if (!this.baselineDone) {
      this.status = "calibrating";
      // 28 Dec 2026 (phone test: chin tuck learned its start while the person still faced the phone): the start reading
      // is taken only on frames in the right view. A wrong-view frame (not yet long enough to say "turn side-on")
      // throws the reading away, so the 1.5 s begin after the person has turned.
      if (this.turn !== null && this.wrongViewSince !== null) {
        this.baselineStart = null;
        this.baselineSamples.clear();
        this.baselineTurns = [];
        return events;
      }
      if (this.baselineStart === null) this.baselineStart = f.t;
      if (this.turn !== null) this.baselineTurns.push(this.turn);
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
          if (!arr || !arr.length) continue;
          const mid = median(arr);
          if (!steadyStart(arr, mid, this.def.metric.unit) || Math.abs(mid) > (this.def.metric.baselineLimit ?? Infinity)) usable = false;
          taken.set(m.side, mid);
        }
        // Still turning toward the right view (more than 20 degrees of body turn within the reading): not a start position.
        if (this.baselineTurns.length && Math.max(...this.baselineTurns) - Math.min(...this.baselineTurns) > 20) usable = false;
        this.baselineTurns = [];
        if (!usable) {
          // Moving, or not in the start position (e.g. still looking aside): take it again.
          this.baselineStart = f.t;
          this.baselineSamples.clear();
          events.push({ type: "baseline-retry" });
          return events;
        }
        for (const [s, v] of taken) this.baseline.set(s, v);
        this.baselineDone = true;
        // The start reading needed stillness already: the rest counts as learned (it keeps adapting while resting).
        for (const m of this.machines) {
          m.restLearned = true;
          m.rest0 = 0; // the reading is measured from this start reading, so the rest is at zero
        }
        events.push({ type: "baseline-ready" });
      }
      return events;
    }

    // Defect A (attempt 2): measured from the last frame the reps could be counted on, so a gap in frames, joints out of
    // view, the wrong view or being out of place all count as a tracking gap.
    let anyActive = false;
    let anyHolding = false;
    for (const m of this.machines) {
      const side = this.sideFor(m, f);
      const v = this.def.metric.compute(f, side, { baseline: this.baseline.get(m.side) ?? null });
      m.value = v !== null && Number.isFinite(v) ? v : null;
      if (m.value === null) continue;

      this.updateSecondary(m, f, side);
      this.evaluateFaults(m, f, side, dt, events);

      if (this.repRule) {
        this.stepReps(m, f.t, events, f);
        if (m.phase === "active") anyActive = true;
      }
      if (this.holdRule) {
        if (this.stepHold(m, f.t, events)) anyHolding = true;
      }
    }
    if (anyActive || anyHolding) this.activeMs += dt;
    this.status = anyHolding ? "holding" : anyActive ? "active" : "ready";
    if (this.rangeOn && this.machines.some((m) => m.rangeRef === null)) {
      if (this.machines.every((m) => m.restLearned)) {
        this.restWaitSince = null;
        if (!this.rangeAnnounced) {
          this.rangeAnnounced = true;
          this.smallMoves = 0;
          this.learnMs = 0;
          events.push({ type: "range-start", sides: this.machines.length });
        }
        // Small first movements: the person is in place and at rest, and no first rep has registered.
        if (!anyActive) this.learnMs += dt;
        // After pain was reported nothing is asked and nothing is waited for: straight to the minimum range.
        if (this.noRangeRetry) this.setMinimumRange(events);
        else if (this.smallMoves >= SMALL_MOVES_TO_ACT || this.learnMs >= RANGE_WAIT_MS) {
          const moved = this.smallMoves > 0;
          this.smallMoves = 0;
          this.learnMs = 0;
          if (!this.rangeAsked) {
            this.rangeAsked = true;
            events.push({ type: "range-retry", side: null, reason: moved ? "small" : "waiting" });
          } else this.setMinimumRange(events);
        }
      } else {
        // The rest has not been seen still yet: no rep can start. Shown as "hold still"; said after a few seconds.
        this.status = "calibrating";
        this.restWaitSince ??= f.t;
        if (f.t - Math.max(this.restWaitSince, this.restNudgedAt) >= REST_NUDGE_MS) {
          this.restNudgedAt = f.t;
          events.push({ type: "baseline-retry" });
        }
      }
    } else if (this.rangeOn && !anyActive && this.machines.some((m) => !m.restLearned)) {
      // The starting position is being learned again after the person came back: the same "hold still".
      this.status = "calibrating";
      this.restWaitSince ??= f.t;
      if (f.t - Math.max(this.restWaitSince, this.restNudgedAt) >= REST_NUDGE_MS) {
        this.restNudgedAt = f.t;
        events.push({ type: "baseline-retry" });
      }
    } else this.restWaitSince = null;
    return events;
  }

  /** First-rep range: the progress a rep must reach to count for this side (the person's own range once it is set). */
  private countLine(m: SideMachine): number {
    const r = this.repRule!;
    const b = this.restOf(m);
    return this.rangeOn && m.rangeRef !== null ? b + COUNT_FROM_RANGE * (m.rangeRef - b) : r.full;
  }

  /** First-rep range: below this a counted rep "didn't go all the way". */
  private allTheWayLine(m: SideMachine): number {
    // A range set at the safe minimum is not a measure of how far the person can go: nothing is called short of it.
    if (m.rangeSmall) return -Infinity;
    const b = this.restOf(m);
    return this.rangeOn && m.rangeRef !== null ? b + ALL_THE_WAY_RANGE * (m.rangeRef - b) : ALL_THE_WAY_RANGE;
  }

  /** The person's own resting progress for the first-rep range (not clamped to the textbook rest once it is known). */
  private restOf(m: SideMachine): number {
    return m.rest0 ?? m.restP;
  }

  /**
   * Small first movements: no more asking. Every side still without a range gets the safe minimum, marked for the physio
   * and provisional (a later normal-sized rep replaces it), and counting starts.
   */
  private setMinimumRange(events: TrackerEvent[]): void {
    const r = this.repRule!;
    for (const m of this.machines) {
      if (m.rangeRef !== null) continue;
      const ref = Math.min(1, this.restOf(m) + MIN_FIRST_RANGE);
      m.rangeRef = ref;
      m.rangeSmall = true;
      m.rangeProvisional = true;
      m.small = null;
      const side = this.def.laterality === "bilateral" || this.attributed ? null : m.side;
      const peak = r.rest + ref * (r.target - r.rest);
      this.ranges.push({ side, peak, progress: Math.round(ref * 100) / 100, tries: m.rangeTries, belowMinimum: true, provisional: true });
      events.push({ type: "range-set", side, peak, progress: ref, remaining: 0, small: true });
    }
  }

  /**
   * The person reported pain (or the app otherwise must not ask again): the range rep is never asked for a second time;
   * whatever the next or the last try showed is taken.
   */
  endRangeTries(): void {
    this.noRangeRetry = true;
  }

  /** Start a new range rep for every side (e.g. at the start of a new set, if the app wants the range learned again). */
  relearnRange(): void {
    for (const m of this.machines) {
      m.rangeRef = null;
      m.rangeTries = 0;
      m.rangeBest = -Infinity;
    }
    this.rangeAnnounced = false;
    for (const m of this.machines) {
      m.rangeSmall = false;
      m.rangeProvisional = false;
      m.small = null;
    }
    // The one spoken response stays used up for this exercise run (rangeAsked is not reset): a later set that again
    // shows only small movements goes to the minimum range without asking.
    this.smallMoves = 0;
    this.learnMs = 0;
  }

  /**
   * Returns whether the person is in place (counting allowed). Fix 2.2: only the landmarks this exercise counts with
   * must be in frame (presence or position, see framing.ts), and the same test is used to pause and to resume.
   */
  private stepPlacement(f: PoseFrame, events: TrackerEvent[]): boolean {
    const pos = this.def.position;
    const issue = framingIssue(f, this.countPts, pos, this.def.view);
    this.framingNow = issue;
    this.formUnseen = this.formPts.filter((i) => outAt(f, i, pos) !== null);
    const gapBefore = this.placeLastT === null ? 0 : f.t - this.placeLastT;
    this.placeLastT = f.t;
    if (!this.placed) {
      if (this.everPlaced && gapBefore > REPLACE_MAX_GAP_MS) this.placeSince = null;
      const why = this.placeReason(f, issue);
      this.placeWhy = why;
      if (why === null) {
        this.issueSince = null;
        this.whySince = null;
        this.placeSince ??= f.t;
        if (f.t - this.placeSince >= (this.everPlaced ? REPLACE_IN_MS : PLACE_IN_MS)) {
          // Camera sprint C (attempt 2): back in place, a rep starts only once the rest zone has been seen.
          if (this.everPlaced) for (const m of this.machines) m.rearm = true;
          this.placed = true;
          this.everPlaced = true;
          this.outSince = null;
          this.announced = null;
          this.whySaid = null;
          this.steadyAt = null;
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
            this.whySaid = null;
            events.push({ type: "framing", issue });
          }
        } else this.issueSince = null;
        // The same for a reason that is not about the picture's edges.
        if (!issue && why !== this.whySaid) {
          this.whySince ??= f.t;
          if (f.t - this.whySince >= PLACE_IN_MS) {
            this.whySaid = why;
            this.whySince = null;
            this.announced = null;
            events.push({ type: "place-reason", reason: why });
          }
        } else this.whySince = null;
      }
      return this.placed;
    }
    this.placeWhy = null;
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

  /**
   * In the right place? Null when everything is right (the steady moment then runs), otherwise the one reason that
   * helps most. From the picture only: parts in view, body large enough, right way round, starting posture, steady.
   */
  private placeReason(f: PoseFrame, issue: FramingIssue | null): PlaceReason | null {
    // Coming back after a pause: the same test as staying in place (in the picture, in the starting posture), so
    // resuming is never stricter than staying. Size, direction and steadiness are asked only the first time.
    if (this.everPlaced && !issue) return !this.checkStart || inStartPosition(f, this.def.position) ? null : "get-in-position";
    if (issue) {
      const e = issue.edges;
      this.steadyAt = null;
      return (e.includes("top") && e.includes("bottom")) || (e.includes("left") && e.includes("right")) ? "too-close" : "not-in-view";
    }
    const body = bodyInPicture(f, this.checkStart);
    if (body && body.size < MIN_BODY_SIZE) {
      this.steadyAt = null;
      return "too-far";
    }
    const turn = bodyTurn(f);
    if (turn !== null && (this.def.view === "side" ? turn < SIDE_MIN_TURN : turn > FRONT_MAX_TURN)) {
      this.steadyAt = null;
      return this.def.view === "side" ? "turn-side" : "face-camera";
    }
    if (this.checkStart && !inStartPosition(f, this.def.position)) {
      this.steadyAt = null;
      return "get-in-position";
    }
    // Steady for a moment: someone walking in is fully in view long before they have stopped. Walking shows as moving
    // across the picture or changing size; moving up and down on the spot (a squat begun early) is not walking.
    if (body) {
      const a = this.steadyAt;
      if (a && (Math.abs(body.x - a.x) > STEADY_DRIFT * a.size || Math.abs(body.size - a.size) > STEADY_DRIFT * a.size)) {
        this.steadyAt = body;
        return "hold-still";
      }
      this.steadyAt ??= body;
    }
    return null;
  }

  /** Pause counting (out of place, or a person re-acquired): drop the rep or hold under way and wait for a fresh placement. */
  private pausePlacement(events: TrackerEvent[], issue: FramingIssue | null): void {
    this.placed = false;
    this.placeSince = null;
    this.issueSince = null;
    this.announced = issue;
    this.whySince = null;
    this.whySaid = null;
    this.steadyAt = null;
    for (const m of this.machines) {
      m.phase = "rest";
      m.resetRep();
      m.livePhase = "rest";
      m.restBuf = [];
      m.cycleBuf = [];
      m.statBuf = [];
      m.shadow = null;
      this.pauseHold(m);
    }
    events.push({ type: "placement", ok: false, issue });
  }

  /**
   * FIX-10: the resting reference for corroboration: the median over recent rest-zone frames, or, before three of those
   * exist (first rep right after placement), the most upright 20% of the last 3 s (the largest reference values).
   */
  private corrReference(m: SideMachine): number | null {
    if (m.corrRef.length >= 3) return medianOf(m.corrRef);
    if (this.corrRecent.length < 5) return null;
    const v = this.corrRecent.map((x) => x.v).sort((a, b) => a - b);
    return v[Math.floor(v.length * 0.8)]!;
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
    for (const rule of this.def.faults) {
      const st = m.faults.get(rule.id) ?? { since: null, frames: 0, active: false, lastCue: -Infinity };
      const applies = rule.phase === "any" || moving;
      let hit = false;
      // CF2: a form check is judged only on frames where its landmarks are reliable (visibility and presence).
      // D-FORM-1: or where the camera view does not allow the check (rule.assessable).
      const seen = (!rule.uses || reliable(f, rule.uses(side))) && (rule.assessable?.(f, side) ?? true);
      if (m.phase === "active") {
        const c = m.checkSeenMs.get(rule.id) ?? [0, 0];
        c[seen ? 0 : 1] += dt;
        m.checkSeenMs.set(rule.id, c);
      }
      if (rule.measure && seen) {
        let v: number | null = null;
        try {
          v = rule.measure(f, side);
        } catch {
          v = null;
        }
        if (v !== null && Number.isFinite(v)) {
          const rest = m.restMeasures.get(rule.id) ?? [];
          if (!moving) {
            rest.push(v);
            if (rest.length > 15) rest.shift();
            m.restMeasures.set(rule.id, rest);
          } else if (applies && rest.length >= 5) {
            hit = v - median(rest) > (rule.rise ?? 0);
          }
        }
      } else if (applies && seen) {
        try {
          hit = rule.test(f, side);
        } catch {
          hit = false;
        }
      }
      if (hit) {
        if (st.since === null) st.since = f.t;
        st.frames++;
        if (!st.active && f.t - st.since >= FAULT_DEBOUNCE_MS && st.frames >= FAULT_MIN_FRAMES) {
          st.active = true;
          this.faultCounts[rule.id] = (this.faultCounts[rule.id] ?? 0) + 1;
        }
        if (st.active) {
          m.faultsInRep.add(rule.id);
          if (m.phase === "active") m.faultMs.set(rule.id, (m.faultMs.get(rule.id) ?? 0) + dt);
          if (f.t - st.lastCue >= FAULT_CUE_INTERVAL_MS) {
            st.lastCue = f.t;
            events.push({ type: "fault", side: this.def.laterality === "bilateral" ? null : m.side, fault: rule });
          }
        }
      } else {
        st.since = null;
        st.frames = 0;
        st.active = false;
      }
      m.faults.set(rule.id, st);
    }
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
    if ((!r.restAdapt && !this.rangeOn) || span === 0) return;
    const buf = m.recentP;
    buf.push({ t, p });
    while (buf.length && buf[0]!.t < t - REST_STEADY_MS) buf.shift();
    if (t - buf[0]!.t < REST_STEADY_MS * 0.9) return;
    let lo = Infinity, hi = -Infinity, sum = 0;
    for (const x of buf) { lo = Math.min(lo, x.p); hi = Math.max(hi, x.p); sum += x.p; }
    if (r.restAdapt) {
      const maxP = r.restAdapt / span;
      if (!((hi - lo) * span > REST_STEADY || hi > r.exit + maxP)) m.restP = Math.max(0, Math.min(maxP, sum / buf.length));
    }
    if (m.phase === "active") m.lastActiveT = t;
    // Only a second that lies wholly in the rest phase: the end of the rep just finished is not rest.
    if (!this.rangeOn || m.phase !== "rest" || t - m.lastActiveT < REST_STEADY_MS) return;
    // First-rep range: one still second near the resting end of the movement is the person's rest. Without restAdapt
    // the start and return lines follow it too (re-learned at every still rest), within REST_MAX_P of the definition.
    const still = Math.max(REST_STILL_P, (this.def.metric.unit === "cm" ? 1 : REST_STEADY) / span);
    // The lower quartile of the second, not its average: the first moments of the next movement are still inside the
    // "still" band, and averaging them in read the rest a few percent of the range too high (28 Dec 2026: a first rep
    // just over the minimum was then judged too small, and one just under it never started). The rest is the low end
    // of the movement, so the lower quartile holds it while up to three quarters of the second is already moving.
    const sorted = buf.map((x) => x.p).sort((a, b) => a - b);
    const mid = sorted[Math.floor((sorted.length - 1) * 0.25)]!;
    if (hi - lo > still || mid > REST_MAX_P) return;
    // Not while a small movement is under way: held for a second it would be taken for a new rest.
    if (m.small !== null) return;
    if (!r.restAdapt) m.restP = Math.max(0, Math.min(REST_MAX_P, mid));
    m.rest0 = Math.max(-REST_BELOW_P, Math.min(REST_MAX_P, mid));
    m.restLearned = true;
    // The range is kept across a re-learned rest while it is still right. If the new rest leaves less than a starting
    // movement below the person's top, the range no longer fits and is learned again.
    if (m.rangeRef !== null && m.rangeRef - m.rest0 < START_ABOVE_REST) {
      m.rangeRef = null;
      m.rangeTries = 0;
      m.rangeBest = -Infinity;
      m.rangeSmall = false;
      m.rangeProvisional = false;
      this.rangeAnnounced = false;
    }
  }

  /** Defect A: drop the rep under way (no rep, no partial) and wait for the rest zone before the next one. */
  private abandonAfterGap(): void {
    for (const m of this.machines) this.abandonRep(m);
  }

  private abandonRep(m: SideMachine): void {
    m.phase = "rest";
    m.livePhase = "rest";
    m.resetRep();
    m.shadow = null;
    m.restBuf = [];
    m.cycleBuf = [];
    m.statBuf = [];
    m.rearm = true;
  }

  private stepReps(m: SideMachine, t: number, events: TrackerEvent[], f: PoseFrame): void {
    const r = this.repRule!;
    // Defect E attempt 4: a rep whose cycle went unseen for TRACKING_GAP_MS has no evidence it happened.
    if (r.trackedCycle && m.phase === "active" && m.lastStepT !== null && t - m.lastStepT >= TRACKING_GAP_MS) this.abandonRep(m);
    m.lastStepT = t;
    const v = m.value!;
    const p = this.progressOf(v);
    m.progress = p;
    this.learnRest(m, t, p);
    let exitP = r.exit + m.restP;
    let enterP = Math.max(r.enter, exitP + REST_HYSTERESIS);
    // First-rep range: the start and return lines sit above the person's OWN rest (START_ABOVE_REST, about a quarter of
    // the textbook range); once their range is known, a movement starts by half of it at the latest, so a small but
    // honest range is not shut out by the textbook start line.
    if (this.rangeOn && m.rest0 !== null) {
      const b = m.rest0, back = Math.min(r.exit, START_ABOVE_REST - REST_HYSTERESIS);
      if (m.rangeRef === null) {
        exitP = b + back;
        enterP = b + START_ABOVE_REST;
      } else {
        const own = m.rangeRef - b;
        exitP = b + Math.min(back, 0.25 * own);
        enterP = b + Math.min(START_ABOVE_REST, 0.5 * own);
      }
    }
    // Phase 4 UN: stationary windows, independent of the rep state (analysis only).
    const sig: SignalSample = { t, v, p, ok: reliable(f, this.def.required(this.sideFor(m, f))) };
    this.stepStationary(m, sig, exitP);
    if (m.phase === "rest") {
      // Phase 4 AV: frames since the previous cycle, for the cycle start.
      m.cycleBuf.push(sig);
      while (m.cycleBuf.length && m.cycleBuf[0]!.t < t - CYCLE_LOOKBACK_MS) m.cycleBuf.shift();
      // TR2: the person's own resting value, from the last REST_WINDOW_MS before a rep.
      // Phase 4 attempt 2 (BM6): only frames in the rest zone (progress at or below the exit level), so the start of the
      // movement toward the rep's start level does not pull the resting value (seen on shallow reps).
      if (p <= exitP) {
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
      // Small first movements: a clear movement that stays under the start line and comes back to rest.
      if (this.rangeOn && m.rangeRef === null && m.restLearned && m.rest0 !== null && !m.rearm) {
        if (m.small === null) {
          if (p >= m.rest0 + SMALL_MOVE_P && p < enterP) m.small = { t, peak: p };
        } else {
          m.small.peak = Math.max(m.small.peak, p);
          m.lastActiveT = t; // a small movement is movement: the rest is learned only from time wholly after it
          const d = t - m.small.t;
          if (p <= m.rest0 + SMALL_MOVE_P / 2) {
            if (d >= r.minRepMs) this.smallMoves++;
            m.small = null;
          } else if (d > SMALL_MOVE_MAX_MS) m.small = null;
        }
      } else m.small = null;
      if (p >= enterP && !m.rearm && (!this.rangeOn || m.restLearned)) {
        m.small = null;
        m.phase = "active";
        m.startT = t;
        m.resetRep();
        m.shadow = null;
        m.restValue = m.restBuf.length >= 3 ? medianOf(m.restBuf.map((x) => x.v)) : null;
      } else {
        m.livePhase = "rest";
      }
    }
    if (m.phase === "active") {
      m.samples.push(this.sampleOf(m, f, t, v, p));
      if (r.attributeSide) m.sideVotes.push({ p, s: r.attributeSide(f) });
      const ref = this.corrReference(m);
      if (r.corroborate && ref !== null) {
        const c = r.corroborate.measure(f, ref);
        if (c !== null && Number.isFinite(c)) m.corrS.push({ p, c });
      }
      if (r.plantedFeet) {
        const ft = feetOf(f);
        if (ft) m.feetS.push({ t, ...ft });
      }
      if (p > m.peakP) {
        // A new top of the movement: the faults that matter are the ones present up here.
        if (p > m.peakP + PEAK_WINDOW) m.peakFaults.clear();
        m.peakP = p;
        m.peakV = v;
      }
      // PH3: live phase. Out while the movement still goes further; peak once it stops for LIVE_PEAK_MS; return below the window.
      if (p > m.topP + LIVE_RISE) {
        m.topP = p;
        m.topT = t;
      }
      m.livePhase = p < m.peakP - PEAK_WINDOW ? "return" : t - m.topT >= LIVE_PEAK_MS ? "peak" : m.livePhase === "return" ? "return" : "out";
      if (p >= m.peakP - PEAK_WINDOW) for (const id of m.activeFaultIds()) m.peakFaults.add(id);
      if (p >= this.countLine(m)) {
        if (m.atPeakSince === null) m.atPeakSince = t;
        m.heldMs = Math.max(m.heldMs, t - m.atPeakSince);
      } else {
        m.atPeakSince = null;
      }
      if (r.restAdapt && m.peakP >= Math.min(r.partial, this.countLine(m))) {
        // Continuous reps without a pause at the top: the person came back up to a top within the
        // restAdapt band and is going down again, so that top ended the rep and starts the next.
        const maxP = r.restAdapt / Math.abs(r.target - r.rest);
        if (p < m.troughP) { m.troughP = p; m.troughT = t; }
        if (m.troughP <= r.exit + maxP && p >= m.troughP + REST_REVERSAL) {
          const top = m.troughT;
          // The frames after the top belong to the next rep.
          const nextSamples = m.samples.filter((x) => x.t >= top);
          const nextFeet = m.feetS.filter((x) => x.t >= top);
          m.samples = m.samples.filter((x) => x.t <= top);
          this.closeRep(m, top, events);
          m.phase = "active";
          m.startT = top;
          m.peakP = p;
          m.peakV = v;
          m.samples = nextSamples;
          m.feetS = nextFeet;
          m.topP = p;
          m.topT = t;
          m.livePhase = "out";
          return;
        }
      }
      if (p <= exitP) {
        this.closeRep(m, t, events);
        m.phase = "rest";
        m.livePhase = "rest";
        m.restBuf = [];
        m.cycleBuf = [];
      }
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
  private closeRep(m: SideMachine, t: number, events: TrackerEvent[]): void {
    const r = this.repRule!;
    const dur = t - m.startT;
    // D-MR-1 attempt 2: net feet travel between the start and the end of the rep, on reliable ankle frames only.
    const feetTravel = r.plantedFeet ? this.feetTravel(m, t) : null;
    const stepped = feetTravel !== null && feetTravel > r.plantedFeet;
    // First-rep range: while this side's range is not set, the movement is the range rep (or a try at it), not a rep.
    const learning = this.rangeOn && m.rangeRef === null;
    const line = this.countLine(m);
    if (dur >= r.minRepMs && (learning || m.peakP >= (this.rangeOn ? line : r.partial)) && !stepped) {
      const reachedFull = learning ? m.peakP - this.restOf(m) >= MIN_FIRST_RANGE : m.peakP >= line;
      // The end hold is not asked of the range rep: it is about how far, not how long.
      const heldEnough = learning || m.heldMs >= r.holdMs;
      // Form does not decide whether a rep counts (head's rule, 17 Dec 2026: "If it's done, it's done"). A fault at
      // the top of the movement, or for a large share of the rep, is written on the rep as a correction note;
      // depth and the end hold still decide whether the rep counts.
      const repFaults = new Set<string>();
      for (const id of m.faultsInRep) {
        if (m.peakFaults.has(id) || (m.faultMs.get(id) ?? 0) >= FAULT_REP_SHARE * dur) repFaults.add(id);
      }
      const completed = reachedFull && heldEnough;
      // FIX-10 / FIX-15: unless an independent observation disagrees with the metric (the movement is then not confirmed:
      // never counted, never "do it again"), or an alternating exercise with side attribution saw no step. Judged at the
      // top of the movement (the frames within PEAK_WINDOW of the peak), where the metric made its claim.
      const atTop = m.corrS.filter((x) => x.p >= m.peakP - PEAK_WINDOW).map((x) => x.c);
      const corrTop = atTop.length ? Math.max(...atTop) : null;
      const corr = r.corroborate
        ? { label: r.corroborate.label, value: corrTop === null ? null : Math.round(corrTop * 1000) / 1000, required: Math.round(r.corroborate.required(m.peakV) * 1000) / 1000, ok: false }
        : undefined;
      if (corr) corr.ok = corr.value !== null && corr.value >= corr.required;
      const noStep = this.attributed && votedSide(m.sideVotes, m.peakP) === null;
      const uncertainReason: string | null = noStep
        ? "no forward step seen (feet together at the bottom)"
        : corr && !corr.ok
          ? corr.value === null
            ? `${corr.label} not measurable`
            : `${corr.label} too small for the measured angle`
          : null;
      const full = completed && uncertainReason === null;
      const secondary: Record<string, number> = {};
      for (const [k, acc] of m.secondary) if (Number.isFinite(acc.value)) secondary[k] = acc.value;
      const side = this.attributed ? votedSide(m.sideVotes, m.peakP) : this.def.laterality === "bilateral" ? null : m.side;
      const unassessed = [...m.checkSeenMs].filter(([, [seen, unseen]]) => unseen > seen).map(([id]) => id);
      const rep: RepRecord = {
        index: this.reps.length + 1,
        side,
        startMs: m.startT,
        endMs: t,
        peak: m.peakV,
        progress: m.peakP,
        full,
        ...(full && m.peakP < this.allTheWayLine(m) ? { shortOfRange: true } : {}),
        ...(this.rangeOn && m.rangeRef !== null && m.rangeRef > this.restOf(m) ? { ofOwnRange: Math.round(((m.peakP - this.restOf(m)) / (m.rangeRef - this.restOf(m))) * 100) / 100 } : {}),
        heldMs: m.heldMs,
        faults: [...repFaults],
        quality: qualityOf(repFaults, this.def.faults, full),
        secondary,
        unassessed,
        ...(corr ? { corroboration: corr } : {}),
        ...(uncertainReason !== null ? { uncertainReason } : {}),
      };
      if (uncertainReason !== null) {
        rep.index = this.uncertain.length + 1;
        this.uncertain.push(rep);
        events.push({ type: "uncertain", rep, reason: uncertainReason });
        // While the first rep is awaited, a movement that could not be confirmed is a small clear movement too, so the
        // person still gets the one response and, after it, the minimum range (never "couldn't be sure" for ever).
        if (learning) this.smallMoves++;
        m.resetRep();
        return;
      }
      if (learning) {
        m.rangeTries++;
        m.rangeBest = Math.max(m.rangeBest, m.peakP);
        const major = [...repFaults].find((id) => this.def.faults.find((x) => x.id === id)?.severity === "major");
        const small = !reachedFull;
        // One response in total per exercise run: none if it was already given (or pain was reported).
        if ((small || major) && m.rangeTries < RANGE_MAX_TRIES && !this.noRangeRetry && !this.rangeAsked) {
          this.rangeAsked = true;
          events.push({ type: "range-retry", side, reason: small ? "small" : "form", ...(major && !small ? { fault: major } : {}) });
          m.resetRep();
          return;
        }
        // Never above the textbook target; never below the safe minimum (a tiny first rep must not become the standard).
        m.rangeRef = Math.min(1, Math.max(small || major ? m.rangeBest : m.peakP, this.restOf(m) + MIN_FIRST_RANGE));
        const belowMinimum = m.rangeBest - this.restOf(m) < MIN_FIRST_RANGE;
        m.rangeSmall = belowMinimum;
        m.rangeProvisional = belowMinimum;
        this.smallMoves = 0;
        this.learnMs = 0;
        this.ranges.push({ side, peak: m.peakV, progress: Math.round(m.rangeBest * 100) / 100, tries: m.rangeTries, ...(belowMinimum ? { belowMinimum, provisional: true } : {}) });
        if (this.isBetter(m.peakV, m.best)) m.best = m.peakV;
        events.push({ type: "range-set", side, peak: m.peakV, progress: m.peakP, remaining: this.machines.filter((x) => x.rangeRef === null).length, ...(belowMinimum ? { small: true } : {}) });
        m.resetRep();
        return;
      }
      rep.analysis = this.analyse(m, rep, { reachedFull, heldEnough, feetTravel });
      this.reps.push(rep);
      if (this.isBetter(m.peakV, m.best)) m.best = m.peakV;
      if (full) events.push({ type: "rep", rep });
      else events.push({ type: "partial", rep, cue: reachedFull ? HOLD_CUE : PARTIAL_CUE });
      // A range that was set at the safe minimum is provisional: a normal-sized rep is counted (the count is kept),
      // becomes the person's range, and takes the "small movement" mark off.
      if (m.rangeProvisional && full && m.peakP - this.restOf(m) >= NORMAL_REP_P) {
        m.rangeRef = Math.min(1, m.peakP);
        m.rangeProvisional = false;
        m.rangeSmall = false;
        this.ranges = this.ranges.filter((x) => !(x.provisional && x.side === side));
        this.ranges.push({ side, peak: m.peakV, progress: Math.round(m.peakP * 100) / 100, tries: m.rangeTries });
        events.push({ type: "range-set", side, peak: m.peakV, progress: m.peakP, remaining: 0, revised: true });
      }
    }
    m.resetRep();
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
    for (const rule of this.def.faults) checks[rule.id] = rep.faults.includes(rule.id) ? "fault" : (rep.unassessed ?? []).includes(rule.id) ? "not-assessed" : "ok";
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

  /** Returns true while the side is in the hold zone. */
  private stepHold(m: SideMachine, t: number, events: TrackerEvent[]): boolean {
    const h = this.holdRule!;
    const v = m.value!;
    // FIX-13: entering needs the threshold; once holding, only passing `release` (hysteresis) leaves the zone.
    const edge = m.holdStart !== null ? (h.release ?? h.threshold) : h.threshold;
    const inZone = h.comparator === "gte" ? v >= edge : v <= edge;
    m.progress = Math.max(0, Math.min(1, m.holdStart === null ? 0 : m.holdAccMs / (h.targetSeconds * 1000)));

    // A long unobserved gap is not credited as held time, but it does not reset the hold either (no resets, ever).
    if (m.holdStart !== null && t - m.lastInZone >= TRACKING_GAP_MS) this.pauseHold(m);

    if (inZone) {
      if (m.holdStart === null) {
        m.holdStart = t;
        m.holdAccMs = 0;
        m.holdBest = v;
        m.holdDoneThisSegment = false;
        m.faultsInRep.clear();
        m.secondary.clear();
      } else {
        // Time unobserved or out of the zone is paused, not credited: only a gap short enough to be delivery jitter counts.
        const gap = t - m.lastInZone;
        if (gap < 1000) m.holdAccMs += Math.min(gap, 200);
      }
      m.lastInZone = t;
      if (h.comparator === "gte" ? v > m.holdBest : v < m.holdBest) m.holdBest = v;
      if (!m.holdDoneThisSegment && m.holdAccMs >= h.targetSeconds * 1000) {
        m.holdDoneThisSegment = true;
        events.push({ type: "hold-complete", hold: this.closeHold(m, true) });
      }
      return true;
    }

    const dropoutMs = h.releaseMs ?? HOLD_DROPOUT_MS;
    if (m.holdStart !== null && t - m.lastInZone > dropoutMs) this.pauseHold(m);
    return m.holdStart !== null && t - m.lastInZone <= dropoutMs;
  }

  /**
   * No resets, ever (the project head, 17 Dec 2026: "We will not reset the timer every time. No matter what happens, we
   * will continue."). Leaving the zone, or the person leaving the picture or the box, only PAUSES a hold that is not yet
   * complete: the time already held stays, and the timer carries on when the person is back. A hold that was already
   * completed ends its segment, so the next lift starts the next hold.
   */
  private pauseHold(m: SideMachine): void {
    if (m.holdStart !== null && m.holdDoneThisSegment) {
      m.holdStart = null;
      m.holdAccMs = 0;
    }
  }

  private closeHold(m: SideMachine, completed: boolean): HoldRecord {
    const secondary: Record<string, number> = {};
    for (const [k, acc] of m.secondary) if (Number.isFinite(acc.value)) secondary[k] = acc.value;
    const rec: HoldRecord = {
      side: this.def.laterality === "bilateral" ? null : m.side,
      startMs: m.holdStart ?? this.lastT,
      endMs: this.lastT,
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
    let shownP = -Infinity;
    let shownValue: number | null = null;
    const active = new Map<string, FaultRule>();
    for (const m of this.machines) {
      values[m.side] = m.value;
      if (Number.isFinite(m.best)) best[m.side] = m.best;
      if (m.value !== null && m.progress >= shownP) {
        shownP = m.progress;
        shownValue = m.value;
      }
      progress = Math.max(progress, m.progress);
      if (m.phase === "active" && m.progress > phaseP) {
        phaseP = m.progress;
        phase = m.livePhase;
      }
      holdSeconds = Math.max(holdSeconds, m.holdAccMs / 1000);
      for (const [id, st] of m.faults) {
        if (st.active) {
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
      framing: this.placed ? null : this.framingNow,
      place: { ok: this.placed, reason: this.placed ? null : this.placeWhy, parts: this.placed || !this.framingNow ? [] : this.framingNow.missing },
      formUnseen: this.formUnseen,
      holdSeconds,
      holdTarget: this.holdRule?.targetSeconds ?? 0,
      holdsCompleted: this.holds.filter((h) => h.completed).length,
      activeFaults: [...active.values()],
      visibility: this.lastVisibility,
      missing: this.missing,
      turn: this.turn,
      best,
      calibrationProgress,
      phase,
      rangeLearning: this.rangeOn && (this.machines.length === 0 || this.machines.some((m) => m.rangeRef === null)),
      rangeSmall: this.machines.some((m) => m.rangeSmall),
      shownValue,
    };
  }

  /** Reps and holds recorded so far (read-only, does not close open holds). */
  history(): { reps: readonly RepRecord[]; holds: readonly HoldRecord[] } {
    return { reps: this.reps.slice(), holds: this.holds.slice() };
  }

  /** Close any open hold and return the session result. */
  finish(): SessionResult {
    for (const m of this.machines) {
      if (this.holdRule && m.holdStart !== null && !m.holdDoneThisSegment && m.holdAccMs >= 1000) {
        this.closeHold(m, false);
        m.holdStart = null;
      }
    }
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
      startedAt: this.firstT ?? 0,
      endedAt: this.lastT,
      sides: this.machines.map((m) => m.side),
      reps: this.reps,
      uncertain: this.uncertain,
      holds: this.holds,
      best,
      mean,
      quality,
      faultCounts: { ...this.faultCounts },
      visibleRatio: this.frames ? this.visibleFrames / this.frames : 0,
      activeSeconds: Math.round(this.activeMs / 100) / 10,
      secondaryBest,
      thresholds: { reps: this.repRule ?? undefined, hold: this.holdRule ?? undefined },
      ...(this.rangeOn ? { range: this.ranges.slice() } : {}),
    };
  }
}
