/**
 * P4.5 on REAL development video: the view layer on MediaPipe Full / Lite output (image + estimated world landmarks) of
 * Google's tfjs-models test clips. No view annotation exists: reported are the view distribution, how often the
 * committed view changes (with vs without hysteresis) and confidence, i.e. stability, not accuracy.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ViewTracker, viewOf } from "../../lib/motion-experimental/src/view.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const rows: string[] = [];
for (const stable of [false, true]) for (const [set, W, H, fps] of [["pose1", 576, 576, 30], ["squats", 720, 1280, 5]] as const) for (const m of ["mp-full", "mp-lite"]) {
  const p = join(here, "..", "out", "models", `${m}-${set}-CPU.json`);
  if (!existsSync(p)) continue;
  const res = JSON.parse(readFileSync(p, "utf8")) as { frames: { pts: number[][] | null; world?: number[][] }[] };
  if (!res.frames.some((f) => f.world)) { rows.push(`| ${set} | ${m} | no world landmarks in this run | | | | |`); continue; }
  const tr = new ViewTracker({ stable });
  const dist: Record<string, number> = {}; let rawChanges = 0, prevRaw: string | null = null, conf = 0, n = 0, mirrored = 0;
  res.frames.forEach((f, k) => {
    if (!f.pts || !f.world) return;
    const frame: PoseFrame = { t: k * (1000 / fps), aspect: W / H, image: f.pts.map(([x, y, v]) => ({ x: x! / W, y: y! / H, z: 0, visibility: v! })), world: f.world.map(([x, y, z, v]) => ({ x: x!, y: y!, z: z!, visibility: v! })) };
    const raw = viewOf(frame).raw;
    if (prevRaw !== null && raw !== prevRaw) rawChanges++;
    prevRaw = raw;
    const e = tr.update(frame);
    dist[e.view] = (dist[e.view] ?? 0) + 1; conf += e.confidence; n++; if (e.mirroredSuspected) mirrored++;
  });
  const min = (n / fps) / 60;
  rows.push(`| ${set} (${fps} fps) | ${m}${stable ? " P5 stable" : " P4"} | ${Object.entries(dist).map(([k, v]) => `${k} ${(100 * v / n).toFixed(0)}%`).join(", ")} | ${(rawChanges / min).toFixed(0)} | ${(tr.changes / min).toFixed(0)} | ${(conf / n).toFixed(2)} | ${mirrored} |`);
}
const md = ["# View layer on real development video (stability, not accuracy: no view annotation exists)", "",
  "| Clip | Stream | Committed view distribution | Raw class changes / min | Committed changes / min (500 ms hysteresis) | Mean confidence | Mirrored-source frames |", "|---|---|---|---|---|---|---|", ...rows].join("\n");
mkdirSync(join(here, "..", "out"), { recursive: true });
writeFileSync(join(here, "..", "out", "realvideo-view.md"), md + "\n");
console.log(md);
