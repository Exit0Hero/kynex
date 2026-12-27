// Camera movement vs patient movement (27 Dec 2026, owner item 3), offline prototype. Estimates how far the picture
// background moved against the first frame, with the person masked out (box around the pose landmarks, padded), on a
// small grey picture (96 x 176). Camera moves are added to a real recording by sliding the crop window over the real
// frames (real pixels; not a recording of a moved phone).
//   node bench/camera/audit/camera-motion.ts <video> <poses.pf.json.gz> "<move start s>,<duration s>,<pixels>;..."
// Prints the estimated shift while the camera is still (person moving) and during each added move, and the cost per
// frame on this laptop.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const [video, posesFile, movesArg = ""] = process.argv.slice(2) as [string, string, string?];
const SW = 108, SH = 192, W = 96, H = 176, X0 = 6, Y0 = 8, FPS = 15;
const moves = movesArg.split(";").filter(Boolean).map((s) => { const [a, b, c] = s.split(",").map(Number); return { s: a!, d: b!, px: c! }; });
const dyAt = (t: number) => moves.reduce((acc, m) => acc + (t >= m.s && t <= m.s + m.d ? m.px * Math.sin(Math.PI * (t - m.s) / m.d) ** 2 : 0), 0);
// Expression for ffmpeg's crop filter (y offset over time t).
const yExpr = moves.length ? `${Y0}` + moves.map((m) => `+if(between(t\\,${m.s}\\,${m.s + m.d})\\,${m.px}*pow(sin(PI*(t-${m.s})/${m.d})\\,2)\\,0)`).join("") : `${Y0}`;
const raw = execFileSync("ffmpeg", ["-v", "error", "-i", video, "-vf", `fps=${FPS},scale=${SW}:${SH},crop=${W}:${H}:${X0}:'${yExpr}',format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 });
const n = Math.floor(raw.length / (W * H));
const poses = JSON.parse(gunzipSync(readFileSync(posesFile)).toString()) as { fps: number; frames: number[][] };
// Person box per frame from the landmarks (unpacked image x,y at offsets 2 + 5k), in crop pixels, padded 15 %.
function box(t: number): [number, number, number, number] | null {
  const pf = poses.frames[Math.min(poses.frames.length - 1, Math.round(t * poses.fps))];
  if (!pf) return null;
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
  for (let k = 0; k < 33; k++) { const x = pf[2 + 5 * k]!, y = pf[3 + 5 * k]!, v = pf[5 + 5 * k]!; if (v < 0.3) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0) return null;
  const py = (y1 - y0) * 0.12, px = (y1 - y0) * 0.1 * (SH / SW);
  const off = Y0 + dyAt(t);
  return [(x0 - px) * SW - X0, (x1 + px) * SW - X0, (y0 - py) * SH - off, (y1 + py) * SH - off];
}
// Limb mask (MASK=limbs): pixels within a radius of the skeleton's segments, instead of the padded box.
const SEG = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], [0, 11], [0, 12], [15, 19], [16, 20]];
function limbMask(t: number): Uint8Array | null {
  const pf = poses.frames[Math.min(poses.frames.length - 1, Math.round(t * poses.fps))];
  if (!pf) return null;
  const off = Y0 + dyAt(t);
  const P = (k: number) => [pf[2 + 5 * k]! * SW - X0, pf[3 + 5 * k]! * SH - off, pf[5 + 5 * k]!] as const;
  const ys = Array.from({ length: 33 }, (_, k) => P(k)).filter((q) => q[2] >= 0.3).map((q) => q[1]);
  const r = (Math.max(...ys) - Math.min(...ys)) * 0.09 + 3;
  const m = new Uint8Array(W * H);
  for (const [a, b] of SEG) {
    const A = P(a!), B = P(b!);
    if (A[2] < 0.3 || B[2] < 0.3) continue;
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0]) - r)), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0]) + r));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1]) - r)), y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1]) + r));
    const dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / L));
      if ((x - A[0] - u * dx) ** 2 + (y - A[1] - u * dy) ** 2 <= r * r) m[y * W + x] = 1;
    }
  }
  // Head: a disc around the nose.
  const N = P(0), hr = r * 1.8;
  for (let y = Math.max(0, Math.floor(N[1] - hr)); y <= Math.min(H - 1, N[1] + hr); y++) for (let x = Math.max(0, Math.floor(N[0] - hr)); x <= Math.min(W - 1, N[0] + hr); x++) if ((x - N[0]) ** 2 + (y - N[1]) ** 2 <= hr * hr) m[y * W + x] = 1;
  return m;
}
const LIMBS = process.env.MASK === "limbs";
const frame = (i: number) => raw.subarray(i * W * H, (i + 1) * W * H);
type Mask = [number, number, number, number] | Uint8Array | null;
const inBox = (b: Mask, x: number, y: number) => !b ? false : b instanceof Uint8Array ? (x < 0 || y < 0 || x >= W || y >= H ? false : b[(y | 0) * W + (x | 0)] === 1) : x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3];
const ref = frame(0), refBox: Mask = LIMBS ? limbMask(0) : box(0);
function shift(cur: Uint8Array, cb: Mask): [number, number] {
  const R = 10;
  const cost = (dx: number, dy: number) => {
    let s = 0, c = 0, mr = 0, mc = 0;
    const pts: number[] = [];
    const ST = Number(process.env.STEP ?? 2);
    for (let y = R; y < H - R; y += ST) for (let x = R; x < W - R; x += ST) {
      if (inBox(refBox, x, y) || inBox(cb, x + dx, y + dy)) continue;
      pts.push(ref[y * W + x]!, cur[(y + dy) * W + x + dx]!); mr += ref[y * W + x]!; mc += cur[(y + dy) * W + x + dx]!; c++;
    }
    if (c < (process.env.STEP ? 50 : 200)) return Infinity;
    mr /= c; mc /= c;
    const ds: number[] = [];
    for (let k = 0; k < pts.length; k += 2) ds.push(Math.abs(pts[k]! - mr - (pts[k + 1]! - mc)));
    ds.sort((a, b) => a - b);
    const keep = Math.floor(ds.length * 0.7);
    for (let k = 0; k < keep; k++) s += ds[k]!;
    return s / keep;
  };
  let best = [0, 0, Infinity] as [number, number, number];
  const grid: number[][] = [];
  for (let dy = -R; dy <= R; dy++) { grid[dy + R] = []; for (let dx = -DXR; dx <= DXR; dx++) { const v = cost(dx, dy); grid[dy + R]![dx + 3] = v; if (v < best[2]) best = [dx, dy, v]; } }
  // Sub-pixel: parabola through the neighbours in y.
  const [bx, by] = best, a = grid[by + R - 1]?.[bx + 3], b = grid[by + R]![bx + 3]!, c = grid[by + R + 1]?.[bx + 3];
  const sub = a !== undefined && c !== undefined && Number.isFinite(a) && Number.isFinite(c) && a + c - 2 * b > 0 ? (a - c) / (2 * (a + c - 2 * b)) : 0;
  return [bx, by + sub];
}
const DXR = Number(process.env.DXR ?? 3);
const est: { t: number; dy: number; truth: number }[] = [];
const t0 = performance.now();
for (let i = 0; i < n; i++) { const t = i / FPS; est.push({ t, dy: shift(frame(i), LIMBS ? limbMask(t) : box(t))[1], truth: dyAt(t) }); }
const ms = (performance.now() - t0) / n;
// Cropping the window down by p pixels moves the picture content up by p: the estimate is -truth.
const still = est.filter((e) => e.truth === 0).map((e) => Math.abs(e.dy));
still.sort((a, b) => a - b);
console.log(`${n} frames at ${FPS} fps, ${W}x${H} grey; laptop cost ${ms.toFixed(2)} ms per frame (search of 21 x 7 shifts)`);
console.log(`camera still (person moving): |estimated shift| median ${still[still.length >> 1]!.toFixed(2)} px, 95th percentile ${still[Math.floor(still.length * 0.95)]!.toFixed(2)}, max ${still.at(-1)!.toFixed(2)} px`);
for (const m of moves) {
  const seg = est.filter((e) => e.t >= m.s && e.t <= m.s + m.d);
  const peakE = Math.max(...seg.map((e) => Math.abs(e.dy))), err = seg.map((e) => Math.abs(-e.dy - e.truth));
  console.log(`added move at ${m.s} s, ${m.px} px (${(m.px / H * 100).toFixed(1)} % of picture height): peak estimate ${peakE.toFixed(2)} px; mean error ${(err.reduce((a, b) => a + b, 0) / err.length).toFixed(2)} px`);
}
