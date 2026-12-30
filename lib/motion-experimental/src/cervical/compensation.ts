/** What else moved while the neck moved. Independent of ROM and of the target. Not measurable = null, never 0. */
import type { Angles } from "./orientation.ts";

export interface CompensationReading {
  /** Change since neutral, degrees. */
  torsoRoll: number | null;
  torsoPitch: number | null;
  torsoYaw: number | null;
  /** Rise of the higher shoulder above the hips since neutral, in shoulder widths. */
  shrug: number | null;
  /** Ear ahead of the shoulder since neutral, in trunk lengths (side view). */
  headForward: number | null;
  /** Neck angles outside the exercise's own plane. */
  offAxis: Partial<Angles>;
}
export type CompensationKind = "torso-side-bend" | "torso-forward" | "torso-backward" | "torso-turn" | "shoulder-shrug" | "head-forward" | "neck-rotation" | "neck-flexion-extension" | "neck-side-bend";
export interface CompensationLimits { torsoRoll: number; torsoPitch: number; torsoYaw: number; shrug: number; headForward: number; offAxis: number | null }
/** Starting values for engineering tests, not clinical limits; a physio's settings take their place. */
export const DEFAULT_LIMITS: Readonly<CompensationLimits> = Object.freeze({ torsoRoll: 8, torsoPitch: 10, torsoYaw: 15, shrug: 0.1, headForward: 0.12, offAxis: 15 });

/** `offAxis: null` = the exercise combines movements on purpose, so they are recorded but never called compensation. */
export function compensationsOf(c: CompensationReading, l: CompensationLimits): CompensationKind[] {
  const out: CompensationKind[] = [];
  const over = (v: number | null | undefined, limit: number) => v !== null && v !== undefined && Math.abs(v) > limit;
  if (over(c.torsoRoll, l.torsoRoll)) out.push("torso-side-bend");
  if (over(c.torsoPitch, l.torsoPitch)) out.push(c.torsoPitch! > 0 ? "torso-forward" : "torso-backward");
  if (over(c.torsoYaw, l.torsoYaw)) out.push("torso-turn");
  if (c.shrug !== null && c.shrug > l.shrug) out.push("shoulder-shrug");
  if (c.headForward !== null && c.headForward > l.headForward) out.push("head-forward");
  if (l.offAxis !== null) {
    if (over(c.offAxis.yaw, l.offAxis)) out.push("neck-rotation");
    if (over(c.offAxis.pitch, l.offAxis)) out.push("neck-flexion-extension");
    if (over(c.offAxis.roll, l.offAxis)) out.push("neck-side-bend");
  }
  return out;
}
