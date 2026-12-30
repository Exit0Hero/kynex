/**
 * Weekly assessment engine: a versioned, repeatable assessment protocol per exercise. Records made under protocols with
 * different hashes are never compared. Engineering definitions only: trial numbers and capture rules are not clinical
 * doses and are not set by this module for patients.
 */
import { canonical, sha256 } from "./hash.ts";

export interface AssessmentProtocol {
  id: string;
  version: number;
  exerciseId: string;
  /** The camera view the measurement is defined in. */
  view: "front" | "side";
  /** Sides assessed: null for a both-sided (bilateral) measure. */
  sides: readonly ("left" | "right" | null)[];
  trialsPerSide: number;
  /** Still capture before the trials (calibration window), ms. */
  stillCaptureMs: number;
  /** Plain description of the start position and setup, shown to whoever runs the assessment. */
  setup: string;
}

export const ASSESSMENT_PROTOCOL_VERSION = 1;

export function protocolFor(exerciseId: string, o: { view: "front" | "side"; laterality: "bilateral" | "unilateral" | "alternating"; trialsPerSide?: number; setup?: string }): AssessmentProtocol {
  return {
    id: `assessment:${exerciseId}:v${ASSESSMENT_PROTOCOL_VERSION}`,
    version: ASSESSMENT_PROTOCOL_VERSION,
    exerciseId,
    view: o.view,
    sides: o.laterality === "bilateral" ? [null] : ["left", "right"],
    trialsPerSide: o.trialsPerSide ?? 3,
    stillCaptureMs: 1500,
    setup: o.setup ?? "Same camera position, distance and view as the baseline; stand still in the start position before the trials.",
  };
}

export function protocolHash(p: AssessmentProtocol): Promise<string> {
  return sha256(canonical(p));
}
