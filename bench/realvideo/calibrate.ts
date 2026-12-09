/**
 * P4.1 attempt 2 calibration. Selection data ONLY: synthetic seeds 201-208 (the frozen benchmark uses 101-108) and the
 * MediaPipe Full/Lite real streams (MoveNet streams kept out of selection as a cross-model check).
 * Rule (fixed before running): among configs whose real MediaPipe-stream flag rate is <= half the Phase 2 guard's on
 * the same streams, pick the lowest synthetic error-frame acceptance; ties -> larger FLOOR.
 */
import { generate } from "../src/synthetic.ts";
import { rng } from "../src/stats.ts";
import { JointJumpGuard, JUMP_V3 } from "../../lib/motion-experimental/src/joint-jump.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { loadStreams, SCHEDULES, flagRate } from "./guard.ts";

const ERR: Record<string, number[]> = { squat: [25, 26, 27, 28], "shoulder-abduction": [13, 14, 15, 16] };
const P = JUMP_V3 as unknown as Record<string, number>;
const streams = loadStreams().filter((s) => s.name.includes(" mp-"));
function realRate(make: () => JointJumpGuard): number {
  let f = 0, n = 0;
  for (const s of streams) for (const [name, sched] of Object.entries(SCHEDULES)) { if (s.fps === 5 && name !== "native") continue; for (const seed of [1, 2, 3]) { const r = flagRate(make, sched(s.frames, seed)); f += r.flagged; n += r.n; } }
  return f / n;
}
function synthLeak(): number {
  let leak = 0, n = 0;
  for (const exercise of ["squat", "shoulder-abduction"] as const) for (const speed of ["slow", "normal", "fast"] as const) for (const fps of [15, 30]) for (let seed = 201; seed <= 208; seed++) {
    const base = generate({ exercise, fps, speed, seed, perturb: { noise: 0.004 } });
    const r = rng(seed * 104729 + fps);
    const frames = base.frames.map((f) => ({ ...f, image: [...f.image], world: [...f.world] }));
    const dur = frames.at(-1)!.t - frames[0]!.t; const err = new Map<number, number>();
    for (let e = 0; e < Math.round((dur / 60000) * 4); e++) {
      const start = r() * dur, len = 300 + 600 * r(), j = ERR[exercise]![Math.floor(r() * 4)]!;
      const mag = 0.06 + 0.08 * r(), ang = r() * 2 * Math.PI, dx = mag * Math.cos(ang), dy = mag * Math.sin(ang);
      frames.forEach((f, k) => { if (f.t < start || f.t > start + len) return; err.set(k, j); f.image[j] = { ...f.image[j]!, x: f.image[j]!.x + dx, y: f.image[j]!.y + dy, visibility: 0.99 }; });
    }
    const g = new JointJumpGuard({ adaptive: true }), integ = new PoseIntegrity();
    const vis = frames.map((f) => g.apply(integ.apply(f)).frame);
    for (const [k, j] of err) { n++; if ((vis[k]!.image[j]!.visibility ?? 0) >= 0.5) leak++; }
  }
  return leak / n;
}
const orig = { ...P };
const bRate = realRate(() => new JointJumpGuard());
console.log(`Phase 2 guard on MediaPipe streams: ${(100 * bRate).toFixed(2)}%`);
const rows: [number, number, number, number, number][] = [];
for (const FLOOR of [0.1, 0.14, 0.18, 0.22]) for (const A_MAX of [20, 30, 40, 60]) for (const NOISE_K of [2, 3]) {
  Object.assign(P, orig, { FLOOR, A_MAX, NOISE_K });
  const real = realRate(() => new JointJumpGuard({ adaptive: true }));
  const leak = synthLeak();
  rows.push([FLOOR, A_MAX, NOISE_K, real, leak]);
  console.log(`FLOOR ${FLOOR} A_MAX ${A_MAX} NOISE_K ${NOISE_K}: real ${(100 * real).toFixed(2)}%  synthetic accepted ${(100 * leak).toFixed(1)}%`);
}
Object.assign(P, orig);
const ok = rows.filter((r) => r[3] <= bRate / 2).sort((a, b) => a[4] - b[4] || b[0] - a[0]);
console.log("SELECTED", JSON.stringify(ok[0]));
