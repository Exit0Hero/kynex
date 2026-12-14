/**
 * Phase 6 (P6.4-P6.7): regional movement PROXIES from the anatomy graph. Same contract as Phase 4's proxies
 * (anatomy.ts): every value names its source and coordinate system, says whether the current view can observe it, and
 * is null (with a reason) when its points are not available. These are movement observations for comparison within a
 * session: not grip strength or force, not plantar pressure or centre of pressure, not vertebral or clinical ranges of
 * motion, and not validated.
 */
import type { PoseFrame } from "../types.ts";
import type { FaceInput, GraphSnapshot, HandDetection, Observation, Pt } from "./graph.ts";

export type RegionGroup = "hand" | "foot" | "head" | "trunk";
export type RegionalSource = "hand-model-3d" | "hand-model-2d" | "image-2d" | "estimated-3d" | "face-model" | "cross-model";
export interface RegionalProxy {
  group: RegionGroup;
  name: string;
  value: number | null;
  unit: "deg" | "ratio" | "mm-free";
  source: RegionalSource;
  observable: boolean;
  reason?: string;
}
type V3 = { x: number; y: number; z: number };
const fin = (p: Pt | V3 | undefined | null): p is V3 => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) });
const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const angle = (a: V3, b: V3) => { const d = len(a) * len(b); return d > 0 ? (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / d))) * 180) / Math.PI : null; };
const deg = (r: number) => (r * 180) / Math.PI;
const wrap = (a: number) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };

export interface RegionalContext {
  snapshot: GraphSnapshot;
  pose: PoseFrame | null;
  /** The attached hand detections by side (with their hand-world points), from the same update. */
  hands: Partial<Record<"left" | "right", HandDetection>>;
  face: FaceInput | null;
  view: { view: string; rollDeg?: number | null } | null;
  aspect: number;
}

/** Image-plane vector between two graph points, aspect-corrected (z = 0: no depth is invented). */
const img = (s: GraphSnapshot, a: string, b: string, ax: number): V3 | null => {
  const p = s.points.get(a), q = s.points.get(b);
  return p?.available && q?.available ? { x: (q.x! - p.x!) * ax, y: q.y! - p.y!, z: 0 } : null;
};
const avail = (s: GraphSnapshot, ...ids: string[]) => ids.every((id) => s.points.get(id)?.available);
const why = (s: GraphSnapshot, ...ids: string[]) => { const o = ids.map((id) => s.points.get(id)).find((p) => !p?.available) as Observation | undefined; return o ? `${o.id}: ${o.status}` : "not observed"; };

const FINGERS: [string, number[]][] = [["index", [5, 6, 7, 8]], ["middle", [9, 10, 11, 12]], ["ring", [13, 14, 15, 16]], ["pinky", [17, 18, 19, 20]]];

export function handProxies(ctx: RegionalContext): RegionalProxy[] {
  const out: RegionalProxy[] = [];
  const s = ctx.snapshot;
  for (const side of ["left", "right"] as const) {
    const h = ctx.hands[side];
    const ids = [`body.${side}_wrist`, `hand.${side}_index_mcp`, `hand.${side}_pinky_mcp`, `hand.${side}_middle_mcp`];
    const okHand = !!h && avail(s, ...ids.slice(1));
    const reason = okHand ? undefined : !h ? "hand not tracked (hand mode off, not detected, or not attached to this person)" : why(s, ...ids.slice(1));
    const add = (name: string, unit: RegionalProxy["unit"], source: RegionalSource, fn: () => number | null) =>
      out.push(okHand ? { group: "hand", name: `${side} ${name}`, value: fn(), unit, source, observable: true } : { group: "hand", name: `${side} ${name}`, value: null, unit, source, observable: false, reason: reason! });
    // 3D in the hand model's own frame when it provides one, otherwise its 2D image points (aspect-corrected).
    const W = h?.world && h.world.every(fin) ? (h.world as V3[]) : null;
    const P = h ? h.image.map((p) => ({ x: p.x * ctx.aspect, y: p.y, z: 0 })) : [];
    const pts = W ?? P;
    const src: RegionalSource = W ? "hand-model-3d" : "hand-model-2d";
    const palmW = () => len(sub(pts[5]!, pts[17]!)), palmL = () => len(sub(pts[9]!, pts[0]!));
    for (const [f, [m, p, d, tip]] of FINGERS) {
      add(`${f} finger flexion (MCP+PIP+DIP)`, "deg", src, () => {
        const a = angle(sub(pts[0]!, pts[m!]!), sub(pts[p!]!, pts[m!]!)), b = angle(sub(pts[m!]!, pts[p!]!), sub(pts[d!]!, pts[p!]!)), c = angle(sub(pts[p!]!, pts[d!]!), sub(pts[tip!]!, pts[d!]!));
        return a === null || b === null || c === null ? null : 540 - a - b - c;
      });
      add(`${f} finger extension ratio`, "ratio", src, () => {
        const chain = len(sub(pts[p!]!, pts[m!]!)) + len(sub(pts[d!]!, pts[p!]!)) + len(sub(pts[tip!]!, pts[d!]!));
        return chain > 0 ? len(sub(pts[tip!]!, pts[m!]!)) / chain : null;
      });
    }
    add("thumb flexion (MCP+IP)", "deg", src, () => { const a = angle(sub(pts[1]!, pts[2]!), sub(pts[3]!, pts[2]!)), b = angle(sub(pts[2]!, pts[3]!), sub(pts[4]!, pts[3]!)); return a === null || b === null ? null : 360 - a - b; });
    add("thumb opposition (tip to little-finger knuckle, palm widths)", "ratio", src, () => (palmW() > 0 ? len(sub(pts[4]!, pts[17]!)) / palmW() : null));
    add("thumb-index distance (tips, palm widths)", "ratio", src, () => (palmW() > 0 ? len(sub(pts[4]!, pts[8]!)) / palmW() : null));
    add("hand opening (fingertips to wrist, palm lengths)", "ratio", src, () => (palmL() > 0 ? [8, 12, 16, 20].reduce((a, i) => a + len(sub(pts[i]!, pts[0]!)), 0) / 4 / palmL() : null));
    add("finger spread (index vs little finger)", "deg", src, () => angle(sub(pts[8]!, pts[5]!), sub(pts[20]!, pts[17]!)));
    add("grip-posture proxy (finger closure 0-1, NOT force)", "ratio", src, () => {
      // 1 - mean extension ratio of the four fingers: posture only; says nothing about grip strength.
      const r = FINGERS.map(([, [m, p, d, tip]]) => { const c = len(sub(pts[p!]!, pts[m!]!)) + len(sub(pts[d!]!, pts[p!]!)) + len(sub(pts[tip!]!, pts[d!]!)); return c > 0 ? len(sub(pts[tip!]!, pts[m!]!)) / c : NaN; });
      const m = r.reduce((a, b) => a + b, 0) / r.length;
      return Number.isFinite(m) ? Math.max(0, Math.min(1, (1 - m) / 0.6)) : null;
    });
    // Unsigned on purpose: 0 = palm plane faces the camera (palm OR back of hand), 90 = edge-on.
    if (W) add("palm plane vs camera (0 facing, 90 edge-on)", "deg", "hand-model-3d", () => {
      const a = angle(cross(sub(W[5]!, W[0]!), sub(W[17]!, W[0]!)), { x: 0, y: 0, z: 1 });
      return a === null ? null : Math.min(a, 180 - a);
    });
    else out.push({ group: "hand", name: `${side} palm plane vs camera (0 facing, 90 edge-on)`, value: null, unit: "deg", source: "hand-model-3d", observable: false, reason: okHand ? "hand model gave no 3D points" : reason! });
    // Wrist bend: forearm (pose) vs hand axis (hand model) in the picture plane; mixes flexion and deviation by view.
    const fore = img(s, `body.${side}_elbow`, `body.${side}_wrist`, ctx.aspect);
    add("wrist bend proxy (forearm vs hand axis, 2D)", "deg", "cross-model", () => {
      if (!fore || !h) return null;
      const hand = { x: (h.image[9]!.x - h.image[0]!.x) * ctx.aspect, y: h.image[9]!.y - h.image[0]!.y, z: 0 };
      const a = deg(Math.atan2(hand.y, hand.x) - Math.atan2(fore.y, fore.x));
      return wrap(a);
    });
  }
  // Relative orientation of the two hands (picture plane).
  const l = ctx.hands.left, r = ctx.hands.right;
  const both = l && r && avail(s, "hand.left_middle_mcp", "hand.right_middle_mcp");
  out.push({ group: "hand", name: "hands relative orientation (2D axes)", value: both ? wrap(deg(Math.atan2(r!.image[9]!.y - r!.image[0]!.y, (r!.image[9]!.x - r!.image[0]!.x) * ctx.aspect) - Math.atan2(l!.image[9]!.y - l!.image[0]!.y, (l!.image[9]!.x - l!.image[0]!.x) * ctx.aspect))) : null,
    unit: "deg", source: "hand-model-2d", observable: !!both, ...(both ? {} : { reason: "both hands must be tracked" }) });
  return out;
}

export function footProxies(ctx: RegionalContext, minFootPx = 15, frameW = 1, frameH = 1): RegionalProxy[] {
  const s = ctx.snapshot, v = ctx.view?.view ?? "uncertain", roll = ctx.view?.rollDeg ?? 0;
  const front = v === "front", side = v === "side", diag = v === "diagonal";
  const out: RegionalProxy[] = [];
  const footPx = (sd: string) => { const h = s.points.get(`body.${sd}_heel`), t = s.points.get(`body.${sd}_foot_index`); return h?.available && t?.available ? Math.hypot((h.x! - t.x!) * frameW, (h.y! - t.y!) * frameH) : 0; };
  const add = (name: string, ids: string[], unit: RegionalProxy["unit"], source: RegionalSource, observable: boolean, viewWhy: string, fn: () => number | null, feet: string[] = []) => {
    if (!avail(s, ...ids)) return out.push({ group: "foot", name, value: null, unit, source, observable, reason: why(s, ...ids) });
    const small = feet.find((f) => footPx(f) < minFootPx);
    if (small) return out.push({ group: "foot", name, value: null, unit, source, observable: false, reason: `${small} foot too small in the image (< ${minFootPx} px)` });
    return out.push({ group: "foot", name, value: observable ? fn() : null, unit, source, observable, ...(observable ? {} : { reason: viewWhy }) });
  };
  for (const sd of ["left", "right"] as const) {
    add(`${sd} foot pitch / heel elevation proxy (2D)`, [`body.${sd}_heel`, `body.${sd}_foot_index`], "deg", "image-2d", side || diag, "heel rise is seen from the side", () => {
      const h = s.points.get(`body.${sd}_heel`)!, t = s.points.get(`body.${sd}_foot_index`)!;
      // Angle of the heel->toe line below horizontal (heel above toe => positive), folded to the foot's direction, roll-corrected.
      const a = deg(Math.atan2(t.y! - h.y!, Math.abs((t.x! - h.x!) * ctx.aspect)));
      return a + (t.x! >= h.x! ? roll : -roll);
    }, [sd]);
    add(`${sd} foot progression angle proxy (3D)`, [`body.${sd}_heel`, `body.${sd}_foot_index`, "body.left_hip", "body.right_hip"], "deg", "estimated-3d", front || diag, "needs a front or diagonal view", () => {
      const h = s.points.get(`body.${sd}_heel`)!.world, t = s.points.get(`body.${sd}_foot_index`)!.world, lh = s.points.get("body.left_hip")!.world, rh = s.points.get("body.right_hip")!.world;
      if (!h || !t || !lh || !rh) return null;
      // Foot heading vs the pelvis' forward direction, both on the model's horizontal (x-z) plane; + = toes out.
      // Headings measured from "toward the camera" (-z), positive toward +x. The pelvis faces perpendicular to the
      // left-minus-right hip line: (h.z, -h.x).
      const foot = deg(Math.atan2(t.x - h.x, -(t.z - h.z))), hipLine = { x: lh.x - rh.x, z: lh.z - rh.z };
      const fwd = deg(Math.atan2(hipLine.z, hipLine.x));
      const a = wrap(foot - fwd);
      return sd === "left" ? a : -a;
    }, [sd]);
  }
  add("stance width (ankles, hip widths, 2D)", ["body.left_ankle", "body.right_ankle", "body.left_hip", "body.right_hip"], "ratio", "image-2d", front, "needs a front view", () => {
    const a = img(s, "body.left_ankle", "body.right_ankle", ctx.aspect)!, hp = img(s, "body.left_hip", "body.right_hip", ctx.aspect)!;
    return len(hp) > 0 ? len(a) / len(hp) : null;
  });
  add("foot height difference (heels, leg lengths, 2D)", ["body.left_heel", "body.right_heel", "body.left_hip", "body.left_ankle"], "ratio", "image-2d", front || side || diag, "", () => {
    const leg = img(s, "body.left_hip", "body.left_ankle", ctx.aspect)!;
    return len(leg) > 0 ? (s.points.get("body.right_heel")!.y! - s.points.get("body.left_heel")!.y!) / len(leg) : null;
  }, ["left", "right"]);
  add("centre-of-mass estimate over base of support (2D, foot lengths; NOT centre of pressure)", ["trunk.centre_of_mass_est", "foot.base_of_support_centre", "body.left_heel", "body.left_foot_index"], "ratio", "image-2d", front || side, "needs a front or side view", () => {
    const c = s.points.get("trunk.centre_of_mass_est")!, b = s.points.get("foot.base_of_support_centre")!, fl = img(s, "body.left_heel", "body.left_foot_index", ctx.aspect)!;
    return len(fl) > 0 ? ((c.x! - b.x!) * ctx.aspect) / len(fl) : null;
  }, ["left", "right"]);
  return out;
}

/** Yaw / pitch / roll (deg) of the face model's facial transformation matrix (column-major 4x4), camera-relative. */
export function headAngles(m: number[] | null): { yaw: number; pitch: number; roll: number } | null {
  if (!m || m.length < 16 || !m.every(Number.isFinite)) return null;
  const r = (i: number, j: number) => m[j * 4 + i]!; // row i, column j
  // R = Ry(yaw) Rx(pitch) Rz(roll) decomposition: rotation about the camera's vertical, horizontal and viewing axes.
  return { yaw: deg(Math.atan2(r(0, 2), r(2, 2))), pitch: deg(Math.asin(Math.max(-1, Math.min(1, -r(1, 2))))), roll: deg(Math.atan2(r(1, 0), r(1, 1))) };
}

export function headProxies(ctx: RegionalContext): RegionalProxy[] {
  const s = ctx.snapshot, v = ctx.view?.view ?? "uncertain", roll = ctx.view?.rollDeg ?? 0;
  const front = v === "front", side = v === "side", diag = v === "diagonal";
  const out: RegionalProxy[] = [];
  const faceOk = !!ctx.face?.image && avail(s, "face.chin", "face.forehead");
  const fr = faceOk ? undefined : ctx.face ? why(s, "face.chin", "face.forehead") : "head mode off (face model not running)";
  const ang = faceOk ? headAngles(ctx.face!.matrix) : null;
  for (const [k, n] of [["yaw", "head yaw (face model, camera-relative)"], ["pitch", "head pitch (face model, camera-relative)"], ["roll", "head roll (face model, camera-relative)"]] as const)
    out.push({ group: "head", name: n, value: ang ? ang[k] : null, unit: "deg", source: "face-model", observable: !!ang, ...(ang ? {} : { reason: fr ?? "face model gave no orientation" }) });
  // Roll from the eye line (2D), camera roll compensated: available from the pose model alone.
  const eyes = img(s, "face.right_eye", "face.left_eye", ctx.aspect);
  out.push({ group: "head", name: "head tilt from eye line (2D, camera roll corrected)", value: eyes && front ? wrap(deg(Math.atan2(eyes.y, eyes.x)) + roll) : null, unit: "deg", source: "image-2d", observable: !!eyes && front, ...(eyes && front ? {} : { reason: !eyes ? why(s, "face.right_eye", "face.left_eye") : "needs a front view" }) });
  const sh = img(s, "body.right_shoulder", "body.left_shoulder", ctx.aspect);
  out.push({ group: "head", name: "head tilt relative to shoulders (2D)", value: eyes && sh && front ? wrap(deg(Math.atan2(eyes.y, eyes.x)) - deg(Math.atan2(sh.y, sh.x))) : null, unit: "deg", source: "image-2d", observable: !!(eyes && sh) && front, ...(eyes && sh && front ? {} : { reason: !(eyes && sh) ? "eyes or shoulders not observed" : "needs a front view" }) });
  // Head yaw relative to the trunk: yaw of the face outline (face model's ear-side contour points, x and relative
  // depth) minus yaw of the shoulder line (pose model world); same axis convention for both, so the DIFFERENCE of two
  // camera-relative angles is meaningful. The two models' coordinates are never combined.
  const L = s.points.get("body.left_shoulder")?.world, R = s.points.get("body.right_shoulder")?.world;
  const shYaw = L && R ? deg(Math.atan2(-(L.z - R.z), L.x - R.x)) : null;
  const fl = faceOk ? ctx.face!.image![454] : null, frc = faceOk ? ctx.face!.image![234] : null;
  const faceYaw = fl && frc && Number.isFinite(fl.z) && Number.isFinite(frc.z) ? deg(Math.atan2(-(fl.z! - frc.z!), fl.x - frc.x)) : null;
  out.push({ group: "head", name: "head yaw from face outline (face model depth)", value: faceYaw, unit: "deg", source: "face-model", observable: faceYaw !== null, ...(faceYaw !== null ? {} : { reason: fr ?? "no face depth" }) });
  out.push({ group: "head", name: "head rotation relative to trunk (cross-model)", value: faceYaw !== null && shYaw !== null ? wrap(faceYaw - shYaw) : null, unit: "deg", source: "cross-model", observable: faceYaw !== null && shYaw !== null && (front || diag), ...(faceYaw !== null && shYaw !== null ? {} : { reason: faceYaw === null ? fr ?? "no face orientation" : "shoulders not observed" }) });
  const hc = s.points.get("head.head_centre"), ms = s.points.get("trunk.mid_shoulder"), sw = sh ? len(sh) : 0;
  out.push({ group: "head", name: "lateral head offset over shoulders (2D, shoulder widths)", value: hc?.available && ms?.available && sw > 0 && front ? ((hc.x! - ms.x!) * ctx.aspect) / sw : null, unit: "ratio", source: "image-2d", observable: front && !!hc?.available && !!ms?.available, ...(front ? {} : { reason: "needs a front view" }) });
  const ear = (sd: string) => s.points.get(`body.${sd}_ear`), shp = (sd: string) => s.points.get(`body.${sd}_shoulder`);
  const near = [0, 1].map((i) => (i ? "right" : "left")).find((sd) => ear(sd)?.available && shp(sd)?.available && (ear(sd)!.confidence ?? 0) >= 0.5);
  const torso = img(s, "trunk.mid_shoulder", "pelvis.mid_hip", ctx.aspect);
  out.push({ group: "head", name: "ear-over-shoulder offset (2D side view, torso lengths)", value: near && torso && (side || diag) ? (Math.abs(ear(near)!.x! - shp(near)!.x!) * ctx.aspect) / len(torso) : null, unit: "ratio", source: "image-2d", observable: !!near && !!torso && (side || diag), ...(side || diag ? {} : { reason: "needs a side view" }) });
  return out;
}

export function trunkProxies(ctx: RegionalContext): RegionalProxy[] {
  const s = ctx.snapshot, v = ctx.view?.view ?? "uncertain", roll = ctx.view?.rollDeg ?? 0;
  const front = v === "front", diag = v === "diagonal";
  const out: RegionalProxy[] = [];
  const sh = img(s, "body.right_shoulder", "body.left_shoulder", ctx.aspect), hp = img(s, "body.right_hip", "body.left_hip", ctx.aspect);
  const fold = (a: number) => (a > 90 ? a - 180 : a < -90 ? a + 180 : a);
  out.push({ group: "trunk", name: "shoulder line tilt (2D, camera roll corrected)", value: sh && front ? fold(deg(Math.atan2(sh.y, sh.x))) + roll : null, unit: "deg", source: "image-2d", observable: !!sh && front, ...(sh && front ? {} : { reason: sh ? "needs a front view" : "shoulders not observed" }) });
  out.push({ group: "trunk", name: "shoulder height difference (L - R, shoulder widths, 2D)", value: sh && front && len(sh) > 0 ? -sh.y / len(sh) : null, unit: "ratio", source: "image-2d", observable: !!sh && front, ...(sh && front ? {} : { reason: "needs a front view" }) });
  out.push({ group: "trunk", name: "shoulder-girdle vs pelvis tilt (2D)", value: sh && hp && front ? fold(deg(Math.atan2(sh.y, sh.x)) - deg(Math.atan2(hp.y, hp.x))) : null, unit: "deg", source: "image-2d", observable: !!(sh && hp) && front, ...(sh && hp && front ? {} : { reason: "needs a front view with shoulders and hips" }) });
  const lh = s.points.get("body.left_hip")?.world, rh = s.points.get("body.right_hip")?.world;
  out.push({ group: "trunk", name: "pelvis rotation proxy (3D, hip line yaw)", value: lh && rh && (front || diag) ? wrap(deg(Math.atan2(-(lh.z - rh.z), lh.x - rh.x))) : null, unit: "deg", source: "estimated-3d", observable: !!(lh && rh) && (front || diag), ...(lh && rh && (front || diag) ? {} : { reason: "needs a front or diagonal view" }) });
  return out;
}
