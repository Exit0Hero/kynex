/**
 * Movement Lab overlay: the skeleton and joint angles drawn over the video (live or playback), with user options.
 * Only OBSERVED joints are drawn as observed; suspect (guard-held) joints are drawn as hollow red markers when the
 * option is on, and unobserved joints not at all. Angles are drawn only where every joint of the angle is observed.
 */
export interface OverlayOptions {
  segments: boolean;
  joints: boolean;
  labels: boolean;
  /** Angle names to annotate (keys of ANGLES). */
  angles: string[];
  showSuspect: boolean;
  mirror: boolean;
  lineWidth: number;
  color: string;
}
export const DEFAULT_OVERLAY: OverlayOptions = { segments: true, joints: true, labels: false, angles: ["left knee", "right knee"], showSuspect: true, mirror: false, lineWidth: 3, color: "#33c48d" };

export const SEGMENTS: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [27, 29], [28, 30], [0, 11], [0, 12]];
/**
 * 2D overlay angles (picture plane, aspect-corrected): [a, vertex, b]. Shown in the SAME convention as the anatomical
 * proxies: knee / hip / elbow as flexion (180 - inner angle), shoulder as elevation and ankle as the inner angle,
 * suffixed "2D" because they are picture-plane values (the proxy table's knee/hip/elbow are estimated-3D).
 */
export const ANGLES: Record<string, [number, number, number]> = {
  "left knee": [23, 25, 27], "right knee": [24, 26, 28],
  "left hip": [11, 23, 25], "right hip": [12, 24, 26],
  "left elbow": [11, 13, 15], "right elbow": [12, 14, 16],
  "left shoulder": [23, 11, 13], "right shoulder": [24, 12, 14],
  "left ankle": [25, 27, 31], "right ankle": [26, 28, 32],
};
const NAMES: Record<number, string> = { 0: "nose", 11: "L shoulder", 12: "R shoulder", 13: "L elbow", 14: "R elbow", 15: "L wrist", 16: "R wrist", 23: "L hip", 24: "R hip", 25: "L knee", 26: "R knee", 27: "L ankle", 28: "R ankle" };
const VIS = 0.5;

/** 2D angle at the vertex (degrees), aspect-corrected; null when a joint is not observed. */
export function angle2d(img: number[][], [a, b, c]: [number, number, number], aspect: number): number | null {
  const P = [img[a], img[b], img[c]];
  if (P.some((p) => !p || !(p[2]! >= VIS))) return null;
  const ux = (P[0]![0]! - P[1]![0]!) * aspect, uy = P[0]![1]! - P[1]![1]!, vx = (P[2]![0]! - P[1]![0]!) * aspect, vy = P[2]![1]! - P[1]![1]!;
  const d = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  return d > 0 ? (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / d))) * 180) / Math.PI : null;
}

/** Draws into a canvas covering a video box (object-contain): vw x vh is the video's intrinsic size. */
export function drawOverlay(canvas: HTMLCanvasElement, vw: number, vh: number, img: number[][] | null, suspect: readonly number[], o: OverlayOptions): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  if (!img || !vw || !vh || !w || !h) return;
  const s = Math.min(w / vw, h / vh), dw = vw * s, dh = vh * s, ox = (w - dw) / 2, oy = (h - dh) / 2;
  // P7.10: sizes follow the drawn video box (phone vs full screen), not a fixed pixel size.
  const k = Math.max(0.6, Math.min(1.6, Math.min(dw, dh) / (420 * dpr))) * dpr;
  const at = (i: number) => { const p = img[i]; if (!p) return null; return { x: ox + (o.mirror ? 1 - p[0]! : p[0]!) * dw, y: oy + p[1]! * dh, seen: (p[2] ?? 0) >= VIS }; };
  const lw = o.lineWidth * k;
  ctx.lineCap = "round";
  if (o.segments) {
    ctx.strokeStyle = o.color; ctx.lineWidth = lw;
    for (const [a, b] of SEGMENTS) { const pa = at(a), pb = at(b); if (!pa?.seen || !pb?.seen) continue; ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke(); }
  }
  for (let i = 0; i < img.length; i++) {
    if (i > 0 && i < 11) continue; // face points: nose only
    const p = at(i); if (!p) continue;
    if (p.seen && o.joints) { ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(p.x, p.y, lw * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = o.color; ctx.lineWidth = lw * 0.6; ctx.stroke(); }
    if (o.labels && p.seen && NAMES[i]) { ctx.font = `${11 * dpr}px system-ui, sans-serif`; ctx.fillStyle = "rgba(0,0,0,0.6)"; const tw = ctx.measureText(NAMES[i]!).width; ctx.fillRect(p.x + 6 * dpr, p.y - 14 * dpr, tw + 6 * dpr, 16 * dpr); ctx.fillStyle = "#fff"; ctx.fillText(NAMES[i]!, p.x + 9 * dpr, p.y - 2 * dpr); }
  }
  if (o.showSuspect) {
    ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = lw * 0.8; ctx.setLineDash([4 * dpr, 3 * dpr]);
    for (const i of suspect) { const p = at(i); if (!p) continue; ctx.beginPath(); ctx.arc(p.x, p.y, lw * 3, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  const placed: { x: number; y: number }[] = [];
  for (const name of o.angles) {
    const tri = ANGLES[name]; if (!tri) continue;
    const deg = angle2d(img, tri, vw / vh); if (deg === null) continue;
    const v = at(tri[1])!, a = at(tri[0])!, c = at(tri[2])!;
    const a1 = Math.atan2(a.y - v.y, a.x - v.x), a2 = Math.atan2(c.y - v.y, c.x - v.x);
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(v.x, v.y, 20 * k, a1, a1 + d, d < 0); ctx.stroke();
    const joint = name.split(" ")[1];
    const shown = joint === "knee" || joint === "hip" || joint === "elbow" ? 180 - deg : deg;
    // P7.10: compact label "94°" with a small "2D" tag (picture-plane value); flexion vs elevation in the legend/panel.
    const label = `${Math.round(shown)}°`;
    ctx.font = `600 ${13 * k}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + 16 * k;
    // Stagger labels that would overlap an earlier one (e.g. both knees close together).
    let ly = v.y;
    while (placed.some((q) => Math.abs(q.x - v.x) < tw + 16 * k && Math.abs(q.y - ly) < 22 * k)) ly += 24 * k;
    placed.push({ x: v.x, y: ly });
    ctx.fillStyle = "rgba(10,20,30,0.75)"; ctx.fillRect(v.x + 26 * k, ly - 11 * k, tw + 8 * k, 20 * k);
    ctx.fillStyle = "#ffd166"; ctx.fillText(label, v.x + 30 * k, ly + 4 * k);
    ctx.font = `600 ${8 * k}px system-ui, sans-serif`; ctx.fillStyle = "rgba(255,209,102,0.8)"; ctx.fillText("2D", v.x + 30 * k + tw - 15 * k, ly + 4 * k);
  }
}
