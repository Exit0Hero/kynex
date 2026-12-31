import { boolean, index, integer, jsonb, pgTable, real, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { exercises } from "./exercises.ts";
import { prescriptionItems } from "./care.ts";
import { users } from "./users.ts";

export const SESSION_STATUSES = ["in-progress", "completed", "stopped", "red-flag"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export interface CheckIn {
  pain: number;
  /** Ids of red-flag questions answered yes (see the API's check-in questions). */
  redFlags: string[];
}

/** One exercise session done by a patient from their plan. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The clinic day it counts for (India time), "YYYY-MM-DD". */
    day: text("day").notNull(),
    status: text("status").$type<SessionStatus>().notNull().default("in-progress"),
    checkIn: jsonb("check_in").$type<CheckIn>(),
    painAfter: integer("pain_after"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    /** The patient's overall comment on the session and the app (M5c). */
    comment: text("comment"),
  },
  (t) => [index("sessions_patient_day_idx").on(t.patientId, t.day), index("sessions_clinic_idx").on(t.clinicId, t.startedAt)],
);

export const FEELINGS = ["easy", "ok", "hard", "painful"] as const;
/** Quick feedback reasons a patient can tap after an exercise. */
export const FEEDBACK_TAGS = ["unclear", "not-counted", "not-seen", "hurt", "too-easy", "too-hard", "held-support"] as const;
export type FeedbackTag = (typeof FEEDBACK_TAGS)[number];

export type Feeling = (typeof FEELINGS)[number];

/** A confirmed form fault: times are ms from the track start (like reps); joints are the landmarks the rule uses. */
export interface FormEvent {
  fault: string;
  side: "left" | "right" | null;
  startMs: number;
  endMs: number;
  joints: number[];
}

/** Sprint 3 Day 4 (31 Dec 2026): measured movement episodes with orientation, visibility, confidence and reliability. Test switch only; SIMULATED. */
export interface MeasurementBlock {
  tier: "SIMULATED";
  clinicallyValidated: false;
  frames: number;
  measuredFrames: number;
  episodes: {
    set: number; side: "left" | "right"; status: "measured" | "not-measurable"; reason: string | null;
    startMs: number; peakMs: number; endMs: number; startValue: number | null; peakValue: number | null; activeRange: number | null;
    reachedCountingTarget: boolean | null; links: ("counted" | "partial" | "unconfirmed" | "small")[];
    visibility: "fully-seen" | "partly-seen" | "hidden"; turnAtPeak: number | null; confidence: number | null; reliable: boolean; exclusions: string[];
  }[];
}

/** A rep as saved: the camera engine's record, plus which set it belongs to. Times are ms from the track start. */
export interface SavedRep {
  set: number;
  side: "left" | "right" | null;
  startMs: number;
  endMs: number;
  peak: number;
  progress: number;
  full: boolean;
  /** R3 clarified: reached the engine's tolerance x target (engine comparison, unrounded). Absent before 12 Dec 2026. */
  reached?: boolean;
  heldMs: number;
  faults: string[];
  quality: number;
  /**
   * Phase 3 (optional; experimental engine only; absent in older sessions): engineering measurements of the movement
   * (openapi.yaml RepAnalysis). Not clinically validated.
   */
  analysis?: SavedRepAnalysis;
  /** Camera remediation FIX-09 (optional, experimental engine): counting is separate from form. */
  classification?: "completed" | "completed-deviation" | "partial" | "uncertain";
  /** Camera remediation FIX-11 / FIX-12 (optional): observations, not measurements. */
  observations?: { support?: "not-seen" | "possible" | "unknown"; source?: "direct" | "proxy" };
}

export interface SavedRepAnalysis {
  v: 1;
  movementDepth: "full" | "partial";
  depth: number;
  counted: boolean;
  formUnassessed: string[];
  /** Null when timing was not assessed (Phase 4). */
  phases: { outMs: number; peakMs: number; returnMs: number } | null;
  trajectory: number[];
  rom: { rest: number | null; excursion: number | null; ofSessionBest: number | null };
  confidence: { seen: number; fps: number; maxGapMs: number; level: "ok" | "low" };
  sides?: { left: number | null; right: number | null };
  sideCheck?: { moved: "left" | "right" | null; mismatch: boolean; ambiguous?: boolean; sameAsPrevious?: boolean };
  /** Phase 4 (optional; absent in sessions saved before 7 Dec 2026). Engineering values, not clinical findings. */
  durationMs?: number | null;
  speed?: { out: number | null; return: number | null };
  muscle?: { concentricMs: number; eccentricMs: number } | null;
  hold?: { peakMs: number | null; heldMs: number };
  assessed?: { range: AssessedState; speed: AssessedState; timing: AssessedState; symmetry?: AssessedState };
  turnDeg?: number | null;
  /** Final camera sprint (optional): what the measurements are and how far the view supports them (never clinically validated). */
  reliability?: {
    quantity: "relative-range";
    angleSource: "estimated-3d" | "image-2d" | "other";
    plane: "sagittal" | "frontal" | "transverse" | "unknown";
    view: "front" | "diagonal" | "side" | null;
    observability: "image-plane" | "partly-depth" | "depth" | "unknown";
    supported: boolean;
    reason?: string;
    evidence: "measured-view-bias" | "geometric-rule-only";
    clinicallyValidated: false;
  };
  /** Phase 4 step 2 (optional): within-cycle excursion and range from the session reference posture. */
  cycle?: { start: number | null; excursion: number | null; assessed: AssessedState };
  session?: { reference: number | null; excursion: number | null; assessed: AssessedState };
  symmetry?: { left: number; right: number; diff: number; rel: number; within: boolean } | null;
  formChecks?: Record<string, "fault" | "ok" | "not-assessed">;
}

export type AssessedState = "ok" | "low-confidence" | "no-rest" | "side-view" | "side-not-seen" | "no-cycle-start" | "gap" | "no-reference" | "no-stationary";

export interface SavedHold {
  set: number;
  side: "left" | "right" | null;
  startMs: number;
  endMs: number;
  seconds: number;
  completed: boolean;
  best: number;
  faults: string[];
  quality: number;
}

/** What was asked for this exercise in this session (copied from the plan so later plan changes don't rewrite history). */
export interface ExerciseTarget {
  sets: number;
  reps: number | null;
  holdSeconds: number | null;
  side: "both" | "left" | "right";
  /** Camera thresholds used, for charts: metric value at rest, at target, and for a full rep. */
  rest: number | null;
  goal: number | null;
  unit: string;
  /** Prescription integrity R2/R5/R6 (12 Dec 2026). Absent on results saved before: target source unknown (R8). */
  engine?: "original" | "experimental" | null;
  engineVersion?: string | null;
  rangeLevel?: "reduced" | "standard" | "advanced" | null;
  /** Whether the counting engine applied the range level to goal (only the experimental engine does). */
  rangeApplied?: boolean | null;
  /** A rep is target reached at tolerance x the movement from rest to goal. */
  tolerance?: number | null;
  source?: "engine-built-in" | null;
  goalReason?: string | null;
  /** R3 clarified: hold needed at the target (ms) and whether form faults stop a rep counting in that engine. */
  holdMs?: number | null;
  formBlocksCount?: boolean | null;
}

/**
 * How a camera or manual result was captured (Phase 1.8, 6 Dec 2026). Null for results saved before this existed:
 * their engine and build are unknown and are never filled in afterwards.
 */
export interface CaptureInfo {
  /** Motion engine that counted the reps; null in manual mode. */
  engine: "original" | "experimental" | null;
  /** Engine package version plus the commit that last changed it, e.g. "@kynex/motion@0.1.0+3512231". */
  engineVersion: string | null;
  /** Web app build: commit, branch and build time. */
  appBuild: string;
  /** Times the person was out of view for more than 1.5 s ("I can't see you"); camera mode only. */
  trackingLosses: number | null;
  /** Total seconds out of view in those episodes; camera mode only. */
  lostSeconds: number | null;
  /** The camera error that made the patient switch to counting by tapping, if that happened. */
  cameraFallback: string | null;
  /** Camera remediation (optional): movements the engine could not confirm (not counted, not partial). */
  uncertainAttempts?: number;
  /** 26 Dec 2026 (optional): each of those movements, with when, how far it went and why it was not confirmed. */
  unconfirmed?: { startMs: number; endMs: number; side: "left" | "right" | null; peak: number; progress: number; reason: string }[];
  /** 27 Dec 2026: movements that started but never became an attempt (same fields). */
  small?: { startMs: number; endMs: number; side: "left" | "right" | null; peak: number; progress: number; reason: string }[];
  /** Reps counted by tapping after the camera failed mid-exercise (included in repsFull; never in the measured reps). */
  manualReps?: number;
  /** Holds timed by tapping after the camera failed mid-exercise (included in holdsDone; never in the measured holds). */
  manualHolds?: number;
}

/** The result of one exercise within a session. */
export const sessionExercises = pgTable(
  "session_exercises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    prescriptionItemId: uuid("prescription_item_id").references(() => prescriptionItems.id, { onDelete: "set null" }),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id),
    sort: integer("sort").notNull(),
    /** camera = counted by the camera; manual = tapped or timed by the patient. */
    mode: text("mode").$type<"camera" | "manual">().notNull(),
    /** done, or skipped / stopped part-way. */
    status: text("status").$type<"done" | "skipped" | "stopped">().notNull(),
    target: jsonb("target").$type<ExerciseTarget>().notNull(),
    setsDone: integer("sets_done").notNull(),
    repsFull: integer("reps_full").notNull().default(0),
    repsPartial: integer("reps_partial").notNull().default(0),
    holdsDone: integer("holds_done").notNull().default(0),
    /** Best range reached (metric units), camera mode only. */
    best: real("best"),
    /** Average form score 0-100, camera mode only. */
    quality: integer("quality"),
    feeling: text("feeling").$type<Feeling>(),
    /** Patient feedback on this exercise (M5c): quick reasons plus an optional note. */
    feedbackTags: text("feedback_tags").array().$type<FeedbackTag[]>().notNull().default([]),
    feedbackNote: text("feedback_note"),
    reps: jsonb("reps").$type<SavedRep[]>().notNull().default([]),
    holds: jsonb("holds").$type<SavedHold[]>().notNull().default([]),
    faultCounts: jsonb("fault_counts").$type<Record<string, number>>().notNull().default({}),
    visibleRatio: real("visible_ratio"),
    /** The patient's phone kept a video of this exercise (the video itself never leaves the phone). */
    videoOnPhone: boolean("video_on_phone").notNull().default(false),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    capture: jsonb("capture").$type<CaptureInfo>(),
    /** Confirmed form faults for the video recap (24 Dec 2026); null for older results and manual mode. */
    formEvents: jsonb("form_events").$type<FormEvent[]>(),
    measurement: jsonb("measurement").$type<MeasurementBlock>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("session_exercises_session_idx").on(t.sessionId)],
);

/**
 * The body movement of one exercise, as joint positions only (no picture): enough to replay it
 * as an animated figure. `data` is base64 of little-endian int16 millimetres, frame after frame,
 * x, y, z for each joint in `joints`, at `fps` frames a second.
 */
export const motionTracks = pgTable("motion_tracks", {
  sessionExerciseId: uuid("session_exercise_id")
    .primaryKey()
    .references(() => sessionExercises.id, { onDelete: "cascade" }),
  fps: integer("fps").notNull(),
  joints: integer("joints").array().notNull(),
  frames: integer("frames").notNull(),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A symptom the patient reported: at the check-in, during a session, or from the home page. */
export const symptomReports = pgTable(
  "symptom_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    source: text("source").$type<"check-in" | "session" | "home">().notNull(),
    pain: integer("pain"),
    redFlags: text("red_flags").array().notNull().default([]),
    text: text("text").notNull().default(""),
    acknowledgedBy: uuid("acknowledged_by").references(() => users.id, { onDelete: "set null" }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("symptom_reports_patient_idx").on(t.patientId)],
);
