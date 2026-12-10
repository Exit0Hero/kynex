/**
 * Movement Lab: interactive ESTIMATED 3D skeleton from MediaPipe's world landmarks (metres, hip-centred; the model's
 * own estimate, not a measured reconstruction). Orthographic projection with yaw / pitch the user drags; a floor grid
 * at the lowest foot point. Unobserved joints and their segments are not drawn.
 */
import { SEGMENTS } from "./draw.ts";

export interface View3D { yaw: number; pitch: number; zoom: number }
export const DEFAULT_VIEW3D: View3D = { yaw: -0.6, pitch: 0.25, zoom: 1 };

/** World point -> screen (x right, y down), rotated by yaw (about vertical) then pitch. Exported for tests. */
export function project(p: number[], v: View3D, scale: number, cx: number, cy: number): { x: number; y: number; depth: number } {
  const [x, y, z] = [p[0]!, p[1]!, p[2]!];
  const cyw = Math.cos(v.yaw), syw = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
  const x1 = x * cyw - z * syw, z1 = x * syw + z * cyw;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  return { x: cx + x1 * scale * v.zoom, y: cy + y2 * scale * v.zoom, depth: z2 };
}

export function draw3d(canvas: HTMLCanvasElement, wld: number[][] | null, vis: number[] | null, v: View3D): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#0e1a24"; ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w, h) * 0.42, cx = w / 2, cy = h * 0.48;
  // Floor grid at the lowest observed foot (world y points down).
  const feet = [27, 28, 29, 30, 31, 32].filter((i) => wld?.[i] && (vis?.[i] ?? 1) >= 0.5).map((i) => wld![i]![1]!);
  const floor = feet.length ? Math.max(...feet) : 0.9;
  ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = dpr;
  for (let k = -5; k <= 5; k++) {
    const a = project([k * 0.2, floor, -1], v, scale, cx, cy), b = project([k * 0.2, floor, 1], v, scale, cx, cy);
    const c = project([-1, floor, k * 0.2], v, scale, cx, cy), d = project([1, floor, k * 0.2], v, scale, cx, cy);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.font = `${11 * dpr}px system-ui, sans-serif`;
  ctx.fillText("Estimated 3D (pose model's estimate, not measured) · drag to rotate", 10 * dpr, h - 10 * dpr);
  if (!wld) { ctx.fillText("No 3D estimate for this frame", 10 * dpr, 20 * dpr); return; }
  const seen = (i: number) => !!wld[i] && (vis?.[i] ?? 1) >= 0.5;
  const segs = SEGMENTS.filter(([a, b]) => seen(a) && seen(b)).map(([a, b]) => ({ a: project(wld[a]!, v, scale, cx, cy), b: project(wld[b]!, v, scale, cx, cy), left: [11, 13, 15, 23, 25, 27, 29, 31].includes(a) && [11, 13, 15, 23, 25, 27, 29, 31].includes(b) }));
  segs.sort((s, t) => (t.a.depth + t.b.depth) - (s.a.depth + s.b.depth)); // far first
  ctx.lineCap = "round"; ctx.lineWidth = 4 * dpr;
  for (const s of segs) { ctx.strokeStyle = s.left ? "#5fb0ff" : "#ff9e5e"; ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke(); }
  ctx.fillStyle = "#fff";
  for (let i = 0; i < wld.length; i++) { if ((i > 0 && i < 11) || !seen(i)) continue; const p = project(wld[i]!, v, scale, cx, cy); ctx.beginPath(); ctx.arc(p.x, p.y, 3.5 * dpr, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillText("blue = left · orange = right", 10 * dpr, 20 * dpr);
}
