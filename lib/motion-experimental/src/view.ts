/**
 * Phase 4 (P4.5 / P4.6): per-frame camera-view awareness and separate reliability indicators. DESCRIBES, never corrects:
 * no landmark is changed, no angle is converted between 2D and 3D, nothing here is a probability of clinical correctness.
 *
 * View: body turn from the model's estimated 3D landmarks (shoulder/hip line vs the image plane; geometry.ts bodyTurn)
 * cross-checked with an image cue (2D shoulder width / torso length, aspect-corrected); front < 30 deg, side > 60 deg,
 * diagonal between; rear when the face is not seen while the torso is. A class changes only after it has persisted for
 * VIEW_HOLD_MS (hysteresis); meanwhile the view is "changing". Confidence = margin to the class boundary, reduced when the
 * two cues disagree. Camera roll: tilt of the hip->shoulder axis from image vertical (meaningful for upright exercises
 * only). Mirrored source: left/right image order says "rear" while the face is clearly seen.
 */
import type { PoseFrame } from "./types.ts";
import { bodyTurn } from "./geometry.ts";

export type View = "front" | "diagonal" | "side" | "rear" | "uncertain" | "changing";
export const VIEW_HOLD_MS = 500;
export const FRONT_MAX = 30;
export const SIDE_MIN = 60;
const VIS = 0.5;

export interface ViewEstimate {
  view: View;
  /** 0-1: margin to the class boundary and agreement of the 3D and 2D cues. Not a probability. */
  confidence: number;
  turnDeg: number | null;
  /** 2D shoulder width / torso length (aspect-corrected). */
  widthRatio: number | null;
  /** Camera roll estimate, degrees (positive = clockwise in the image); upright exercises only. */
  rollDeg: number | null;
  /** The image's left/right order contradicts a visible face: the video source is probably mirrored. */
  mirroredSuspected: boolean;
}

const seen = (f: PoseFrame, i: number) => { const p = f.image[i]; return !!p && Number.isFinite(p.x) && (p.visibility ?? 1) >= VIS; };

/** Instantaneous view for one frame (no hysteresis). */
/** P5.2: dead band (degrees) around the class boundaries, biased toward the currently committed view. */
export const VIEW_DEAD_BAND = 8;
/** P5.2: a change must persist for VIEW_HOLD_MS AND at least this many frames (low frame rates). */
export const VIEW_HOLD_FRAMES = 3;

export function viewOf(f: PoseFrame, current?: Exclude<View, "changing"> | null): Omit<ViewEstimate, "view"> & { raw: Exclude<View, "changing"> } {
  const ax = f.aspect || 1;
  const anchors = [11, 12, 23, 24].every((i) => seen(f, i));
  if (!anchors) return { raw: "uncertain", confidence: 0, turnDeg: null, widthRatio: null, rollDeg: null, mirroredSuspected: false };
  const [ls, rs, lh, rh] = [f.image[11]!, f.image[12]!, f.image[23]!, f.image[24]!];
  const msx = (ls.x + rs.x) / 2, msy = (ls.y + rs.y) / 2, mhx = (lh.x + rh.x) / 2, mhy = (lh.y + rh.y) / 2;
  const torso = Math.hypot((msx - mhx) * ax, msy - mhy);
  const width = Math.hypot((ls.x - rs.x) * ax, ls.y - rs.y);
  const widthRatio = torso > 0.02 ? width / torso : null;
  const rollDeg = torso > 0.02 ? (Math.atan2((msx - mhx) * ax, mhy - msy) * 180) / Math.PI : null;
  const turn = bodyTurn(f);
  // Image cue: a frontal adult torso is roughly 0.7-0.9 shoulder widths per torso length; side view near 0.
  const turnFromWidth = widthRatio === null ? null : Math.acos(Math.max(0, Math.min(1, widthRatio / 0.8))) * (180 / Math.PI);
  const t = turn ?? turnFromWidth;
  if (t === null) return { raw: "uncertain", confidence: 0, turnDeg: null, widthRatio, rollDeg, mirroredSuspected: false };
  const face = [0, 2, 5].filter((i) => seen(f, i)).length;
  // Image order: facing the camera, the person's LEFT shoulder appears on the image's RIGHT (larger x).
  const orderRear = ls.x < rs.x;
  const faceSeen = face >= 2;
  const mirroredSuspected = t < FRONT_MAX && orderRear && faceSeen;
  const rear = t < SIDE_MIN && !faceSeen && [0, 2, 5].every((i) => (f.image[i]?.visibility ?? 0) < 0.3);
  // Boundaries move away from the committed view by the dead band (hysteresis in angle).
  const db = current ? VIEW_DEAD_BAND : 0;
  const frontMax = FRONT_MAX + (current === "front" ? db : current === "diagonal" ? -db : 0);
  const sideMin = SIDE_MIN + (current === "side" ? -db : current === "diagonal" ? db : 0);
  const raw: ViewEstimate["view"] = rear ? "rear" : t < frontMax ? "front" : t > sideMin ? "side" : "diagonal";
  const margin = raw === "front" ? FRONT_MAX - t : raw === "side" ? t - SIDE_MIN : Math.min(t - FRONT_MAX, SIDE_MIN - t);
  const disagree = turn !== null && turnFromWidth !== null ? Math.abs(turn - turnFromWidth) : 0;
  const confidence = Math.max(0, Math.min(1, margin / 15)) * Math.max(0.25, 1 - disagree / 60);
  return { raw: raw as Exclude<View, "changing">, confidence, turnDeg: t, widthRatio, rollDeg, mirroredSuspected };
}

export class ViewTracker {
  private current: Exclude<View, "changing"> | null = null;
  private candidate: { view: Exclude<View, "changing">; since: number; frames: number } | null = null;
  private readonly stable: boolean;
  /** stable (P5.2): dead band + frame-count persistence; false = the Phase 4 behaviour. */
  constructor(opts: { stable?: boolean } = {}) { this.stable = opts.stable ?? false; }
  /** Diagnostics: committed view changes. */
  changes = 0;

  update(f: PoseFrame): ViewEstimate {
    const v = viewOf(f, this.stable ? this.current : null);
    if (this.current === null) { this.current = v.raw; return { ...v, view: v.raw }; }
    if (v.raw === this.current) { this.candidate = null; return { ...v, view: this.current }; }
    if (!this.candidate || this.candidate.view !== v.raw) this.candidate = { view: v.raw, since: f.t, frames: 0 };
    this.candidate.frames++;
    if (f.t - this.candidate.since >= VIEW_HOLD_MS && (!this.stable || this.candidate.frames >= VIEW_HOLD_FRAMES)) { this.current = v.raw; this.candidate = null; this.changes++; return { ...v, view: this.current }; }
    return { ...v, view: "changing", confidence: Math.min(v.confidence, 0.3) };
  }
}

/** Whether an exercise's measurement may be taken in this view (suppressed otherwise; never substituted). */
export function viewSupports(required: "front" | "side" | "any" | undefined, v: ViewEstimate, minConfidence = 0.5): { supported: boolean; reason?: string } {
  if (!required || required === "any") return { supported: v.view !== "uncertain" };
  if (v.view === "changing" || v.view === "uncertain") return { supported: false, reason: `view ${v.view}` };
  if (v.view === "rear") return { supported: false, reason: "person facing away" };
  const ok = required === "front" ? v.view === "front" || v.view === "diagonal" : v.view === "side" || v.view === "diagonal";
  if (!ok) return { supported: false, reason: `needs ${required} view, camera sees ${v.view}` };
  if (v.confidence < minConfidence && v.view === "diagonal") return { supported: false, reason: `diagonal view, low confidence ${v.confidence.toFixed(2)}` };
  return { supported: true };
}

/**
 * P4.6: separate, categorical reliability indicators for one frame. Deliberately NO combined score: each answers one
 * question, and independent-model agreement is reported as what it is (agreement), never as correctness.
 */
export interface FrameReliability {
  /** Lowest visibility among the required joints (model-reported, not calibrated). */
  observation: number;
  /** Required joints hidden by the model or marked not observed by a guard / veto. */
  occluded: number[];
  /** Required joints a guard holds as suspect (temporal inconsistency). */
  temporalSuspect: number[];
  /** Torso geometry plausible this frame (anchors seen, sensible length). */
  geometry: "ok" | "implausible" | "unknown";
  viewpoint: { view: View; confidence: number; supported: boolean; reason?: string };
  /** Latest independent-model verdict for the required joints: agreement only, NOT ground truth. */
  agreement: "confirmed" | "disputed" | "mixed" | "not-compared" | "no-secondary";
  /** The measurement is computed for this frame only when this is true. */
  measurementAvailable: boolean;
  reasons: string[];
}

export function frameReliability(f: PoseFrame, required: readonly number[], view: ViewEstimate, requiredView: "front" | "side" | "any" | undefined,
  extra: { suspect?: readonly number[]; verdicts?: ReadonlyMap<number, "confirmed" | "disputed" | "not-compared"> | null } = {}): FrameReliability {
  const vis = required.map((i) => f.image[i]?.visibility ?? 0);
  const occluded = required.filter((i, k) => !(vis[k]! >= VIS));
  const temporalSuspect = required.filter((i) => extra.suspect?.includes(i));
  const v = viewSupports(requiredView, view);
  const anchors = [11, 12, 23, 24].every((i) => seen(f, i));
  const geometry: FrameReliability["geometry"] = !anchors ? "unknown" : view.widthRatio !== null && view.widthRatio < 2.5 ? "ok" : "implausible";
  let agreement: FrameReliability["agreement"] = "no-secondary";
  if (extra.verdicts) {
    const vs = required.map((i) => extra.verdicts!.get(i)).filter((x): x is "confirmed" | "disputed" => x === "confirmed" || x === "disputed");
    agreement = !vs.length ? "not-compared" : vs.every((x) => x === "confirmed") ? "confirmed" : vs.every((x) => x === "disputed") ? "disputed" : "mixed";
  }
  const reasons: string[] = [];
  if (occluded.length) reasons.push(`not observed: ${occluded.join(",")}`);
  if (!v.supported) reasons.push(v.reason ?? "view not supported");
  if (geometry === "implausible") reasons.push("implausible torso geometry");
  return { observation: vis.length ? Math.min(...vis) : 0, occluded, temporalSuspect, geometry, viewpoint: { view: view.view, confidence: view.confidence, ...v }, agreement,
    measurementAvailable: !occluded.length && v.supported && geometry !== "implausible", reasons };
}
