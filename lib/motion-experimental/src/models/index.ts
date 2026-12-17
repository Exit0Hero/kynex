/**
 * Camera intelligence summaries, taken (function only) from the external developer's "unified camera" work, 17 Dec 2026.
 * Pure calculations on a short window of pose frames: which way the person faces, how steady and visible each limb is,
 * hidden joints, confidence per body part. They never count reps, never give corrections and never touch the tracker:
 * counting and feedback stay as they are. No network, no storage, no extra models.
 * Not taken: his multi-model orchestrator and the hand/face specialist models (secondary/ and extended/ folders).
 */
export { summariseBiomechanics } from "./biomechanics.ts";
export { summariseTemporalMovement } from "./temporal-movement.ts";
export { summariseCompensation } from "./compensation.ts";
export { summariseLimbReliability } from "./limb-reliability.ts";
export { summariseAnatomicalContinuity } from "./anatomical-continuity.ts";
export { exerciseMeasurementProfile, summariseExerciseIntelligence } from "./exercise-profiles.ts";
export { summariseViewpointEvidence, estimateViewpoint } from "./viewpoint-evidence.ts";
export { summariseAdaptiveAnatomy } from "./adaptive-anatomy.ts";
export { summariseMeasurementConfidence } from "./measurement-confidence.ts";
export { summariseRegionalEvidence } from "./regional-evidence.ts";
export { summarisePrimaryRegional } from "./primary-regional.ts";
