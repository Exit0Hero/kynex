/**
 * P3.2 confident-error detection: frame-level false-positive / false-negative rates. SYNTHETIC (same generator and
 * injected confident errors as bench/multimodel/sim.ts) plus REAL clean MediaPipe Full output on Google's development
 * test videos (false positives only: those videos have no injected errors, and a flag there is a false alarm unless the
 * model really erred). Detector alone, guard alone, and both.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate, type Speed } from "../src/synthetic.ts";
import { rng } from "../src/stats.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import { ConfidentErrorDetector } from "../../lib/motion-experimental/src/confident-error.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const ERR: Record<string, number[]> = { squat: [25, 26, 27, 28], "shoulder-abduction": [13, 14, 15, 16] };
type Mode = "guard" | "detector" | "both";
interface Tally { errFrames: number; caught: number; onsets: number; onsetCaught: number; cleanFrames: number; falseFrames: number; minutes: number }
const tally = (): Tally => ({ errFrames: 0, caught: 0, onsets: 0, onsetCaught: 0, cleanFrames: 0, falseFrames: 0, minutes: 0 });

function run(frames: PoseFrame[], err: Map<number, number>, onsetK: Set<number>, mode: Mode, t: Tally) {
  const integ = new PoseIntegrity(), guard = new JointJumpGuard({ adaptive: true }), det = new ConfidentErrorDetector();
  frames.forEach((f, k) => {
    const g = guard.apply(integ.apply(f));
    const s = det.observe(f, mode === "detector" ? [] : g.jumped);
    const flagged = new Set(mode === "guard" ? g.jumped : s.joints);
    const j = err.get(k);
    if (j !== undefined) { t.errFrames++; if (flagged.has(j)) t.caught++; if (onsetK.has(k)) { t.onsets++; if (flagged.has(j)) t.onsetCaught++; } }
    else { t.cleanFrames++; if (flagged.size) t.falseFrames++; }
  });
  t.minutes += (frames.at(-1)!.t - frames[0]!.t) / 60000;
}

const rows: string[] = [];
for (const noErr of [false, true]) for (const mode of ["guard", "detector", "both"] as Mode[]) {
  const t = tally();
  for (const exercise of ["squat", "shoulder-abduction"] as const) for (const speed of ["slow", "normal", "fast"] as Speed[]) for (const fps of [15, 30]) for (let seed = 101; seed <= 108; seed++) {
    const base = generate({ exercise, fps, speed, seed, perturb: { noise: 0.004 } });
    const r = rng(seed * 104729 + fps);
    const frames = base.frames.map((f) => ({ ...f, image: [...f.image], world: [...f.world] }));
    const err = new Map<number, number>(), onset = new Set<number>();
    const dur = frames.at(-1)!.t - frames[0]!.t;
    for (let e = 0; e < (noErr ? 0 : Math.round((dur / 60000) * 4)); e++) {
      const start = r() * dur, len = 300 + 600 * r(), j = ERR[exercise]![Math.floor(r() * 4)]!;
      const mag = 0.06 + 0.08 * r(), ang = r() * 2 * Math.PI, dx = mag * Math.cos(ang), dy = mag * Math.sin(ang);
      let first = true;
      frames.forEach((f, k) => { if (f.t < start || f.t > start + len) return; err.set(k, j); if (first) { onset.add(k); first = false; } f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + dx, y: f.image[j]!.y + dy, visibility: 0.99 }; });
    }
    run(frames, err, onset, mode, t);
  }
  rows.push(`| SYNTHETIC ${noErr ? "no errors" : "injected errors"} | ${mode} | ${noErr ? "–" : `${(100 * t.caught / t.errFrames).toFixed(1)}% (${t.caught}/${t.errFrames})`} | ${noErr ? "–" : `${(100 * t.onsetCaught / t.onsets).toFixed(1)}%`} | ${(100 * t.falseFrames / t.cleanFrames).toFixed(2)}% | ${(t.falseFrames / t.minutes).toFixed(1)} |`);
}
// Real development video, clean MediaPipe Full output (bench/out/models/mp-full-*.json, from bench/models/run.mjs).
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "models");
for (const [set, W, H, fps] of [["pose1", 576, 576, 30], ["squats", 720, 1280, 5]] as const) {
  const p = join(out, `mp-full-${set}-CPU.json`);
  if (!existsSync(p)) continue;
  const res = JSON.parse(readFileSync(p, "utf8")) as { frames: { pts: number[][] | null }[] };
  const frames: PoseFrame[] = res.frames.flatMap((f, k) => (f.pts ? [{ t: k * (1000 / fps), aspect: W / H, image: f.pts.map(([x, y, v]) => ({ x: x! / W, y: y! / H, z: 0, visibility: v! })), world: f.pts.map(() => ({ x: 0, y: 0, z: 0, visibility: 1 })) }] : []));
  for (const mode of ["guard", "detector", "both"] as Mode[]) {
    const t = tally();
    run(frames, new Map(), new Set(), mode, t);
    rows.push(`| REAL dev video ${set} (${fps} fps, clean) | ${mode} | – | – | ${(100 * t.falseFrames / t.cleanFrames).toFixed(2)}% (${t.falseFrames}/${t.cleanFrames}) | ${(t.falseFrames / t.minutes).toFixed(1)} |`);
  }
}
const md = ["# Confident-error detection: frame-level rates", "", "| Data | Signals | Error frames flagged (TPR) | Error onsets flagged | Clean frames flagged (FPR) | False-flag frames / min |", "|---|---|---|---|---|---|", ...rows].join("\n");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "confident-error.md"), md + "\n");
console.log(md);
