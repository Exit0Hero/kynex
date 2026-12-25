/**
 * Synthetic ground truth for the skeleton display (24 Dec 2026 criteria, G8). Known true image points from the engine's
 * synthetic body (squats front and side-on, arm raises, a fast squat), sampled at the patient camera's real rate
 * (~14 fps with jitter), then corrupted with the artefacts measured on the phone (lunge diagnostics): per-joint noise,
 * single-frame spikes on limb joints, and left/right leg label swaps lasting 1-3 frames. Error is against the TRUE point.
 *
 *   node bench/camera/display-synthetic.ts [variantsJSON]
 * NOISE_TORSO=0.018 sets the per-axis noise as a share of the torso length instead of 2.5 px (25 Dec 2026: the measured
 * two-person still jitter). BODYSCALE=1 adds the candidate BodyScaleDisplaySmoother as "bodyscale" (jitter criteria J5).
 */
import { DisplaySmoother, BodyScaleDisplaySmoother } from "../../lib/motion-experimental/src/filters.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";
import { DisplayStabiliser, type StabiliserSteps } from "../../artifacts/web/src/lib/display-stabiliser.ts";

const W = 960, H = 1280;
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

const MOTIONS: Record<string, (t: number) => PoseParams> = {
  "squat front 2.5 s": (t) => ({ kneeFlex: 45 * (1 - Math.cos((2 * Math.PI * t) / 2500)) }),
  "squat side 2.5 s": (t) => ({ turn: 90, kneeFlex: 45 * (1 - Math.cos((2 * Math.PI * t) / 2500)) }),
  "fast squat side 1.2 s": (t) => ({ turn: 90, kneeFlex: 45 * (1 - Math.cos((2 * Math.PI * t) / 1200)) }),
  "arm raise 3 s": (t) => ({ abdL: 80 * (1 - Math.cos((2 * Math.PI * t) / 3000)), abdR: 80 * (1 - Math.cos((2 * Math.PI * t) / 3000)) }),
  "standing still": () => ({}),
};
const LIMB = [13, 14, 15, 16, 25, 26, 27, 28];

function sequence(motion: (t: number) => PoseParams, artefacts: boolean): { truth: PoseFrame[]; noisy: PoseFrame[] } {
  const truth: PoseFrame[] = [], noisy: PoseFrame[] = [];
  let swapLeft = 0;
  for (let t = 0; t < 20000; t += 60 + rnd() * 25) {
    const f = makeFrame(t, motion(t));
    const tf = { ...f, aspect: W / H };
    truth.push(tf);
    const torsoPx = Math.hypot(((tf.image[11]!.x + tf.image[12]!.x - tf.image[23]!.x - tf.image[24]!.x) / 2) * W, ((tf.image[11]!.y + tf.image[12]!.y - tf.image[23]!.y - tf.image[24]!.y) / 2) * H);
    const sd = process.env.NOISE_TORSO ? Number(process.env.NOISE_TORSO) * torsoPx : 2.5;
    const img = tf.image.map((p) => ({ ...p, x: p.x + (gauss() * sd) / W, y: p.y + (gauss() * sd) / H }));
    if (artefacts) {
      if (swapLeft === 0 && rnd() < 0.012) swapLeft = 1 + Math.floor(rnd() * 3);
      if (swapLeft > 0) { for (const [l, r] of [[25, 26], [27, 28], [29, 30], [31, 32]]) { const x = img[l!]!; img[l!] = img[r!]!; img[r!] = x; } swapLeft--; }
      for (const j of LIMB) if (rnd() < 0.02) { const a = rnd() * 2 * Math.PI, m = (0.06 + rnd() * 0.15); img[j] = { ...img[j]!, x: img[j]!.x + (Math.cos(a) * m * H) / W, y: img[j]!.y + Math.sin(a) * m }; }
    }
    noisy.push({ ...tf, image: img });
  }
  return { truth, noisy };
}

function run(noisy: PoseFrame[], opts: StabiliserSteps | null | "bodyscale"): PoseFrame[] {
  if (opts === "bodyscale") { const bs = new BodyScaleDisplaySmoother(); return noisy.map((f) => limitDisplayTrail(bs.apply(f), f, f)); }
  const ds = new DisplaySmoother(), st = opts ? new DisplayStabiliser(opts) : null;
  return noisy.map((f) => { if (!st) return limitDisplayTrail(ds.apply(f), f, f); const s = st.apply(f); return limitDisplayTrail(ds.apply(s), s, s); });
}

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
const variants: Record<string, StabiliserSteps | null | "bodyscale"> = { shipped: null, ...(process.argv[2] ? JSON.parse(process.argv[2]) : process.env.BODYSCALE ? {} : { stable: {} }), ...(process.env.BODYSCALE ? { bodyscale: "bodyscale" as const } : {}) };
for (const artefacts of [false, true]) {
  console.log(`\n=== ${artefacts ? "with phone artefacts (noise, spikes 2 %, leg swaps)" : "noise only"} === error to the TRUE point, px: rms | p95 | max ; step p95`);
  for (const [m, fn] of Object.entries(MOTIONS)) {
    seed = 7;
    const { truth, noisy } = sequence(fn, artefacts);
    const line: string[] = [];
    for (const [k, o] of Object.entries(variants)) {
      const out = run(noisy, o);
      const e: number[] = [], st: number[] = [];
      out.forEach((f, i) => { for (const j of LIMB) { const p = f.image[j]!, tr = truth[i]!.image[j]!; e.push(Math.hypot((p.x - tr.x) * W, (p.y - tr.y) * H)); if (i) st.push(Math.hypot((p.x - out[i - 1]!.image[j]!.x) * W, (p.y - out[i - 1]!.image[j]!.y) * H)); } });
      const rms = Math.sqrt(e.reduce((s, x) => s + x * x, 0) / e.length);
      line.push(`${k} ${rms.toFixed(1)}|${q(e, 0.95).toFixed(1)}|${Math.max(...e).toFixed(0)};${q(st, 0.95).toFixed(1)}`);
    }
    console.log(`${m.padEnd(22)} ${line.join("   ")}`);
  }
}
