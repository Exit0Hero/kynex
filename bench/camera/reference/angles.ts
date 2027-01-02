// The angles compared, each computed by one formula from a body-point frame, and the laboratory angle it should equal (null = the laboratory has no single matching angle).
import { bodyAxes, hipSide, limb } from "../../../lib/motion-experimental/src/exercises/anatomy.ts"; import { armElevation, joint } from "../../../lib/motion-experimental/src/exercises/helpers.ts"; import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts"; type S = "left" | "right";
const fl = (f: PoseFrame, s: S, a: any, b: any, c: any) => { const v = joint(f, s, a, b, c); return v === null ? NaN : 180 - v; }, C = (s: S) => (s === "left" ? "Left" : "Right"), met = (id: string) => (f: PoseFrame, s: S) => getExercise(id)!.metric.compute(f, s, { baseline: null }) ?? NaN;
export const ANGLES: Record<string, { ours: (f: PoseFrame, s: S) => number; lab: ((s: S) => string) | null; tasks: string[] }> = {
  "elbow bend": { ours: (f, s) => fl(f, s, "Shoulder", "Elbow", "Wrist"), lab: (s) => `${C(s)}_Elbow_Flexion_Extension`, tasks: ["Upper"] },
  "arm raise": { ours: (f, s) => armElevation(f, s) ?? NaN, lab: null, tasks: ["Upper"] },
  "knee bend": { ours: (f, s) => fl(f, s, "Hip", "Knee", "Ankle"), lab: (s) => `${C(s)}_Knee_Flexion_Extension`, tasks: ["Squatting", "SitToStand", "Lower"] },
  "hip bend (counter)": { ours: (f, s) => fl(f, s, "Shoulder", "Hip", "Knee"), lab: (s) => `${C(s)}_Hip_Flexion_Extension`, tasks: ["Squatting", "SitToStand", "Lower"] },
  "hip bend (body axes)": { ours: (f, s) => limb(f, s, "Hip", "Knee")?.forward ?? NaN, lab: (s) => `${C(s)}_Hip_Flexion_Extension`, tasks: ["Squatting", "SitToStand", "Lower"] },
  "side leg raise (counter)": { ours: met("hip-abduction"), lab: (s) => `${C(s)}_Hip_Abduction_Adduction`, tasks: ["Lower"] },
  "side leg raise (body axes)": { ours: (f, s) => limb(f, s, "Hip", "Knee")?.out ?? NaN, lab: (s) => `${C(s)}_Hip_Abduction_Adduction`, tasks: ["Lower"] },
  "side leg raise (hip line)": { ours: (f, s) => hipSide(f, s) ?? NaN, lab: (s) => `${C(s)}_Hip_Abduction_Adduction`, tasks: ["Lower"] },
  "trunk lean": { ours: (f) => { const a = bodyAxes(f); return a ? Math.acos(Math.min(1, Math.max(-1, a.down.y))) * 57.2958 : NaN; }, lab: null, tasks: ["Squatting", "SitToStand"] },
};
