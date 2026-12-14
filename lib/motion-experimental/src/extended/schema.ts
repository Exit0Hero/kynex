/**
 * Phase 6 (P6.1): the unified anatomical landmark schema. One identifier per anatomical point, whichever models can
 * see it. A point that two models report (the pose model's wrist and the hand model's wrist) is ONE identifier with
 * two candidate sources, so it is never counted twice. Every identifier is classified:
 *   detected  - a model outputs it directly (counted as detected only when a model that outputs it actually ran)
 *   derived   - a deterministic function of detected points (a midpoint, a centroid); no anatomical assumption
 *   estimated - placed by an anatomical proportion rule (e.g. spine LEVELS along the trunk line); NOT observed,
 *               never a vertebra, never shown as detected
 * A schema with 130 identifiers is not evidence that 130 points are detected: see countsOf() and the live counts.
 */

export type Kind = "detected" | "derived" | "estimated";
export type Side = "left" | "right" | "midline";
export type ModelId = "mp-pose" | "mp-hand" | "mp-face";
/** Where a coordinate lives. Points in different systems are never averaged or mixed in one computation. */
export type CoordSystem =
  | "image-norm" // full-frame image, x right / y down in [0,1]; any z is model-relative depth, not metric
  | "pose-world-m" // MediaPipe pose world landmarks, metres, hip-centred, model-estimated
  | "hand-world-m"; // MediaPipe hand world landmarks, metres, centred on that hand (its own frame)
export type Region =
  | "head" | "face" | "neck" | "shoulder-girdle" | "upper-arm" | "elbow" | "forearm" | "wrist" | "hand" | "finger"
  | "trunk" | "pelvis" | "hip" | "thigh" | "knee" | "lower-leg" | "ankle" | "heel" | "foot";

export interface SourceRef {
  model: ModelId;
  /** Index in that model's output. */
  index: number;
  /** "exact": the model's point IS this anatomical point; "approximate": the model's point lies near it (documented). */
  correspondence: "exact" | "approximate";
}
export interface PointDef {
  id: string;
  label: string;
  region: Region;
  side: Side;
  /** Connected segment or parent point (anatomical graph edge), or null for roots. */
  parent: string | null;
  kind: Kind;
  /** detected: models that output it, in priority order (first available wins; never averaged). */
  sources?: SourceRef[];
  /** derived / estimated: the identifiers it is computed from. */
  from?: string[];
  /** derived / estimated: the rule, shown to users and exported. */
  rule?: string;
  /** Tracking modes in which it can be observed at all (regional models run only in some modes). */
  regional?: "hands" | "face";
}

export const POSE_NAMES = [
  "nose", "left_eye_inner", "left_eye", "left_eye_outer", "right_eye_inner", "right_eye", "right_eye_outer", "left_ear", "right_ear",
  "mouth_left", "mouth_right", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist",
  "left_pinky", "right_pinky", "left_index", "right_index", "left_thumb", "right_thumb", "left_hip", "right_hip", "left_knee", "right_knee",
  "left_ankle", "right_ankle", "left_heel", "right_heel", "left_foot_index", "right_foot_index",
] as const;
export const HAND_NAMES = [
  "wrist", "thumb_cmc", "thumb_mcp", "thumb_ip", "thumb_tip", "index_mcp", "index_pip", "index_dip", "index_tip",
  "middle_mcp", "middle_pip", "middle_dip", "middle_tip", "ring_mcp", "ring_pip", "ring_dip", "ring_tip",
  "pinky_mcp", "pinky_pip", "pinky_dip", "pinky_tip",
] as const;

const P = (index: number): SourceRef => ({ model: "mp-pose", index, correspondence: "exact" });
const H = (index: number, correspondence: SourceRef["correspondence"] = "exact"): SourceRef => ({ model: "mp-hand", index, correspondence });
const F = (index: number, correspondence: SourceRef["correspondence"] = "exact"): SourceRef => ({ model: "mp-face", index, correspondence });

const defs: PointDef[] = [];
const add = (d: PointDef) => defs.push(d);
const sides = [["left", "L"], ["right", "R"]] as const;

// ---- Pose model (33), with the hand / face points that correspond to them attached as further sources ----------
const POSE_REGION: Record<string, [Region, string | null]> = {
  nose: ["face", "head.head_centre"], eye_inner: ["face", "head.head_centre"], eye: ["face", "head.head_centre"], eye_outer: ["face", "head.head_centre"],
  ear: ["head", "head.head_centre"], mouth: ["face", "head.head_centre"], shoulder: ["shoulder-girdle", "trunk.mid_shoulder"],
  elbow: ["elbow", "body.{s}_shoulder"], wrist: ["wrist", "body.{s}_elbow"], pinky: ["hand", "body.{s}_wrist"], index: ["hand", "body.{s}_wrist"],
  thumb: ["hand", "body.{s}_wrist"], hip: ["hip", "pelvis.mid_hip"], knee: ["knee", "body.{s}_hip"], ankle: ["ankle", "body.{s}_knee"],
  heel: ["heel", "body.{s}_ankle"], foot_index: ["foot", "body.{s}_ankle"],
};
// Face Landmarker indices (subject's left/right) for the pose head points; MediaPipe face-mesh topology.
const FACE_FOR_POSE: Record<string, number> = { nose: 1, left_eye_inner: 362, left_eye: 473, left_eye_outer: 263, right_eye_inner: 133, right_eye: 468, right_eye_outer: 33, mouth_left: 291, mouth_right: 61 };
// Hand points that correspond to pose hand points (BlazePose's pinky / index / thumb are knuckle-region approximations).
const HAND_FOR_POSE: Record<string, [number, SourceRef["correspondence"]]> = { wrist: [0, "exact"], pinky: [17, "approximate"], index: [5, "approximate"], thumb: [3, "approximate"] };
const POSE_ID = (name: string) => {
  // Pose hand points are named after the hand point they approximate, so they share ONE identifier with it.
  const m = /^(left|right)_(pinky|index|thumb)$/.exec(name);
  if (m) return `hand.${m[1]}_${({ pinky: "pinky_mcp", index: "index_mcp", thumb: "thumb_ip" } as const)[m[2] as "pinky"]}`;
  if (name === "mouth_left") return "face.left_mouth_corner";
  if (name === "mouth_right") return "face.right_mouth_corner";
  if (/eye|nose/.test(name)) return `face.${name}`;
  return `body.${name}`;
};
POSE_NAMES.forEach((name, i) => {
  const m = /^(left|right)_(.*)$/.exec(name);
  const side: Side = m ? (m[1] as Side) : "midline";
  const base = m ? m[2]! : name.startsWith("mouth") ? "mouth" : name;
  const [region, parentT] = POSE_REGION[base] ?? ["face", "head.head_centre"];
  const sources: SourceRef[] = [P(i)];
  const hp = HAND_FOR_POSE[base];
  // For the wrist the pose model (primary, body core) stays first; for the finger points the hand model is first.
  if (hp && base === "wrist") sources.push(H(hp[0], hp[1]));
  else if (hp) sources.unshift(H(hp[0], hp[1]));
  if (FACE_FOR_POSE[name] !== undefined) sources.push(F(FACE_FOR_POSE[name]!));
  add({
    id: POSE_ID(name), label: name.replace(/_/g, " "), region: base === "pinky" || base === "index" || base === "thumb" ? "finger" : region,
    side, parent: parentT ? parentT.replace("{s}", side) : null, kind: "detected", sources,
  });
});

// ---- Hand model: the 21 points per hand not already defined by a pose correspondence ---------------------------
const HAND_PARENT = (j: number) => (j === 0 ? null : j === 1 || j === 5 || j === 9 || j === 13 || j === 17 ? 0 : j - 1);
const HAND_ID = (s: string, j: number) => {
  const shared: Record<number, string> = { 0: `body.${s}_wrist`, 5: `hand.${s}_index_mcp`, 17: `hand.${s}_pinky_mcp`, 3: `hand.${s}_thumb_ip` };
  return shared[j] ?? `hand.${s}_${HAND_NAMES[j]}`;
};
for (const [s] of sides) {
  HAND_NAMES.forEach((n, j) => {
    if ([0, 3, 5, 17].includes(j)) return; // already defined above, with the hand model as a source
    const p = HAND_PARENT(j);
    add({ id: HAND_ID(s, j), label: `${s} ${n.replace(/_/g, " ")}`, region: j === 0 ? "wrist" : "finger", side: s, parent: p === null ? null : HAND_ID(s, p), kind: "detected", sources: [H(j)], regional: "hands" });
  });
}

// ---- Face model: selected anchors for head orientation and movement (not the 478-point mesh) -------------------
const FACE_MID: [string, number, string][] = [["forehead", 10, "upper face midline"], ["glabella", 9, "between the brows"], ["nose_bridge", 168, "between the eyes"],
  ["subnasale", 2, "base of the nose"], ["upper_lip", 13, "upper lip, midline"], ["lower_lip", 14, "lower lip, midline"], ["chin", 152, "chin, midline"]];
for (const [n, i, l] of FACE_MID) add({ id: `face.${n}`, label: l, region: "face", side: "midline", parent: "head.head_centre", kind: "detected", sources: [F(i)], regional: "face" });
const FACE_PAIRS: [string, number, number, string][] = [["brow_inner", 285, 55, "inner brow"], ["brow_outer", 276, 46, "outer brow"], ["cheekbone", 345, 116, "cheekbone"],
  ["jaw_angle", 397, 172, "jaw angle"], ["face_contour_at_ear", 454, 234, "face outline beside the ear"], ["temple", 356, 127, "temple"]];
for (const [n, li, ri, l] of FACE_PAIRS) for (const [s] of sides) add({ id: `face.${s}_${n}`, label: `${s} ${l}`, region: "face", side: s, parent: "head.head_centre", kind: "detected", sources: [F(s === "left" ? li : ri)], regional: "face" });

// ---- Derived (deterministic, no anatomical assumption) ---------------------------------------------------------
const der = (id: string, label: string, region: Region, side: Side, parent: string | null, from: string[], rule: string, regional?: PointDef["regional"]) =>
  add({ id, label, region, side, parent, kind: "derived", from, rule, ...(regional ? { regional } : {}) });
der("trunk.mid_shoulder", "shoulder midpoint", "shoulder-girdle", "midline", "trunk.trunk_centroid", ["body.left_shoulder", "body.right_shoulder"], "midpoint of the shoulders");
der("pelvis.mid_hip", "hip midpoint", "pelvis", "midline", null, ["body.left_hip", "body.right_hip"], "midpoint of the hips");
der("trunk.trunk_centroid", "trunk centroid", "trunk", "midline", "pelvis.mid_hip", ["body.left_shoulder", "body.right_shoulder", "body.left_hip", "body.right_hip"], "mean of shoulders and hips");
der("head.head_centre", "head centre (between the ears)", "head", "midline", "neck.neck_mid_est", ["body.left_ear", "body.right_ear"], "midpoint of the ears");
der("face.mid_eye", "between the eyes", "face", "midline", "head.head_centre", ["face.left_eye", "face.right_eye"], "midpoint of the eyes");
der("face.mouth_centre", "mouth centre", "face", "midline", "head.head_centre", ["face.left_mouth_corner", "face.right_mouth_corner"], "midpoint of the mouth corners");
for (const [s] of sides) {
  der(`upper-arm.${s}_mid`, `${s} upper-arm midpoint`, "upper-arm", s, `body.${s}_shoulder`, [`body.${s}_shoulder`, `body.${s}_elbow`], "midpoint shoulder-elbow");
  der(`forearm.${s}_mid`, `${s} forearm midpoint`, "forearm", s, `body.${s}_elbow`, [`body.${s}_elbow`, `body.${s}_wrist`], "midpoint elbow-wrist");
  der(`thigh.${s}_mid`, `${s} thigh midpoint`, "thigh", s, `body.${s}_hip`, [`body.${s}_hip`, `body.${s}_knee`], "midpoint hip-knee");
  der(`lower-leg.${s}_mid`, `${s} lower-leg midpoint`, "lower-leg", s, `body.${s}_knee`, [`body.${s}_knee`, `body.${s}_ankle`], "midpoint knee-ankle");
  der(`hand.${s}_palm_centre`, `${s} palm centre`, "hand", s, `body.${s}_wrist`, [`body.${s}_wrist`, `hand.${s}_index_mcp`, `hand.${s}_middle_mcp`, `hand.${s}_ring_mcp`, `hand.${s}_pinky_mcp`], "mean of the wrist and the four finger knuckles (hand model)", "hands");
  der(`hand.${s}_knuckle_centroid`, `${s} knuckle centroid`, "hand", s, `hand.${s}_palm_centre`, [`hand.${s}_index_mcp`, `hand.${s}_middle_mcp`, `hand.${s}_ring_mcp`, `hand.${s}_pinky_mcp`], "mean of the four finger knuckles", "hands");
  der(`hand.${s}_fingertip_centroid`, `${s} fingertip centroid`, "finger", s, `hand.${s}_knuckle_centroid`, [`hand.${s}_index_tip`, `hand.${s}_middle_tip`, `hand.${s}_ring_tip`, `hand.${s}_pinky_tip`], "mean of the four fingertips", "hands");
  der(`foot.${s}_foot_centre`, `${s} foot centre`, "foot", s, `body.${s}_ankle`, [`body.${s}_heel`, `body.${s}_foot_index`], "midpoint heel-toe");
}
der("knee.mid_knee", "knee midpoint", "knee", "midline", "pelvis.mid_hip", ["body.left_knee", "body.right_knee"], "midpoint of the knees");
der("ankle.mid_ankle", "ankle midpoint", "ankle", "midline", "knee.mid_knee", ["body.left_ankle", "body.right_ankle"], "midpoint of the ankles");
der("heel.mid_heel", "heel midpoint", "heel", "midline", "ankle.mid_ankle", ["body.left_heel", "body.right_heel"], "midpoint of the heels");
der("foot.mid_toe", "toe midpoint", "foot", "midline", "ankle.mid_ankle", ["body.left_foot_index", "body.right_foot_index"], "midpoint of the toe points");
der("foot.base_of_support_centre", "base-of-support centre", "foot", "midline", "ankle.mid_ankle", ["body.left_heel", "body.right_heel", "body.left_foot_index", "body.right_foot_index"], "mean of heels and toe points (geometry only, not centre of pressure)");

// ---- Estimated (anatomical proportion rules; labelled estimates, never observations) ---------------------------
const est = (id: string, label: string, region: Region, side: Side, parent: string | null, from: string[], rule: string) => add({ id, label, region, side, parent, kind: "estimated", from, rule });
/** Fraction of the way from the hip midpoint to the shoulder midpoint (surface trunk LINE, not vertebrae). */
export const SPINE_LEVELS: [string, string, number][] = [["s1_level_est", "sacral level (S1), estimated", 0.0], ["l3_level_est", "mid-lumbar level (L3), estimated", 0.22],
  ["t12_level_est", "thoracolumbar level (T12), estimated", 0.42], ["t8_level_est", "mid-thoracic level (T8), estimated", 0.62], ["t4_level_est", "upper-thoracic level (T4), estimated", 0.82],
  ["c7_level_est", "cervicothoracic level (C7), estimated", 1.06]];
for (const [n, l, f] of SPINE_LEVELS) est(`trunk.${n}`, l, "trunk", "midline", "pelvis.mid_hip", ["pelvis.mid_hip", "trunk.mid_shoulder"], `point ${f} of the way from the hip midpoint to the shoulder midpoint on the trunk line; a LEVEL on the surface line, not an observed vertebra`);
est("trunk.jugular_notch_est", "jugular notch, estimated", "trunk", "midline", "trunk.mid_shoulder", ["trunk.mid_shoulder", "pelvis.mid_hip"], "shoulder midpoint moved 4% of trunk length toward the hips");
est("trunk.xiphoid_level_est", "xiphoid level, estimated", "trunk", "midline", "trunk.mid_shoulder", ["trunk.mid_shoulder", "pelvis.mid_hip"], "30% of trunk length below the shoulder midpoint");
est("neck.neck_mid_est", "mid-neck, estimated", "neck", "midline", "trunk.mid_shoulder", ["trunk.mid_shoulder", "head.head_centre"], "midpoint between the shoulder midpoint and the head centre");
est("head.vertex_est", "top of head, estimated", "head", "midline", "head.head_centre", ["head.head_centre", "face.mouth_centre"], "head centre moved away from the mouth by the ear-to-mouth distance");
for (const [s] of sides) {
  est(`pelvis.${s}_asis_est`, `${s} ASIS region, estimated`, "pelvis", s, "pelvis.mid_hip", [`body.${s}_hip`, `body.${s}_shoulder`], "hip point moved 12% of the hip-shoulder distance toward the shoulder");
  est(`pelvis.${s}_iliac_crest_est`, `${s} iliac crest region, estimated`, "pelvis", s, `pelvis.${s}_asis_est`, [`body.${s}_hip`, `body.${s}_shoulder`], "hip point moved 20% of the hip-shoulder distance toward the shoulder");
  est(`shoulder-girdle.${s}_glenohumeral_est`, `${s} glenohumeral centre, estimated`, "shoulder-girdle", s, "trunk.mid_shoulder", [`body.${s}_shoulder`, `body.${s}_hip`], "shoulder point moved 5% of the shoulder-hip distance toward the hip");
}
est("trunk.centre_of_mass_est", "whole-body centre of mass, estimated", "trunk", "midline", "pelvis.mid_hip",
  ["trunk.trunk_centroid", "head.head_centre", "thigh.left_mid", "thigh.right_mid", "lower-leg.left_mid", "lower-leg.right_mid", "upper-arm.left_mid", "upper-arm.right_mid", "forearm.left_mid", "forearm.right_mid"],
  "segment-midpoint average with textbook mass fractions (trunk 0.50, head 0.08, thighs 0.10 each, shanks 0.05 each, upper arms 0.03 each, forearms+hands 0.03 each); geometry only, not a force or balance measure");

export const SCHEMA: readonly PointDef[] = defs;
export const SCHEMA_BY_ID: ReadonlyMap<string, PointDef> = new Map(defs.map((d) => [d.id, d]));

/** Static coverage of the schema (identifiers, not observations). */
export function countsOf(schema: readonly PointDef[] = SCHEMA) {
  const by = (k: Kind) => schema.filter((d) => d.kind === k).length;
  const modelsOf = (d: PointDef) => new Set((d.sources ?? []).map((s) => s.model));
  return {
    total: schema.length,
    detected: by("detected"), derived: by("derived"), estimated: by("estimated"),
    /** Detected identifiers that the 33-point pose model alone can provide (exactly or approximately). */
    detectedByPoseModel: schema.filter((d) => d.kind === "detected" && modelsOf(d).has("mp-pose")).length,
    /** Detected identifiers available ONLY when a regional model runs (hand / face tracking modes). */
    detectedRegionalOnly: schema.filter((d) => d.kind === "detected" && !modelsOf(d).has("mp-pose")).length,
    regionalOnlyHands: schema.filter((d) => d.regional === "hands").length,
    regionalOnlyFace: schema.filter((d) => d.regional === "face").length,
    /** Identifiers with more than one candidate source (merged, counted once). */
    multiSource: schema.filter((d) => (d.sources?.length ?? 0) > 1).length,
  };
}
