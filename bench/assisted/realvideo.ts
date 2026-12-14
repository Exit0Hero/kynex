/** P5.1 criterion E1: guards on unmodified REAL streams, E with the real MoveNet output as the secondary (replayed). */
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadStreams, SCHEDULES } from "../realvideo/guard.ts";
import { runAssisted } from "./harness.ts";
import { JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const C2M = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const dims: Record<string, [number, number, number]> = { pose1: [576, 576, 30], squats: [720, 1280, 5] };
function moveNetByTime(set: string): Map<number, Point3[]> {
  const [W, H, fps] = dims[set]!;
  const p = join(here, "..", "out", "models", `movenet-lightning-${set}-wasm-roi.json`);
  const m = new Map<number, Point3[]>();
  if (!existsSync(p)) return m;
  (JSON.parse(readFileSync(p, "utf8")).frames as { pts: number[][] | null }[]).forEach((f, k) => {
    if (!f.pts) return;
    const pts: Point3[] = Array.from({ length: 33 }, () => ({ x: NaN, y: NaN, z: NaN, visibility: 0 }));
    f.pts.forEach(([x, y, v], c) => { if (Number.isFinite(x)) pts[C2M[c]!] = { x: x! / W, y: y! / H, z: NaN, visibility: v! }; });
    m.set(Math.round(k * (1000 / fps) * 1000), pts);
  });
  return m;
}
const conds: Record<string, { guard: () => JointJumpGuard; verify: boolean }> = {
  "B Phase 2 guard": { guard: () => new JointJumpGuard(), verify: false },
  "D Phase 4 guard": { guard: () => new JointJumpGuard({ adaptive: true }), verify: false },
  "D + live verification": { guard: () => new JointJumpGuard({ adaptive: true }), verify: true },
  "E secondary-assisted": { guard: () => new JointJumpGuard({ adaptive: true, secondaryAssisted: true }), verify: true },
};
const streams = loadStreams().filter((s) => s.name.includes(" mp-")); // primary = MediaPipe; secondary = MoveNet
const rows: string[] = [];
const tot: Record<string, [number, number]> = {};
for (const [sname, sched] of Object.entries(SCHEDULES)) {
  const cells: string[] = [];
  for (const [c, o] of Object.entries(conds)) {
    let f = 0, n = 0;
    for (const s of streams) {
      if (s.fps === 5 && sname !== "native") continue;
      const mn = moveNetByTime(s.name.split(" ")[0]!);
      for (const seed of [1, 2, 3]) {
        const frames: PoseFrame[] = sched(s.frames, seed);
        const r = await runAssisted(frames, (fr) => mn.get(Math.round(fr.t * 1000)) ?? null, { guard: o.guard, verify: o.verify });
        f += r.flagged; n += frames.length;
      }
    }
    (tot[c] ??= [0, 0])[0] += f; tot[c]![1] += n;
    cells.push(`${(100 * f / n).toFixed(2)}%`);
  }
  rows.push(`| ${sname} | ${cells.join(" | ")} |`);
}
rows.push(`| **all** | ${Object.keys(conds).map((c) => `**${(100 * tot[c]![0] / tot[c]![1]).toFixed(2)}%**`).join(" | ")} |`);
const md = ["# P5.1 real development video: frames with a guard flag (primary = real MediaPipe Full/Lite; secondary = real MoveNet Lightning output replayed through the real verifier, 100 ms latency)", "",
  `| Schedule | ${Object.keys(conds).join(" | ")} |`, `|---|${Object.keys(conds).map(() => "---").join("|")}|`, ...rows].join("\n");
mkdirSync(join(here, "..", "out"), { recursive: true });
writeFileSync(join(here, "..", "out", "assisted-realvideo.md"), md + "\n");
console.log(md);
