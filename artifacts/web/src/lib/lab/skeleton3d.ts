/**
 * Movement Lab: interactive ESTIMATED 3D skeleton from MediaPipe's world landmarks (metres, hip-centred; the model's
 * own estimate, not a measured reconstruction). Orthographic projection with yaw / pitch the user drags; a floor grid
 * at the lowest foot point. Unobserved joints and their segments are not drawn.
 */
import { SEGMENTS } from "./draw.ts";

export interface View3D { yaw: number; pitch: number; zoom: number }
export const DEFAULT_VIEW3D: View3D = { yaw: -0.6, pitch: 0.25, zoom: 1 };
/** P7.11: camera-relative presets (the model's world frame: x = image right, y down, z away from the camera). */
export const VIEW_PRESETS: Record<"front" | "side" | "top" | "oblique", View3D> = { front: { yaw: 0, pitch: 0, zoom: 1 }, side: { yaw: Math.PI / 2, pitch: 0, zoom: 1 }, top: { yaw: 0, pitch: 1.2, zoom: 1 }, oblique: DEFAULT_VIEW3D };
/** Smooth rotation state: eases toward a preset target and keeps a decaying spin after a drag. */
export interface Motion3D { target: View3D | null; vyaw: number }
/** Advance the view by one frame (dtMs): ease 20%/frame toward the target, or apply inertia (decays ~8%/frame). */
export function stepView(v: View3D, m: Motion3D, dtMs = 16): View3D {
  const f = Math.min(1, dtMs / 16);
  if (m.target) {
    const t = m.target, a = 1 - Math.pow(0.8, f);
    let dy = t.yaw - v.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    const nv = { yaw: v.yaw + dy * a, pitch: v.pitch + (t.pitch - v.pitch) * a, zoom: v.zoom + (t.zoom - v.zoom) * a };
    if (Math.abs(dy) < 0.002 && Math.abs(t.pitch - v.pitch) < 0.002) m.target = null;
    return nv;
  }
  if (Math.abs(m.vyaw) > 0.0005) { const nv = { ...v, yaw: v.yaw + m.vyaw * f }; m.vyaw *= Math.pow(0.92, f); return nv; }
  return v;
}

/** World point -> screen (x right, y down), rotated by yaw (about vertical) then pitch. Exported for tests. */
export function project(p: number[], v: View3D, scale: number, cx: number, cy: number): { x: number; y: number; depth: number } {
  const [x, y, z] = [p[0]!, p[1]!, p[2]!];
  const cyw = Math.cos(v.yaw), syw = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
  const x1 = x * cyw - z * syw, z1 = x * syw + z * cyw;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  return { x: cx + x1 * scale * v.zoom, y: cy + y2 * scale * v.zoom, depth: z2 };
}

/** Pose-world derived / estimated points (Phase 6) drawn in 3D in their own style. */
export interface Extra3D { x: number; y: number; z: number; kind: "derived" | "estimated"; id: string }

export function draw3d(canvas: HTMLCanvasElement, wld: number[][] | null, vis: number[] | null, v: View3D, extras: readonly Extra3D[] = []): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#132433"); bg.addColorStop(1, "#0a141c");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w, h) * 0.42, cx = w / 2, cy = h * 0.48;
  // Floor grid at the lowest observed foot (world y points down), fading with distance.
  const feet = [27, 28, 29, 30, 31, 32].filter((i) => wld?.[i] && (vis?.[i] ?? 1) >= 0.5).map((i) => wld![i]![1]!);
  const floor = feet.length ? Math.max(...feet) : 0.9;
  ctx.lineWidth = dpr;
  for (let k = -5; k <= 5; k++) {
    ctx.strokeStyle = `rgba(255,255,255,${k === 0 ? 0.22 : 0.09})`;
    const a = project([k * 0.2, floor, -1], v, scale, cx, cy), b = project([k * 0.2, floor, 1], v, scale, cx, cy);
    const c = project([-1, floor, k * 0.2], v, scale, cx, cy), d = project([1, floor, k * 0.2], v, scale, cx, cy);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
  }
  // Orientation gizmo: model x (red), up (green), toward camera (blue).
  const g0 = { x: 34 * dpr, y: h - 40 * dpr }, gl = 18 * dpr;
  for (const [vec, col] of [[[1, 0, 0], "#ef4444"], [[0, -1, 0], "#22c55e"], [[0, 0, -1], "#60a5fa"]] as const) {
    const p = project(vec as unknown as number[], v, gl, g0.x, g0.y);
    ctx.strokeStyle = col; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(g0.x, g0.y); ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.font = `${11 * dpr}px system-ui, sans-serif`;
  ctx.fillText("Estimated 3D (pose model's estimate, not measured) · drag to rotate · scroll to zoom", 60 * dpr, h - 10 * dpr);
  if (!wld) { ctx.fillText("No 3D estimate for this frame", 10 * dpr, 20 * dpr); return; }
  const seen = (i: number) => !!wld[i] && (vis?.[i] ?? 1) >= 0.5;
  // Floor shadow of the body (vertical projection), so lean and stance read in any rotation.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  for (const i of [11, 12, 23, 24, 27, 28, 29, 30, 31, 32]) { if (!seen(i)) continue; const p = project([wld[i]![0]!, floor, wld[i]![2]!], v, scale, cx, cy); ctx.beginPath(); ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2); ctx.fill(); }
  const segs = SEGMENTS.filter(([a, b]) => seen(a) && seen(b)).map(([a, b]) => ({ a: project(wld[a]!, v, scale, cx, cy), b: project(wld[b]!, v, scale, cx, cy), left: [11, 13, 15, 23, 25, 27, 29, 31].includes(a) && [11, 13, 15, 23, 25, 27, 29, 31].includes(b) }));
  segs.sort((s, t) => (t.a.depth + t.b.depth) - (s.a.depth + s.b.depth)); // far first
  const depths = segs.flatMap((s) => [s.a.depth, s.b.depth]);
  const dMin = Math.min(...depths, 0), dMax = Math.max(...depths, 0.001);
  const shade = (dep: number) => 0.45 + 0.55 * (1 - (dep - dMin) / Math.max(1e-6, dMax - dMin)); // near = brighter
  ctx.lineCap = "round";
  for (const s of segs) {
    const k = shade((s.a.depth + s.b.depth) / 2);
    ctx.globalAlpha = k; ctx.lineWidth = (2.5 + 3 * k) * dpr; ctx.strokeStyle = s.left ? "#5fb0ff" : "#ff9e5e";
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.fillStyle = "#fff";
  for (let i = 0; i < wld.length; i++) { if ((i > 0 && i < 11) || !seen(i)) continue; const p = project(wld[i]!, v, scale, cx, cy); ctx.beginPath(); ctx.arc(p.x, p.y, (2.5 + 2 * shade(p.depth)) * dpr, 0, Math.PI * 2); ctx.fill(); }
  // Head: circle around the ears' midpoint, radius from the ear distance.
  if (seen(7) && seen(8)) {
    const m = [(wld[7]![0]! + wld[8]![0]!) / 2, (wld[7]![1]! + wld[8]![1]!) / 2, (wld[7]![2]! + wld[8]![2]!) / 2];
    const p = project(m, v, scale, cx, cy), r = Math.max(6 * dpr, Math.hypot(wld[7]![0]! - wld[8]![0]!, wld[7]![2]! - wld[8]![2]!) * 0.6 * scale * v.zoom);
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  }
  // Derived (amber rings) and estimated (pink dashed diamonds) pose-world points; spine levels joined by a dashed line.
  const spine = extras.filter((e) => /_level_est$/.test(e.id)).map((e) => project([e.x, e.y, e.z], v, scale, cx, cy));
  if (spine.length > 1) { ctx.strokeStyle = "#f472b6"; ctx.setLineDash([4 * dpr, 4 * dpr]); ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); spine.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.setLineDash([]); }
  for (const e of extras) {
    const p = project([e.x, e.y, e.z], v, scale, cx, cy);
    if (e.kind === "derived") { ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1.6 * dpr; ctx.beginPath(); ctx.arc(p.x, p.y, 4 * dpr, 0, Math.PI * 2); ctx.stroke(); }
    else { const r = 4.5 * dpr; ctx.strokeStyle = "#f472b6"; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y); ctx.closePath(); ctx.stroke(); }
  }
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText(extras.length ? "blue = left · orange = right · ring = derived · diamond = estimated" : "blue = left · orange = right", 10 * dpr, 20 * dpr);
}
