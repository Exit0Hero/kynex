/**
 * Phase 6 (P6.8): ONE anatomical observation graph fed by several models. Rules:
 *  - The MediaPipe pose model is authoritative for the body; regional models (hand, face) enrich it only where their
 *    points can be attached to the SAME subject (a hand must sit on one of this person's pose wrists, a face on this
 *    person's nose); anything else is rejected and counted, never shown.
 *  - One identifier = one value: when several models report a point the first usable source in the schema's priority
 *    order is used and the others are kept as "alternatives" for agreement checks. Nothing is averaged across models.
 *  - All cross-model work happens in the full-frame image plane ("image-norm"), which every model shares after crop
 *    mapping. Model world coordinates are kept in their own frames (pose-world-m, hand-world-m) and never mixed;
 *    no depth is invented for 2D points.
 *  - Regional observations expire (maxAgeMs per model) instead of being reused as if current.
 *  - Derived and estimated points exist only when all their inputs are available and synchronised.
 */
import type { PoseFrame } from "../types.ts";
import { SCHEMA, SCHEMA_BY_ID, type Kind, type ModelId, type PointDef, type SourceRef } from "./schema.ts";

export interface Pt { x: number; y: number; z?: number; visibility?: number }
export interface HandDetection {
  /** 21 points in FULL-FRAME normalised image coordinates (already mapped back from any crop). */
  image: Pt[];
  /** 21 points in the hand model's own metric frame (centred on the hand), when provided. */
  world: Pt[] | null;
  /** The model's handedness label as reported. */
  handedness: "Left" | "Right";
  score: number;
}
export interface HandInput { t: number; hands: HandDetection[]; /** True when the analysed image was mirrored (selfie). */ mirrored: boolean }
export interface FaceInput { t: number; image: Pt[] | null; /** 4x4 column-major facial transformation matrix, if provided. */ matrix: number[] | null }
export interface GraphInput {
  t: number;
  /** Source frame size in pixels (for the too-small rules). */
  frameW: number; frameH: number;
  pose: PoseFrame | null;
  hands?: HandInput | null;
  face?: FaceInput | null;
  /**
   * This person's pose at an earlier time (the frame a regional result was computed on). Regional results arrive
   * late (worker latency); attaching them to the CURRENT pose would compare a hand with where the wrist is now, not
   * where it was. Without it, the current pose is used.
   */
  poseAt?: (t: number) => PoseFrame | null;
}
export type Status = "observed" | "low-confidence" | "not-detected" | "stale" | "not-running" | "too-small" | "not-attached" | "inputs-unavailable" | "inputs-not-synchronised";
export interface Observation {
  id: string;
  kind: Kind;
  /** Timestamp of the model observation (ms, same clock as GraphInput.t); null when nothing is available. */
  t: number | null;
  /** Model that produced it ("derived"/"estimated" for computed points). */
  source: ModelId | "derived" | "estimated" | null;
  sourceIndex?: number;
  correspondence?: SourceRef["correspondence"];
  coord: "image-norm";
  x: number | null; y: number | null;
  /** Model-relative depth (not metric) when the source provides one. */
  zRelative?: number | null;
  /** Pose-model world estimate (metres, pose-world-m), only for points whose inputs all come from the pose model. */
  world?: { x: number; y: number; z: number } | null;
  status: Status;
  confidence: number | null;
  available: boolean;
  /** Other sources' readings for the same identifier, for agreement checks only (never averaged in). */
  alternatives?: { source: ModelId; x: number; y: number; t: number; distPx: number }[];
}
export interface HandAttachment { side: "left" | "right" | null; method: "pose-wrist" | "continuity" | "handedness" | "rejected"; handednessAgrees: boolean | null; distForearms: number | null; score: number; reason?: string }
/** Phase 7: where each side's hand was last attached (for identity continuity when no reliable wrist is visible). */
export interface HandTrack { side: "left" | "right"; x: number; y: number; t: number }
export interface GraphSnapshot {
  t: number;
  points: Map<string, Observation>;
  hands: HandAttachment[];
  face: { attached: boolean; reason?: string } | null;
  counts: LiveCounts;
}
export interface LiveCounts {
  /** Unique identifiers currently available, by kind. */
  detected: number; derived: number; estimated: number;
  /** Of the detected ones, how many came from each model. */
  byModel: Record<ModelId, number>;
  /** Detected identifiers currently available that the 33-point pose model alone could not provide. */
  beyondPose: number;
}
export interface GraphOptions {
  /** Maximum age per model before an observation is "stale" (ms). Regional defaults follow the scheduler interval. */
  maxAgeMs?: Partial<Record<ModelId, number>>;
  /** Max timestamp spread between the inputs of a derived / estimated point (ms). */
  syncTolMs?: number;
  minVisibility?: number;
  minHandScore?: number;
  /** A hand whose box diagonal is below this many pixels is too small to measure. */
  minHandPx?: number;
  /** A face whose eye distance is below this many pixels is too small to measure. */
  minFacePx?: number;
  /** Max hand-wrist to pose-wrist distance, in forearm lengths, for the hand to belong to this subject. */
  attachForearms?: number;
  /** Phase 7: visibility a pose wrist needs to anchor a hand (lower = less reliable wrists also anchor). */
  reliableVisibility?: number;
}
const DEFAULTS: Required<Omit<GraphOptions, "maxAgeMs">> & { maxAgeMs: Record<ModelId, number> } = {
  maxAgeMs: { "mp-pose": 250, "mp-hand": 500, "mp-face": 500 }, syncTolMs: 40, minVisibility: 0.5, minHandScore: 0.5, minHandPx: 40, minFacePx: 14, attachForearms: 0.8, reliableVisibility: 0.8,
};

const fin = (p: Pt | undefined | null): p is Pt => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);

/**
 * Attach each detected hand to this subject's left or right pose wrist (or reject it). Exported for tests.
 * Phase 7: a wrist anchors a hand only when RELIABLE (visibility >= reliableVisibility and its elbow visible). Without a
 * reliable wrist (hand close-ups) a hand keeps the side of the hand last attached near it (continuity: <= 1 s old,
 * within 0.15 of the frame), and only a hand appearing fresh takes the model's handedness label. When this person's
 * shoulders are visible, a hand beyond arm's reach (2.5 shoulder widths from both shoulders) is rejected (not this
 * person), whatever its label.
 */
export function attachHands(hands: HandDetection[], pose: PoseFrame | null, mirrored: boolean, aspect: number, opts: Pick<Required<GraphOptions>, "minVisibility" | "attachForearms"> & { reliableVisibility?: number; previous?: readonly HandTrack[]; t?: number }): HandAttachment[] {
  const reliable = opts.reliableVisibility ?? opts.minVisibility;
  const labelSide = (h: HandDetection): "left" | "right" =>
    // MediaPipe Tasks reports the hand's own handedness for an UNMIRRORED image ("Left" = subject's left); a mirrored
    // (selfie-flipped) analysis image swaps it. Evidence: on the development squat clip the opposite (legacy
    // "assumes mirrored") reading disagreed with the pose model's side on 93% of attached hands
    // (bench/results/2026-12-10-extended/regional-models.md). The label is only a cross-check when a body is visible.
    (h.handedness === "Left") !== mirrored ? "left" : "right";
  const wrist = (s: "left" | "right") => { const i = s === "left" ? 15 : 16, e = s === "left" ? 13 : 14; const w = pose?.image[i], el = pose?.image[e]; return fin(w) && (w.visibility ?? 1) >= reliable && (reliable <= opts.minVisibility || (fin(el) && (el.visibility ?? 1) >= opts.minVisibility)) ? { w, fore: fin(el) ? Math.hypot((w.x - el.x) * aspect, w.y - el.y) : null } : null; };
  const W = { left: wrist("left"), right: wrist("right") };
  const shoulderW = pose && fin(pose.image[11]) && fin(pose.image[12]) ? Math.hypot((pose.image[11]!.x - pose.image[12]!.x) * aspect, pose.image[11]!.y - pose.image[12]!.y) : null;
  const out: HandAttachment[] = hands.map((h) => ({ side: null, method: "rejected", handednessAgrees: null, distForearms: null, score: h.score }));
  // Reach check (not this person): needs both shoulders clearly visible.
  const ls = pose?.image[11], rs = pose?.image[12];
  // Only a CREDIBLE body vetoes: both shoulders clear, spanning >= 8% of the frame height, and an elbow visible. In hand
  // close-ups the pose model can report small spurious shoulders with high visibility (Phase 7 live finding: 50% of
  // close-up hands were wrongly rejected as "beyond reach").
  const elbowSeen = [13, 14].some((i) => (pose?.image[i]?.visibility ?? 0) >= 0.5);
  if (fin(ls) && fin(rs) && (ls.visibility ?? 1) >= 0.8 && (rs.visibility ?? 1) >= 0.8 && shoulderW && shoulderW >= 0.08 && elbowSeen) {
    hands.forEach((h, i) => {
      const hw = h.image[0]; if (!fin(hw)) return;
      const d = Math.min(Math.hypot((hw.x - ls.x) * aspect, hw.y - ls.y), Math.hypot((hw.x - rs.x) * aspect, hw.y - rs.y)) / shoulderW;
      if (d > 2.5) out[i] = { ...out[i]!, method: "rejected", reason: `beyond this person's reach (${d.toFixed(1)} shoulder widths)` };
    });
  }
  const reachable = (i: number) => out[i]!.reason === undefined;
  if (!W.left && !W.right) {
    // No reliable pose wrists (hand close-up): identity by continuity with the previous attachment, else the label.
    const prev = (opts.previous ?? []).filter((p) => opts.t === undefined || opts.t - p.t <= 1000);
    const usedPrev = new Set<string>();
    hands.forEach((h, i) => {
      if (!reachable(i)) return;
      const hw = h.image[0];
      const near = fin(hw) ? prev.filter((p) => !usedPrev.has(p.side)).map((p) => ({ p, d: Math.hypot((hw.x - p.x) * aspect, hw.y - p.y) })).sort((a, b) => a.d - b.d)[0] : undefined;
      if (near && near.d <= 0.15) { usedPrev.add(near.p.side); out[i] = { side: near.p.side, method: "continuity", handednessAgrees: labelSide(h) === near.p.side, distForearms: null, score: h.score }; }
      else out[i] = { side: labelSide(h), method: "handedness", handednessAgrees: null, distForearms: null, score: h.score };
    });
    // Two hands claiming the same side: keep the more confident one.
    for (const s of ["left", "right"] as const) { const c = out.map((o, i) => [o, i] as const).filter(([o]) => o.side === s); if (c.length > 1) c.sort((a, b) => b[0].score - a[0].score).slice(1).forEach(([, i]) => { out[i] = { ...out[i]!, side: null, method: "rejected" }; }); }
    return out;
  }
  // Greedy assignment by distance in forearm lengths (fallback scale: half the shoulder width).
  const pairs: { i: number; s: "left" | "right"; d: number }[] = [];
  hands.forEach((h, i) => { const hw = h.image[0]; if (!fin(hw) || !reachable(i)) return; for (const s of ["left", "right"] as const) { const pw = W[s]; if (!pw) continue; const scale = pw.fore ?? (shoulderW ? shoulderW / 2 : null); if (!scale) continue; pairs.push({ i, s, d: Math.hypot((hw.x - pw.w.x) * aspect, hw.y - pw.w.y) / scale }); } });
  pairs.sort((a, b) => a.d - b.d);
  const usedH = new Set<number>(), usedS = new Set<string>();
  for (const p of pairs) {
    if (usedH.has(p.i) || usedS.has(p.s) || p.d > opts.attachForearms) continue;
    usedH.add(p.i); usedS.add(p.s);
    out[p.i] = { side: p.s, method: "pose-wrist", handednessAgrees: labelSide(hands[p.i]!) === p.s, distForearms: p.d, score: hands[p.i]!.score };
  }
  hands.forEach((_, i) => { if (!usedH.has(i)) { const best = pairs.filter((p) => p.i === i).sort((a, b) => a.d - b.d)[0]; out[i] = { ...out[i]!, distForearms: best?.d ?? null }; } });
  return out;
}

export class AnatomyGraph {
  private readonly o: typeof DEFAULTS;
  private tracks: HandTrack[] = [];
  private tracksFrom = -Infinity;
  constructor(opts: GraphOptions = {}) { this.o = { ...DEFAULTS, ...opts, maxAgeMs: { ...DEFAULTS.maxAgeMs, ...(opts.maxAgeMs ?? {}) } }; }

  update(input: GraphInput): GraphSnapshot {
    const o = this.o, t = input.t, pose = input.pose, aspect = pose?.aspect || input.frameW / Math.max(1, input.frameH);
    const points = new Map<string, Observation>();
    // ---- regional inputs: freshness, attachment, size ---------------------------------------------------------
    const handsIn = input.hands ?? null;
    const handAge = handsIn ? t - handsIn.t : Infinity;
    const attach = handsIn ? attachHands(handsIn.hands, input.poseAt?.(handsIn.t) ?? pose, handsIn.mirrored, aspect, { ...o, previous: this.tracks, t: handsIn.t }) : [];
    // Remember where each side's hand was attached (continuity for the next result); only from new results.
    if (handsIn && handsIn.t !== this.tracksFrom) {
      this.tracksFrom = handsIn.t;
      attach.forEach((a, i) => { const w = handsIn.hands[i]!.image[0]; if (a.side && fin(w)) { this.tracks = this.tracks.filter((p) => p.side !== a.side); this.tracks.push({ side: a.side, x: w.x, y: w.y, t: handsIn.t }); } });
    }
    const handBySide: Partial<Record<"left" | "right", { h: HandDetection; small: boolean }>> = {};
    attach.forEach((a, i) => {
      if (!a.side) return;
      const h = handsIn!.hands[i]!;
      const xs = h.image.filter(fin).map((p) => p.x * input.frameW), ys = h.image.filter(fin).map((p) => p.y * input.frameH);
      const diag = xs.length ? Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 0;
      handBySide[a.side] = { h, small: diag < o.minHandPx };
    });
    const faceIn = input.face ?? null;
    const faceAge = faceIn ? t - faceIn.t : Infinity;
    let face: GraphSnapshot["face"] = null, faceSmall = false;
    if (faceIn?.image) {
      const fp = input.poseAt?.(faceIn.t) ?? pose;
      const nose = faceIn.image[1], pn = fp?.image[0];
      const sw = fp && fin(fp.image[11]) && fin(fp.image[12]) ? Math.hypot((fp.image[11]!.x - fp.image[12]!.x) * aspect, fp.image[11]!.y - fp.image[12]!.y) : null;
      if (fin(nose) && fin(pn) && (pn.visibility ?? 1) >= o.minVisibility && sw) {
        const d = Math.hypot((nose.x - pn.x) * aspect, nose.y - pn.y) / sw;
        face = d <= 0.5 ? { attached: true } : { attached: false, reason: `face ${d.toFixed(2)} shoulder widths from this person's nose` };
      } else face = { attached: true, reason: pose ? "pose nose not visible: attached without a body check" : "no body: face-only mode" };
      const le = faceIn.image[263], re = faceIn.image[33];
      faceSmall = fin(le) && fin(re) ? Math.hypot((le.x - re.x) * input.frameW, (le.y - re.y) * input.frameH) < o.minFacePx : true;
    } else if (faceIn) face = { attached: false, reason: "no face detected" };

    // ---- one source reading -----------------------------------------------------------------------------------
    type Reading = { ok: true; x: number; y: number; z: number | null; conf: number; t: number; world: Observation["world"] } | { ok: false; status: Status };
    const read = (src: SourceRef, side: "left" | "right" | null): Reading => {
      if (src.model === "mp-pose") {
        if (!pose) return { ok: false, status: "not-running" };
        if (t - pose.t > o.maxAgeMs["mp-pose"]) return { ok: false, status: "stale" };
        const p = pose.image[src.index], w = pose.world[src.index];
        if (!fin(p)) return { ok: false, status: "not-detected" };
        const v = p.visibility ?? 1;
        if (v < o.minVisibility) return { ok: false, status: "low-confidence" };
        return { ok: true, x: p.x, y: p.y, z: Number.isFinite(p.z) ? p.z : null, conf: v, t: pose.t, world: fin(w) && Number.isFinite(w.z) ? { x: w.x, y: w.y, z: w.z } : null };
      }
      if (src.model === "mp-hand") {
        if (!handsIn) return { ok: false, status: "not-running" };
        if (handAge > o.maxAgeMs["mp-hand"]) return { ok: false, status: "stale" };
        const hs = side ? handBySide[side] : undefined;
        if (!hs) return { ok: false, status: handsIn.hands.length ? "not-attached" : "not-detected" };
        if (hs.h.score < o.minHandScore) return { ok: false, status: "low-confidence" };
        if (hs.small) return { ok: false, status: "too-small" };
        const p = hs.h.image[src.index];
        if (!fin(p)) return { ok: false, status: "not-detected" };
        return { ok: true, x: p.x, y: p.y, z: Number.isFinite(p.z) ? p.z ?? null : null, conf: hs.h.score, t: handsIn.t, world: null };
      }
      if (!faceIn) return { ok: false, status: "not-running" };
      if (faceAge > o.maxAgeMs["mp-face"]) return { ok: false, status: "stale" };
      if (!faceIn.image || !face) return { ok: false, status: "not-detected" };
      if (!face.attached) return { ok: false, status: "not-attached" };
      if (faceSmall) return { ok: false, status: "too-small" };
      const p = faceIn.image[src.index];
      if (!fin(p)) return { ok: false, status: "not-detected" };
      return { ok: true, x: p.x, y: p.y, z: Number.isFinite(p.z) ? p.z ?? null : null, conf: 1, t: faceIn.t, world: null };
    };
    // Reason precedence when no source is usable: the most informative one.
    const RANK: Status[] = ["too-small", "not-attached", "low-confidence", "stale", "not-detected", "not-running"];

    for (const d of SCHEMA) {
      if (d.kind !== "detected") continue;
      const side = d.side === "midline" ? null : d.side;
      let chosen: (Reading & { ok: true }) | null = null, chosenSrc: SourceRef | null = null;
      const reasons: Status[] = [];
      const alts: Observation["alternatives"] = [];
      for (const s of d.sources!) {
        const r = read(s, side);
        if (r.ok) {
          if (!chosen) { chosen = r; chosenSrc = s; }
          else alts.push({ source: s.model, x: r.x, y: r.y, t: r.t, distPx: Math.hypot((r.x - chosen.x) * input.frameW, (r.y - chosen.y) * input.frameH) });
        } else reasons.push(r.status);
      }
      if (chosen && chosenSrc) {
        points.set(d.id, { id: d.id, kind: "detected", t: chosen.t, source: chosenSrc.model, sourceIndex: chosenSrc.index, correspondence: chosenSrc.correspondence, coord: "image-norm",
          x: chosen.x, y: chosen.y, zRelative: chosen.z, world: chosenSrc.model === "mp-pose" ? chosen.world : null, status: "observed", confidence: chosen.conf, available: true, ...(alts.length ? { alternatives: alts } : {}) });
      } else {
        const status = RANK.find((r) => reasons.includes(r)) ?? "not-detected";
        points.set(d.id, { id: d.id, kind: "detected", t: null, source: null, coord: "image-norm", x: null, y: null, status, confidence: null, available: false });
      }
    }

    // ---- derived and estimated, in dependency order ---------------------------------------------------------
    const computed = (d: PointDef): Observation => {
      let ins = d.from!.map((id) => points.get(id) ?? compute(SCHEMA_BY_ID.get(id)!));
      // Prefer ONE model's readings when a single model can supply every input (e.g. the palm centre from the hand
      // model's own wrist and knuckles, not the pose wrist from another moment).
      for (const m of ["mp-hand", "mp-face"] as const) {
        const alt = ins.map((p) => (p.source === m ? p : p.alternatives?.find((a) => a.source === m)));
        if (ins.some((p) => p.source === m) && alt.every(Boolean)) {
          ins = alt.map((a, i) => (a === ins[i] ? ins[i]! : { ...ins[i]!, source: m, x: a!.x, y: a!.y, t: a!.t, world: null, available: true }));
          break;
        }
      }
      const base = { id: d.id, kind: d.kind, coord: "image-norm" as const, source: d.kind === "derived" ? ("derived" as const) : ("estimated" as const) };
      if (ins.some((p) => !p.available)) return { ...base, t: null, x: null, y: null, status: "inputs-unavailable", confidence: null, available: false };
      const ts = ins.map((p) => p.t!);
      if (Math.max(...ts) - Math.min(...ts) > o.syncTolMs) return { ...base, t: null, x: null, y: null, status: "inputs-not-synchronised", confidence: null, available: false };
      const xy = rule(d.id, ins.map((p) => ({ x: p.x!, y: p.y! })));
      const allWorld = ins.every((p) => p.world);
      const w = allWorld ? rule(d.id, ins.map((p) => p.world!)) : null;
      return { ...base, t: Math.max(...ts), x: xy.x, y: xy.y, world: w && Number.isFinite(w.z) ? { x: w.x, y: w.y, z: w.z! } : null, status: "observed", confidence: Math.min(...ins.map((p) => p.confidence ?? 0)), available: true };
    };
    const compute = (d: PointDef): Observation => { const ex = points.get(d.id); if (ex) return ex; const ob = computed(d); points.set(d.id, ob); return ob; };
    for (const d of SCHEMA) if (d.kind !== "detected") compute(d);

    // ---- live counts -----------------------------------------------------------------------------------------
    const counts: LiveCounts = { detected: 0, derived: 0, estimated: 0, byModel: { "mp-pose": 0, "mp-hand": 0, "mp-face": 0 }, beyondPose: 0 };
    for (const ob of points.values()) {
      if (!ob.available) continue;
      counts[ob.kind]++;
      if (ob.kind === "detected" && ob.source && ob.source !== "derived" && ob.source !== "estimated") {
        counts.byModel[ob.source]++;
        if (!SCHEMA_BY_ID.get(ob.id)!.sources!.some((s) => s.model === "mp-pose")) counts.beyondPose++;
      }
    }
    return { t, points, hands: attach, face, counts };
  }
}

type V = { x: number; y: number; z?: number };
const lerp = (a: V, b: V, f: number): V => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z !== undefined && b.z !== undefined ? a.z + (b.z - a.z) * f : undefined });
const mean = (ps: V[]): V => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length, z: ps.every((p) => p.z !== undefined) ? ps.reduce((s, p) => s + p.z!, 0) / ps.length : undefined });
const SPINE_F: Record<string, number> = { s1_level_est: 0, l3_level_est: 0.22, t12_level_est: 0.42, t8_level_est: 0.62, t4_level_est: 0.82, c7_level_est: 1.06 };
const COM_W = [0.5, 0.08, 0.1, 0.1, 0.05, 0.05, 0.03, 0.03, 0.03, 0.03];
/** The geometric rule of a derived / estimated point (affine: valid in image-norm and in pose-world-m alike). */
export function rule(id: string, p: V[]): V {
  const name = id.split(".")[1]!;
  if (name in SPINE_F) return lerp(p[0]!, p[1]!, SPINE_F[name]!);
  if (name === "jugular_notch_est") return lerp(p[0]!, p[1]!, 0.04);
  if (name === "xiphoid_level_est") return lerp(p[0]!, p[1]!, 0.3);
  if (name === "vertex_est") return lerp(p[1]!, p[0]!, 2);
  if (name.endsWith("_asis_est")) return lerp(p[0]!, p[1]!, 0.12);
  if (name.endsWith("_iliac_crest_est")) return lerp(p[0]!, p[1]!, 0.2);
  if (name.endsWith("_glenohumeral_est")) return lerp(p[0]!, p[1]!, 0.05);
  if (name === "centre_of_mass_est") {
    const s = COM_W.reduce((a, b) => a + b, 0);
    return { x: p.reduce((a, q, i) => a + q.x * COM_W[i]!, 0) / s, y: p.reduce((a, q, i) => a + q.y * COM_W[i]!, 0) / s, z: p.every((q) => q.z !== undefined) ? p.reduce((a, q, i) => a + q.z! * COM_W[i]!, 0) / s : undefined };
  }
  return mean(p);
}
