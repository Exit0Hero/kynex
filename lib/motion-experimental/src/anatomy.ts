/**
 * Phase 4 (P4.4): connected anatomical PROXIES from one pose frame. Every value is labelled with its source
 * ("estimated-3d" = MediaPipe's model-estimated world landmarks, metres, NOT a measured 3D reconstruction; "image-2d" =
 * the picture plane, aspect-corrected), whether the current camera view can observe it, and why not. These are proxies
 * for movement comparison within a session, not clinical joint angles, not vertebral measures, and not validated.
 * A proxy whose joints are not observed is returned as unavailable (value null), never estimated from neighbours.
 */
import type { PoseFrame, Point3 } from "./types.ts";
import type { ViewEstimate } from "./view.ts";

export type ProxySource = "estimated-3d" | "image-2d";
export interface Proxy {
  name: string;
  value: number | null;
  unit: "deg" | "ratio";
  source: ProxySource;
  /** The current view can show this movement (e.g. frontal knee alignment needs a front view). */
  observable: boolean;
  reason?: string;
}
const VIS = 0.5;
const ok = (p: Point3 | undefined) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= VIS;
const sub = (a: Point3, b: Point3) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const angle3 = (a: Point3, b: Point3, c: Point3) => {
  const u = sub(a, b), v = sub(c, b);
  const d = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z);
  return d > 0 ? (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y + u.z * v.z) / d))) * 180) / Math.PI : null;
};
const mid = (a: Point3, b: Point3): Point3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1) });

export function anatomicalProxies(f: PoseFrame, view: Pick<ViewEstimate, "view" | "rollDeg"> | null): Proxy[] {
  const W = f.world, I = f.image, ax = f.aspect || 1;
  const seenAll = (ids: number[]) => ids.every((i) => ok(I[i]) && ok(W[i]));
  const v = view?.view ?? "uncertain";
  const front = v === "front", side = v === "side", diag = v === "diagonal";
  const out: Proxy[] = [];
  const add = (name: string, ids: number[], source: ProxySource, unit: Proxy["unit"], observable: boolean, why: string, fn: () => number | null) => {
    if (!seenAll(ids)) { out.push({ name, value: null, unit, source, observable, reason: "joints not observed" }); return; }
    out.push({ name, value: fn(), unit, source, observable, ...(observable ? {} : { reason: why }) });
  };
  // Lower limb (3D estimates; sagittal movements are best seen from the side, but the 3D estimate exists in any view).
  for (const [s, h, k, a, fi] of [["left", 23, 25, 27, 31], ["right", 24, 26, 28, 32]] as const) {
    add(`${s} knee flexion`, [h, k, a], "estimated-3d", "deg", side || diag || front, "", () => { const g = angle3(W[h]!, W[k]!, W[a]!); return g === null ? null : 180 - g; });
    add(`${s} hip flexion`, [s === "left" ? 11 : 12, h, k], "estimated-3d", "deg", side || diag, "hip flexion is depth in a front view", () => { const g = angle3(W[s === "left" ? 11 : 12]!, W[h]!, W[k]!); return g === null ? null : 180 - g; });
    add(`${s} ankle dorsiflexion proxy`, [k, a, fi], "estimated-3d", "deg", side, "needs a side view", () => { const g = angle3(W[k]!, W[a]!, W[fi]!); return g === null ? null : 90 - g + 0; });
    // Frontal knee alignment: knee's sideways offset from the hip->ankle line, per leg length, picture plane.
    add(`${s} knee alignment (frontal, 2D)`, [h, k, a], "image-2d", "ratio", front, "frontal alignment needs a front view", () => {
      const hx = I[h]!.x * ax, hy = I[h]!.y, kx = I[k]!.x * ax, ky = I[k]!.y, axx = I[a]!.x * ax, ay = I[a]!.y;
      const L = Math.hypot(axx - hx, ay - hy);
      return L > 0 ? ((kx - hx) * (ay - hy) - (ky - hy) * (axx - hx)) / (L * L) : null;
    });
  }
  // Upper limb.
  for (const [s, sh, el, wr] of [["left", 11, 13, 15], ["right", 12, 14, 16]] as const) {
    add(`${s} elbow flexion`, [sh, el, wr], "estimated-3d", "deg", true, "", () => { const g = angle3(W[sh]!, W[el]!, W[wr]!); return g === null ? null : 180 - g; });
    // Upper arm vs the trunk axis (shoulder midpoint -> hip midpoint), so narrower hips do not bias it.
    add(`${s} shoulder elevation proxy`, [11, 12, 23, 24, sh, el], "estimated-3d", "deg", true, "", () => {
      const down = sub(mid(W[23]!, W[24]!), mid(W[11]!, W[12]!)), arm = sub(W[el]!, W[sh]!);
      const d = Math.hypot(down.x, down.y, down.z) * Math.hypot(arm.x, arm.y, arm.z);
      return d > 0 ? (Math.acos(Math.max(-1, Math.min(1, (down.x * arm.x + down.y * arm.y + down.z * arm.z) / d))) * 180) / Math.PI : null;
    });
  }
  // Trunk and pelvis.
  add("trunk inclination (3D, from vertical)", [11, 12, 23, 24], "estimated-3d", "deg", true, "", () => {
    const s = mid(W[11]!, W[12]!), h = mid(W[23]!, W[24]!), d = sub(s, h);
    const n = Math.hypot(d.x, d.y, d.z);
    return n > 0 ? (Math.acos(Math.max(-1, Math.min(1, -d.y / n))) * 180) / Math.PI : null;
  });
  add("shoulder-pelvis rotation proxy (3D)", [11, 12, 23, 24], "estimated-3d", "deg", front || diag, "rotation about the vertical axis is poorly estimated side-on", () => {
    const yawOf = (a: Point3, b: Point3) => (Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI;
    let d = yawOf(W[11]!, W[12]!) - yawOf(W[23]!, W[24]!);
    while (d > 180) d -= 360; while (d < -180) d += 360;
    return d;
  });
  add("pelvic tilt proxy (frontal, 2D)", [23, 24], "image-2d", "deg", front, "needs a front view", () => {
    const r = view?.rollDeg ?? 0; // camera roll compensated when estimated
    // Tilt of the hip LINE (orientation, not direction): facing the camera the left hip is on the image's right, so
    // the left->right vector points backwards; fold to [-90, 90] (fixes -178 deg readings for a level pelvis).
    let a = (Math.atan2(I[24]!.y - I[23]!.y, (I[24]!.x - I[23]!.x) * ax) * 180) / Math.PI;
    if (a > 90) a -= 180; else if (a < -90) a += 180;
    return a + r;
  });
  add("lateral trunk shift (2D, torso lengths)", [11, 12, 23, 24], "image-2d", "ratio", front, "sideways shift needs a front view", () => {
    const s = mid(I[11]!, I[12]!), h = mid(I[23]!, I[24]!);
    const t = Math.hypot((s.x - h.x) * ax, s.y - h.y);
    return t > 0 ? ((s.x - h.x) * ax) / t : null;
  });
  add("cervical forward proxy (2D, nose vs shoulders)", [0, 11, 12, 23, 24], "image-2d", "ratio", side || diag, "forward head position needs a side view", () => {
    const s = mid(I[11]!, I[12]!), h = mid(I[23]!, I[24]!);
    const t = Math.hypot((s.x - h.x) * ax, s.y - h.y);
    return t > 0 ? Math.abs((I[0]!.x - s.x) * ax) / t : null;
  });
  // Bilateral asymmetry of paired 3D proxies (degrees, left - right); only when both sides are available.
  for (const j of ["knee flexion", "hip flexion", "elbow flexion"]) {
    const l = out.find((p) => p.name === `left ${j}`), r = out.find((p) => p.name === `right ${j}`);
    out.push({ name: `${j} asymmetry (L - R)`, value: l?.value != null && r?.value != null ? l.value - r.value : null, unit: "deg", source: "estimated-3d", observable: !!(l?.observable && r?.observable), ...(l?.value == null || r?.value == null ? { reason: "one side not observed" } : {}) });
  }
  return out;
}
