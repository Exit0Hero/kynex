// Step 3: the still 3 s (pick.mjs) cut at the heights of bench/results/2027-01-01-toe-check, portrait, played forward then backward (6 s).
//   node make-cuts.mjs <overview dir> <clips dir> <out dir> <low.json: id -> lowest visible shoe point in pixels, read by eye BEFORE any rule is run>
import { execFileSync } from "node:child_process"; import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { fileURLToPath } from "node:url";
const [ov, clips, out, lowFile] = process.argv.slice(2), LOW = JSON.parse(readFileSync(lowFile, "utf8")), H = 720, list = []; mkdirSync(out, { recursive: true });
for (const r of execFileSync("node", [fileURLToPath(new URL("pick.mjs", import.meta.url)), ov], { encoding: "utf8" }).trim().split("\n").map(JSON.parse)) {
  if (!r.stand || !LOW[r.id]) continue; const s = r.stand, low = LOW[r.id] / H, foot = low - s.ankle, x = Math.round(Math.min(740, Math.max(0, s.x * 1280 - 270)) / 2) * 2;
  const cuts = { "visible-3": low + 0.03, "visible-1": low + 0.01, "cut-quarter": low - foot / 4, "cut-half": low - foot / 2, "cut-ankle": s.ankle, "cut-shin": s.ankle - (s.ankle - s.knee) / 3 };
  console.log(r.id, "foot", (foot * 100).toFixed(1), Object.entries(cuts).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}`).join("  "));
  for (const [k, c] of Object.entries(cuts)) { const o = join(out, `${r.id}__${k}.mp4`).replaceAll("\\", "/"), h = Math.round(Math.min(1, c) * H / 2) * 2;
    if (!existsSync(o)) execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(s.from), "-t", "3", "-i", join(clips, `${r.id}.mp4`), "-an", "-filter_complex", `[0:v]fps=15,crop=540:${h}:${x}:0,split[a][b];[b]reverse[r];[a][r]concat=n=2`, "-crf", "14", "-preset", "veryfast", "-pix_fmt", "yuv420p", o]); list.push(`${r.id}__${k}\t${o}`); }
}
for (const k of [0, 1, 2, 3]) writeFileSync(join(out, `list-${k}.tsv`), list.filter((_, i) => i % 4 === k).join("\n"));
