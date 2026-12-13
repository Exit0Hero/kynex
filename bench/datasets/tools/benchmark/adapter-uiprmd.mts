// UI-PRMD (ODC PDDL 1.0) Kinect positions -> kynex-obs/1, read directly from the downloaded zip (no extraction).
//   import { loadUiprmd } ...  Originals untouched. Vicon positions (39 unlabelled markers locally) are NOT mapped.
import { execFileSync } from "node:child_process";
import { fk } from "../../ui-prmd/uiprmd.mts";
export const ZIP = "D:/dev/kynex-datasets/Movements.zip";
export const KINECT_JOINTS = ["Waist", "Spine", "Chest", "Neck", "Head", "Head tip", "Left collar", "Left upper arm", "Left forearm", "Left hand",
  "Right collar", "Right upper arm", "Right forearm", "Right hand", "Left upper leg", "Left lower leg", "Left foot", "Left leg toes",
  "Right upper leg", "Right lower leg", "Right foot", "Right leg toes"];
export const EXERCISES: Record<string, { source: string; kynex: string | null; equivalence: string; view: "front" | "side" }> = {
  m01: { source: "m01 deep squat", kynex: "squat", equivalence: "same movement; UI-PRMD protocol details may differ from the Kynex definition", view: "front" },
  m05: { source: "m05 sit to stand", kynex: "sit-to-stand", equivalence: "same movement; UI-PRMD protocol details may differ from the Kynex definition", view: "side" },
  m07: { source: "m07 standing shoulder abduction", kynex: "shoulder-abduction", equivalence: "UI-PRMD: one arm (observed: right); Kynex: per-side counting", view: "front" },
};
// Participants frozen before any result: s01-s07 development, s08-s10 held out.
export const split = (s: string) => (+s.slice(1) <= 7 ? "dev" : "heldout");
export function loadUiprmd(m: string, s: string) {
  const rd = (k: string) => execFileSync("unzip", ["-p", ZIP, `Movements/Kinect/${k}/${m}_${s}_${k.toLowerCase()}.txt`], { maxBuffer: 1 << 27 }).toString();
  const text = rd("Positions"), angles = rd("Angles");
  const parse = (x: string) => x.trim().split(/\r?\n/).map((l) => l.trim().split(/[\s,]+/).map(Number)).filter((r) => r.length >= 66 && r.every(Number.isFinite));
  const P = parse(text), A = parse(angles);
  if (P.length !== A.length) throw new Error(`positions/angles rows differ ${P.length}/${A.length}`);
  const frames = P.map((r, i) => ({ t: (i * 1000) / 30, kp3d: fk(r, A[i]!) })); // file units (inferred cm), y up
  return {
    format: "kynex-obs/1", dataset: "ui-prmd", datasetVersion: "Movements.zip / Kinect / Positions", sequence: `${m}_${s}`,
    participant: s, split: split(s), exercise: EXERCISES[m] ?? { source: m, kynex: null, equivalence: "not mapped", view: "front" },
    camera: { id: "kinect-v2", kind: "depth-skeleton", calibration: null, image: null },
    coords: { system: "Kinect skeleton, x left, y up (checked: head above feet)", units: "cm (inferred: head-to-foot ~130 units; paper states mm)", verified: false, dims: 3, degenerateAxes: [], reconstruction: "forward kinematics from Positions (local bone offsets) + Angles (Euler YXZ deg); convention selected by plausibility, see uiprmd.mts fk()" },
    joints: KINECT_JOINTS, rate: "30 Hz (paper); timestamps synthesised i/30 s",
    mapping: { "Head": { mp: 0, kind: "estimated" }, "Left upper arm": { mp: 11, kind: "equivalent" }, "Left forearm": { mp: 13, kind: "equivalent" }, "Left hand": { mp: 15, kind: "approximate" },
      "Right upper arm": { mp: 12, kind: "equivalent" }, "Right forearm": { mp: 14, kind: "equivalent" }, "Right hand": { mp: 16, kind: "approximate" },
      "Left upper leg": { mp: 23, kind: "approximate" }, "Left lower leg": { mp: 25, kind: "equivalent" }, "Left foot": { mp: 27, kind: "approximate" },
      "Right upper leg": { mp: 24, kind: "approximate" }, "Right lower leg": { mp: 26, kind: "equivalent" }, "Right foot": { mp: 28, kind: "approximate" } },
    frames, raw: text, rawAngles: angles,
    reps: { count: 10, boundaries: null, provenance: "study protocol: 10 repetitions per episode (Vakanski et al. 2018; Reduced Data description). Not a per-file annotation." },
    labels: { form: "correct (Movements = correct episodes)" },
    provenance: { groundTruth: "Kinect v2 skeleton: sensor algorithm, independent of MediaPipe, not gold standard", annotator: "dataset authors" },
    licence: { name: "ODC PDDL 1.0", verified: true, commercialUse: true, source: "registry.json (ui-prmd)" },
  };
}
