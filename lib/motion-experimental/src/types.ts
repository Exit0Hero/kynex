import type { Side } from "./landmarks.ts";

/** A single landmark. Image coords are normalised 0..1 (y down); world coords are metres, hip-centred (y down). */
export interface Point3 {
  x: number;
  y: number;
  z: number;
  visibility?: number;
  /** MediaPipe: likelihood the point is inside the picture at all (fix 2.2 uses it to spot cropped limbs). */
  presence?: number;
}

/** One analysed camera frame. Produced by any pose backend (MediaPipe web, MediaPipe native, ...). */
export interface PoseFrame {
  /** Timestamp in milliseconds (monotonic). */
  t: number;
  /** 33 normalised image landmarks. */
  image: Point3[];
  /** 33 world landmarks in metres. */
  world: Point3[];
  /** Frame width / height, used to make image-space angles isotropic. */
  aspect: number;
  /**
   * The landmarks this frame was smoothed from, after the same hidden-joint gate (hidden joints visibility 0).
   * Set only by PoseSmoother({ keepUnsmoothed: true }), for rep peak refinement (TrackerOptions.peakRefinement).
   * Never drawn and never used for live decisions.
   */
  unsmoothed?: { image: Point3[]; world: Point3[] };
  /**
   * Landmarks a guard hid because they are SUSPECT (implausible jump), as opposed to hidden by the model. Set only by
   * JointJumpGuard({ adaptive: true }). The tracker may bridge these briefly (TrackerOptions.suspectGraceMs): frames
   * are skipped without measuring anything; no position is ever invented.
   */
  suspect?: number[];
  /**
   * 13 Dec (person re-acquisition): set by the web person-tracking layer on the first frame delivered after the person
   * was RE-ACQUIRED by body-size continuity rather than followed continuously. Identity is not established, so the
   * tracker pauses and needs a fresh placement (start position) and rest before counting again. Never set otherwise.
   */
  reacquired?: boolean;
  /**
   * 24 Dec 2026 (docs/camera-evidence/2026-12-24_brief-loss-criteria.md): set by the web person-tracking layer on the
   * first frame after the SAME lock was recovered (continuity gate, plausible size, no other person involved) following a
   * loss of at least 1 s and under BRIEF_GAP_MAX_MS. Never set together with `reacquired`.
   */
  briefGap?: boolean;
  /**
   * 29 Dec 2026 (bench/results/2026-12-29-whole-rep/): set by the web person-tracking layer on a delivered frame while
   * the person guard is still verifying the patient or awaiting readiness. Used only by
   * TrackerOptions.wholeRepIdentity; never set otherwise.
   */
  identityDoubt?: boolean;
}

export type Region =
  | "neck"
  | "shoulder"
  | "elbow"
  | "spine"
  | "hip"
  | "knee"
  | "ankle"
  | "balance"
  | "core";

export type CameraView = "front" | "side";
export type Position = "standing" | "seated" | "supine" | "prone" | "quadruped";
export type ExerciseKind = "reps" | "hold" | "timed-balance";
/**
 * bilateral   - one movement, both sides together (squat). Counted once.
 * unilateral  - one side per set; the side is chosen by the plan or auto-detected (closest to camera).
 * alternating - both sides tracked at once; reps counted per side (marching, neck rotation).
 */
export type Laterality = "bilateral" | "unilateral" | "alternating";
export type MetricUnit = "deg" | "cm" | "s";

export interface LocalisedText {
  en: string;
  hi: string;
}

export interface MetricContext {
  /** Neutral-pose baseline for this metric (only set when the exercise uses one). */
  baseline: number | null;
}

export interface MetricDefinition {
  label: string;
  unit: MetricUnit;
  /**
   * Compute the metric for one side. Return null when it cannot be measured
   * (landmarks hidden, user not in position).
   */
  compute: (f: PoseFrame, side: Side, ctx: MetricContext) => number | null;
  /**
   * Phase 3 (LR3): for bilateral exercises whose metric combines both sides, the same measure for one side only (reported
   * per rep, not used for counting).
   */
  perSide?: (f: PoseFrame, side: Side, ctx: MetricContext) => number | null;
  /**
   * If present, the tracker first captures a neutral-pose baseline with this function
   * (median over ~1.5 s while the person stands still) and passes it to compute() as ctx.baseline.
   */
  baselineOf?: (f: PoseFrame, side: Side) => number | null;
  /**
   * When baselineOf() is not in the metric's unit (e.g. an image coordinate for a "cm" metric): converts a difference of
   * two baselineOf() readings into the metric's unit, so the stillness check uses the unit's tolerance.
   */
  baselineDelta?: (f: PoseFrame, delta: number) => number;
  /**
   * The start reading must be within this distance of zero (e.g. the head really is facing
   * the phone). A reading further out is thrown away and taken again.
   */
  baselineLimit?: number;
  /**
   * The rest position cannot be lower than the real one (heels cannot go below the floor). While no rep is under way, a
   * reading steadily more than `below` under the reference for `holdMs` (range within `steady`) moves the reference
   * down to that level: the reference was taken mid-movement (owner's calf raises, 23 Dec 2026).
   */
  restFloor?: { below: number; holdMs: number; steady: number };
  /**
   * FIX-11 / FIX-12 (camera remediation): per-frame observations, aggregated per rep into RepRecord.observations.
   * `support`: true = hand / arm position consistent with holding something, false = hands seen and free,
   * null = hands not seen. `source`: whether this frame's value came from the direct landmarks or a movement proxy.
   */
  observe?: (f: PoseFrame, side: Side, ctx: { baseline: number | null }) => FrameObservation;
}

export interface FrameObservation {
  support?: boolean | null;
  source?: "direct" | "proxy";
}

export interface SecondaryMetric {
  id: string;
  label: string;
  unit: MetricUnit;
  /** "min"/"max" keep the extreme value during a rep or hold; "std" keeps the standard deviation (e.g. sway). */
  keep: "min" | "max" | "std";
  compute: (f: PoseFrame, side: Side) => number | null;
}

export interface RepRule {
  /** Metric value at rest. */
  rest: number;
  /** Metric value at full target range. May be lower than rest (e.g. knee angle in a squat). */
  target: number;
  /** Progress (0..1) at which the movement counts as started. Default 0.35. */
  enter?: number;
  /** Progress at which the movement counts as returned. Default 0.15. */
  exit?: number;
  /** Progress needed for a full rep. Default 0.85. */
  full?: number;
  /** Progress needed to count a partial rep. Default 0.5. */
  partial?: number;
  /** Minimum duration of a rep in ms (noise guard). Default 500. */
  minRepMs?: number;
  /**
   * Fast reps attempt 3: a movement shorter than `minRepMs` (measured over the whole movement, from the last rest-zone
   * frame) but at least `minMs` still counts when both sides moved together: the smaller of the two per-side changes
   * during the rep is at least `ratio` of the larger, and the feet travel at most `maxTravel` body heights. A brisk squat
   * bends both knees in place; walking bends one knee at a time and moves.
   * Default off.
   */
  fastBilateral?: { minMs: number; ratio: number; maxTravel: number; perSide: (f: PoseFrame) => [number | null, number | null] };
  /** Time the end position must be held for the rep to be "full". Default 0. */
  holdMs?: number;
  /**
   * Personal resting value, metric units (default 0 = off). When the metric rests steadily (1 s
   * within 8 units) short of `rest`, the start/return thresholds follow that resting value, by
   * at most this much. `target`, `full` and `partial` stay absolute. For metrics whose standing
   * value depends on the pose model's depth estimate (front-view squat knee in 3D).
   */
  restAdapt?: number;
  /**
   * P3-1 / D-MR-1: the feet stay planted during a rep (squat). If the ankles move more than this many body heights
   * (shoulders to ankles in the picture, measured when the rep starts) before the rep ends, the movement was a step,
   * not a rep: it is dropped (no rep, no partial). Default off. Engineering limit from the 7 Dec 2026 phone sets (reps
   * moved the feet <= 0.06, steps 0.37-0.67), not a clinical threshold.
   */
  plantedFeet?: number;
  /**
   * Defect E attempt 4 (owner's revised requirement, 8 Dec 2026): a rep must be tracked through its phases. When set, a
   * rep under way is abandoned (no rep, no partial; rest zone needed before the next) once its side has gone
   * TRACKING_GAP_MS without a tracked frame (required landmarks failed the tracking gate, no pose, wrong view, or no
   * value). Frames below the reliability level but above the tracking gate still count as evidence (flagged, CF1).
   * Only for exercises whose required landmarks stay in view through a correct rep (squat); arm raises legitimately
   * leave the picture at the top. Default false.
   */
  trackedCycle?: boolean;
  /**
   * FIX-10 (camera remediation): an independent observation that must agree with the metric before a rep counts. The
   * metric alone (e.g. the pose model's 3D knee angle in a front view) can swing by tens of degrees without the body
   * moving; the corroboration is measured in the picture. `reference` is read on resting frames (median), `measure`
   * on every frame of the rep (its maximum is used), and the rep counts only if that maximum reaches
   * `required(peak)`, where `peak` is the metric's extreme value in the rep. Engineering rule, not a clinical threshold.
   */
  corroborate?: RepCorroboration;
  /**
   * A quantity that must stay nearly constant through the whole rep (start to end), else the rep is not confirmed
   * (recorded as uncertain, like a failed corroboration). Neck rotation (23 Dec 2026): the head's height above the
   * shoulders, which swings in a head circle but not in a turn. Engineering rule, not a clinical threshold.
   */
  steady?: { label: string; value: (f: PoseFrame) => number | null; maxRange: number };
  /**
   * FIX-15 (camera remediation): for an alternating exercise whose cycle can be measured without knowing which leg leads
   * (forward lunge: both knees bend), one cycle detector runs and each rep's side is attributed by this function, voted
   * over the frames at the top of the rep. Pose-model left/right label swaps then cost at most the side label of a rep,
   * never the rep itself. Return null when the side cannot be told on a frame.
   */
  attributeSide?: (f: PoseFrame) => Side | null;
  /** Checks that refuse another movement (TrackerOptions.rightMovement, lungeAnyView, marchOneLeg). */
  proofs?: readonly RepProof[];
}

/** Is this the right movement? Asked on every picture of the deep part; most must not say no (exercises/right-movement.ts). */
export interface RepProof {
  /** The reason given when the answer is no. */
  label: string;
  /** true = right, false = another movement, null = cannot tell on this picture. */
  test: (f: PoseFrame, side: Side) => boolean | null;
}

export interface RepCorroboration {
  /** Short name for reports and diagnostics (e.g. "hip-to-ankle shortening"). */
  label: string;
  /** Value on a resting frame (null = not measurable on this frame). */
  reference: (f: PoseFrame) => number | null;
  /** Value on a frame of the rep, given the resting reference (null = not measurable). */
  measure: (f: PoseFrame, reference: number, side?: Side) => number | null;
  /** Minimum of the rep's largest measure for the given metric peak. */
  required: (peak: number) => number;
}

/**
 * FIX-10: clinician-set movement range for an exercise (PlanItem.rangeLevel). Scales the distance between `rest` and
 * `target`; never chosen from age. "standard" = the definition as written.
 */
export type RangeLevel = "reduced" | "standard" | "advanced";
export const RANGE_FACTOR: Record<RangeLevel, number> = { reduced: 0.6, standard: 1, advanced: 1.2 };

export interface HoldRule {
  /** Metric threshold that defines the "in position" zone. */
  threshold: number;
  comparator: "gte" | "lte";
  /** Seconds to accumulate for one completed hold. */
  targetSeconds: number;
  /**
   * FIX-13 (camera remediation): contact-state hysteresis. Once in position, the hold continues until the metric passes
   * `release` (default: `threshold`) and stays past it for `releaseMs` (default 400 ms). Near-floor landmark jitter of a
   * raised foot crosses a single threshold many times a second; it no longer resets a valid hold.
   */
  release?: number;
  releaseMs?: number;
}

export interface FaultRule {
  id: string;
  /** Text shown on screen and in reports. */
  message: LocalisedText;
  /** Short spoken cue. */
  cue: LocalisedText;
  severity: "minor" | "major";
  /** When the rule is evaluated. "active" = during the movement, "any" = always. */
  phase: "active" | "any";
  test: (f: PoseFrame, side: Side) => boolean;
  /**
   * Landmarks the test relies on. If any is off-screen or barely detected the rule is
   * skipped, so a guessed (hidden) joint never triggers a false cue.
   */
  uses?: (side: Side) => number[];
  /**
   * Coaching (24 Dec 2026): the joints to colour red when this fault is confirmed, where they are fewer than `uses`
   * (the head and trunk are often only a reference for the test). Default: `uses`, else the exercise's required joints.
   */
  highlight?: (side: Side) => number[];
  /**
   * D-FORM-1: whether this frame's camera view allows the check at all (e.g. a picture-plane measure seen from an angle).
   * A frame where it does not is treated like one where the landmarks are hidden: not judged, and counted toward
   * "unassessed" (FA1). Absent = always assessable.
   */
  assessable?: (f: PoseFrame, side: Side) => boolean;
  /**
   * Optional: judge the fault as a CHANGE from the person's own resting value instead of a
   * fixed limit, so the camera angle and body shape don't matter (e.g. heel height). The
   * fault is hit when `measure` rises more than `rise` above its median over the last
   * second at rest. `test` is ignored when this is set.
   */
  measure?: (f: PoseFrame, side: Side) => number | null;
  rise?: number;
}

export interface Dose {
  sets: number;
  reps?: number;
  holdSeconds?: number;
  restSeconds: number;
}

export interface ExerciseDefinition {
  id: string;
  name: LocalisedText;
  region: Region;
  /** Secondary tags so plans can filter (e.g. "sciatica", "posture"). */
  tags: string[];
  view: CameraView;
  /**
   * Which body turn the orientation gate reads. Default "hips" (shoulders when the hips are not visible). "trunk" takes
   * the larger of the hip and shoulder turns: for split-stance exercises whose pelvis genuinely rotates with the stance
   * while the trunk stays square to the direction of travel (forward lunge), so the gate follows the camera, not the stance.
   */
  viewTurn?: "hips" | "trunk";
  position: Position;
  kind: ExerciseKind;
  laterality: Laterality;
  summary: LocalisedText;
  setup: LocalisedText;
  steps: LocalisedText[];
  precautions: LocalisedText[];
  /** Landmarks that must be visible to track this exercise. */
  required: (side: Side) => number[];
  metric: MetricDefinition;
  /**
   * Side-view variant of a front-view exercise (Phase 3, 21 Dec 2026). When the person is seen side-on (body turn above
   * the front limit, debounced as the orientation gate), the exercise is counted with this measurement on the leg or arm
   * nearer the camera instead of pausing for the wrong view. Only `faults` listed here are judged in that view. Absent =
   * the exercise pauses when seen side-on, as before.
   */
  sideView?: {
    /** Joints on the near side that must be visible. */
    joints: import("./landmarks.ts").SidedJoint[];
    /** The same quantity as `metric`, measured on one side in a way valid side-on (typically in the image plane). */
    measure: (f: PoseFrame, side: Side) => number | null;
    faults: string[];
  };
  secondary?: SecondaryMetric[];
  reps?: RepRule;
  hold?: HoldRule;
  faults: FaultRule[];
  dose: Dose;
  /** Typical healthy adult range for context only (not a diagnostic threshold). */
  reference?: { value: number; note: string };
  /** Calibration status of the definition's thresholds. */
  calibration: "draft" | "lab-tested" | "clinician-reviewed";
}

/** Threshold overrides produced by the calibration lab or a clinician. */
export interface ExerciseOverrides {
  reps?: Partial<RepRule>;
  hold?: Partial<HoldRule>;
}
