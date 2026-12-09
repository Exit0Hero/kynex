/**
 * P4.1 / P4.2: joint-jump guards on REAL landmark streams (development video), replayed under the frame timing the live
 * loop actually produces. Streams: MediaPipe Full and Lite, MoveNet Lightning and Thunder (person crop) on Google's
 * tfjs-models test videos (bench/out/models/*.json from bench/models/run.mjs). No error is injected: every flag is a
 * flag on unmodified model output (a false alarm unless the model really erred; MediaPipe is not ground truth).
 * Each frame keeps its true source time; schedules only select, repeat or reorder frames.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { rng } from "../src/stats.ts";
import { JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "..", "out", "models");
const C2M = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
type Stream = { name: string; frames: PoseFrame[]; fps: number };

export function loadStreams(): Stream[] {
  const out: Stream[] = [];
  for (const [set, W, H, fps] of [["pose1", 576, 576, 30], ["squats", 720, 1280, 5]] as const) {
    for (const m of ["mp-full-%s-CPU", "mp-lite-%s-CPU", "movenet-lightning-%s-wasm-roi", "movenet-thunder-%s-wasm-roi"]) {
      const p = join(dir, m.replace("%s", set) + ".json");
      if (!existsSync(p)) continue;
      const res = JSON.parse(readFileSync(p, "utf8")) as { frames: { pts: number[][] | null }[] };
      const frames = res.frames.flatMap((f, k): PoseFrame[] => {
        if (!f.pts) return [];
        const img: Point3[] = Array.from({ length: 33 }, () => ({ x: NaN, y: NaN, z: 0, visibility: 0 }));
        if (f.pts.length === 33) f.pts.forEach(([x, y, v], i) => { img[i] = { x: x! / W, y: y! / H, z: 0, visibility: v! }; });
        else f.pts.forEach(([x, y, v], c) => { if (Number.isFinite(x)) img[C2M[c]!] = { x: x! / W, y: y! / H, z: 0, visibility: v! }; });
        return [{ t: k * (1000 / fps), aspect: W / H, image: img, world: img.map(() => ({ x: 0, y: 0, z: 0, visibility: 1 })) }];
      });
      out.push({ name: `${set} ${m.split("-%s")[0]}`, frames, fps });
    }
  }
  return out;
}

/** Frame-timing schedules (P4.2): which source frames arrive, in what order, with which times. */
export const SCHEDULES: Record<string, (f: PoseFrame[], seed: number) => PoseFrame[]> = {
  native: (f) => f,
  "20 fps (2 of 3)": (f) => f.filter((_, i) => i % 3 !== 2),
  "~17 fps irregular (live-like)": (f, s) => { const r = rng(s); const o: PoseFrame[] = []; for (let i = 0; i < f.length; i += 1 + (r() < 0.76 ? 1 : 0) + (r() < 0.1 ? 1 : 0)) o.push(f[i]!); return o; },
  "15 fps": (f) => f.filter((_, i) => i % 2 === 0),
  "10 fps": (f) => f.filter((_, i) => i % 3 === 0),
  "random drops 30%": (f, s) => { const r = rng(s); return f.filter(() => r() >= 0.3); },
  "duplicate timestamps 10%": (f, s) => { const r = rng(s); return f.flatMap((x) => (r() < 0.1 ? [x, { ...x }] : [x])); },
  "out-of-order 5%": (f, s) => { const r = rng(s); const o = [...f]; for (let i = 1; i < o.length; i++) if (r() < 0.05) [o[i - 1], o[i]] = [o[i]!, o[i - 1]!]; return o; },
  "freeze 300 ms": (f) => f.filter((x) => !(x.t > 1000 && x.t < 1300)),
  "freeze 1500 ms": (f) => f.filter((x) => !(x.t > 1000 && x.t < 2500)),
};

export type GuardMaker = () => { apply(f: PoseFrame): { frame: PoseFrame; jumped: number[] } };
export const GUARDS: Record<string, GuardMaker> = {
  "B Phase 2 guard": () => new JointJumpGuard(),
  "C Phase 3 adaptive (v2)": () => new JointJumpGuard({ adaptive: "v2" }),
  "D Phase 4 time-aware": () => new JointJumpGuard({ adaptive: true }),
};

export function flagRate(make: GuardMaker, frames: PoseFrame[]): { flagged: number; n: number; hiddenJointFrames: number } {
  const g = make();
  let flagged = 0, hidden = 0;
  for (const f of frames) { const r = g.apply(f); if (r.jumped.length) flagged++; hidden += r.jumped.length; }
  return { flagged, n: frames.length, hiddenJointFrames: hidden };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const streams = loadStreams();
  const guards = Object.entries(GUARDS).filter(([k]) => !process.env.GUARDS || process.env.GUARDS.split(",").some((g) => k.startsWith(g)));
  const rows: string[] = [];
  const totals: Record<string, { f: number; n: number }> = {};
  for (const [sname, sched] of Object.entries(SCHEDULES)) {
    const cells: string[] = [];
    for (const [gname, make] of guards) {
      let f = 0, n = 0;
      for (const s of streams) {
        if (s.fps === 5 && sname !== "native") continue; // the 5 fps source is only replayed as recorded
        for (const seed of [1, 2, 3]) { const r = flagRate(make, sched(s.frames, seed)); f += r.flagged; n += r.n; }
      }
      (totals[gname] ??= { f: 0, n: 0 }).f += f; totals[gname]!.n += n;
      cells.push(`${(100 * f / n).toFixed(2)}% (${f}/${n})`);
    }
    rows.push(`| ${sname} | ${cells.join(" | ")} |`);
  }
  rows.push(`| **all schedules** | ${guards.map(([g]) => `**${(100 * totals[g]!.f / totals[g]!.n).toFixed(2)}%**`).join(" | ")} |`);
  const md = ["# Joint-jump guards on unmodified real landmark streams (frames with any flag)", "",
    `Streams: ${streams.map((s) => `${s.name} (${s.frames.length} frames)`).join(", ")}. 3 seeds per randomised schedule; the 5 fps squat streams only 'native'.`, "",
    `| Schedule | ${guards.map(([g]) => g).join(" | ")} |`, `|---|${guards.map(() => "---").join("|")}|`, ...rows].join("\n");
  mkdirSync(join(here, "..", "out"), { recursive: true });
  writeFileSync(join(here, "..", "out", "realvideo-guard.md"), md + "\n");
  console.log(md);
}
