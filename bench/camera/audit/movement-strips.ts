// Calf-raise test helper (27 Dec 2026): for every movement in a replay-diag MOVES table, a picture strip from the screen
// recording (4 pictures a second, from 0.5 s before the movement to its end), so the visible heel lift can be graded
// by eye, independently of the pose points, and set beside the engine's reading. Development only; the video and the
// strips stay outside git.
//   node bench/camera/audit/movement-strips.ts <moves.tsv> <video> <offset s: video time = movement time + offset> <out dir> [crop w:h:x:y]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [tsv, video, offset, out, crop] = process.argv.slice(2) as [string, string, string, string, string?];
mkdirSync(out, { recursive: true });
const rows = readFileSync(tsv, "utf8").trim().split("\n").slice(1).map((l) => l.split("\t"));
rows.forEach((r, i) => {
  const start = Number(r[0]) + Number(offset) - 0.5, dur = Number(r[1]) - Number(r[0]) + 0.5;
  const n = Math.max(2, Math.ceil(dur * 4));
  const vf = [`fps=4`, ...(crop ? [`crop=${crop}`] : []), `tile=${n}x1`].join(",");
  const file = join(out, `${String(i + 1).padStart(2, "0")}-${r[0]}s-${r[3]!.replace(/\s+/g, "-")}-${r[5]!.replace(/\s|%/g, "")}pct.jpg`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(Math.max(0, start)), "-t", String(dur), "-i", video, "-vf", vf, "-frames:v", "1", file]);
  console.log(file);
});
