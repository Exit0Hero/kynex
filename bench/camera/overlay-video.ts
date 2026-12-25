/**
 * Side-by-side check of a display candidate against the phone's own screen recording (24 Dec 2026). Left: what the
 * phone drew (diagnostics drawnPts). Right: the candidate, recomputed from the same diagnostics frames. Legs are coloured
 * by label (left blue, right orange) so a label exchange is visible against the real legs underneath.
 * Private input and output stay outside the repository.
 *
 *   node bench/camera/overlay-video.ts <diag.json.gz> <screen.mp4> <offsetSec diag-video> <out.mp4> <candidateJSON> <diagSec,...>
 *
 * Screen mapping (measured on the 24 Dec lunge recording, front camera, mirrored): x = W(1 - xn), y = top + W(4/3)yn.
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { spawn, spawnSync } from "node:child_process";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { DisplaySmoother } from "../../lib/motion-experimental/src/filters.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";
import { DisplayStabiliser } from "../../artifacts/web/src/lib/display-stabiliser.ts";

const [diagPath, videoPath, offArg, outPath, candArg, timesArg] = process.argv.slice(2);
if (!timesArg) { console.error("usage: see header"); process.exit(2); }
const OFFSET = Number(offArg), W = 288, H = 640, TOP = 147, FPS = 15, SPAN = 1.6;
const KEYS = [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28];

const doc = JSON.parse(gunzipSync(readFileSync(diagPath!)).toString());
const run = doc.runs.find((r: { frames: unknown[] }) => r.frames.length);
const t0: number = run.frames[0].start;
type XY = [number, number] | null;
const shipped: { drawn: number; pts: Map<number, XY> }[] = [];
const cand: Map<number, XY>[] = [];
{
  const ig = new PoseIntegrity(), ds = new DisplaySmoother(), st = new DisplayStabiliser(JSON.parse(candArg!));
  let last = -1e9;
  for (const f of run.frames) {
    const sp = new Map<number, XY>();
    if (Array.isArray(f.drawnPts)) KEYS.forEach((j, k) => { const x = f.drawnPts[2 * k], y = f.drawnPts[2 * k + 1]; sp.set(j, Number.isFinite(x) ? [x, y] : null); });
    const cp = new Map<number, XY>();
    if (f.pf) {
      const r = unpackDiagFrame(f.pf);
      if (r.t - last >= 500) { ds.reset(); st.reset(); }
      last = r.t;
      const c = st.apply(ig.apply(r));
      const out = limitDisplayTrail(ds.apply(c), c, c);
      for (const j of KEYS) { const p = out.image[j]!; cp.set(j, (p.visibility ?? 1) >= 0.3 ? [p.x, p.y] : null); }
    }
    shipped.push({ drawn: (f.drawn ?? f.start) - t0, pts: sp });
    cand.push(cp);
  }
}

const BLUE = [40, 120, 255], ORANGE = [255, 140, 0], WHITE = [255, 255, 255];
function line(buf: Buffer, a: XY, b: XY, col: number[]) {
  if (!a || !b) return;
  const ax = W * (1 - a[0]), ay = TOP + W * (4 / 3) * a[1], bx = W * (1 - b[0]), by = TOP + W * (4 / 3) * b[1];
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
  for (let s = 0; s <= n; s++) {
    const x = Math.round(ax + ((bx - ax) * s) / n), y = Math.round(ay + ((by - ay) * s) / n);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const px = x + dx, py = y + dy;
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const o = (py * W + px) * 3; buf[o] = col[0]!; buf[o + 1] = col[1]!; buf[o + 2] = col[2]!;
    }
  }
}
function paint(buf: Buffer, p: Map<number, XY>) {
  const g = (j: number) => p.get(j) ?? null;
  line(buf, g(11), g(12), WHITE); line(buf, g(23), g(24), WHITE); line(buf, g(11), g(23), WHITE); line(buf, g(12), g(24), WHITE);
  line(buf, g(23), g(25), BLUE); line(buf, g(25), g(27), BLUE);
  line(buf, g(24), g(26), ORANGE); line(buf, g(26), g(28), ORANGE);
}

const enc = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${2 * W}x${H}`, "-r", String(FPS), "-i", "-", "-pix_fmt", "yuv420p", outPath!], { stdio: ["pipe", "inherit", "inherit"] });
const write = (b: Buffer) => new Promise<void>((res) => { if (!enc.stdin.write(b)) enc.stdin.once("drain", res); else res(); });
for (const dsec of timesArg.split(",").map(Number)) {
  const v0 = dsec - OFFSET - SPAN / 2;
  const dec = spawnSync("ffmpeg", ["-v", "error", "-ss", v0.toFixed(2), "-t", String(SPAN), "-i", videoPath!, "-vf", `fps=${FPS},scale=${W}:${H}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 30 });
  const fb = W * H * 3, n = Math.floor(dec.stdout.length / fb);
  for (let k = 0; k < n; k++) {
    const dms = (v0 + k / FPS + OFFSET) * 1000;
    let i = -1; for (let m = 0; m < shipped.length; m++) { if (shipped[m]!.drawn <= dms) i = m; else break; }
    const L = Buffer.from(dec.stdout.subarray(k * fb, (k + 1) * fb)), R = Buffer.from(L);
    if (i >= 0) { paint(L, shipped[i]!.pts); paint(R, cand[i]!); }
    const row = Buffer.alloc(2 * W * H * 3);
    for (let y = 0; y < H; y++) { L.copy(row, y * 2 * W * 3, y * W * 3, (y + 1) * W * 3); R.copy(row, y * 2 * W * 3 + W * 3, y * W * 3, (y + 1) * W * 3); }
    await write(row);
  }
  await write(Buffer.alloc(2 * W * H * 3)); // black separator frame between moments
}
enc.stdin.end();
await new Promise((r) => enc.on("close", r));
console.log("wrote", outPath);
