// Foot-visibility test, step 2: cut the real video at heights fixed in bench/results/2027-01-01-toe-check/CRITERIA.md.
//   node bench/camera/foot-crops/cut.mjs <crops.json> <out dir> <shards>   writes <id>__<cut>.mp4 and list-<n>.tsv
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [src, out, shards] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
// Lowest visible point of the feet, read by eye from the picture, % of height.
const LOW = {
  "dr-bicep-curls-9": 87.6, "dr-neck-lateral-flexion-1": 95.4, "dr-shoulder-abduction-3": 86.7, "dr-shoulder-flexion-1": 90.2,
  "dr-shoulder-flexion-2": 94, "dr-shoulder-flexion-4": 96, "dr-squat-5": 82.1, "own-ex-2": 81.5, "own-ex-3": 81.6, "own-ex-4": 82.8,
  "own-ex-5": 84.5, "own-ex-6": 84.5,
};
const lists = Array.from({ length: Number(shards) }, () => []);
let n = 0;
for (const r of JSON.parse(readFileSync(src, "utf8"))) {
  if (!LOW[r.id]) continue;
  const low = LOW[r.id] / 100, foot = low - r.ankle;
  const cuts = {
    "visible-3": low + 0.03, "visible-1": low + 0.01, "cut-quarter": low - foot / 4, "cut-half": low - foot / 2,
    "cut-ankle": r.ankle, "cut-shin": r.ankle - (r.ankle - r.knee) / 3,
  };
  console.log(r.id, "foot", (foot * 100).toFixed(1), Object.entries(cuts).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}`).join("  "));
  for (const [k, c] of Object.entries(cuts)) {
    const file = join(out, `${r.id}__${k}.mp4`).replaceAll("\\", "/");
    const graph = `[0:v]fps=15,crop=trunc(iw/2)*2:trunc(ih*${Math.min(1, c)}/2)*2:0:0,split[a][b];[b]reverse[r];[a][r]concat=n=2`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(r.from), "-t", "3", "-i", r.video, "-an", "-filter_complex", graph, "-crf", "14", "-preset", "veryfast", "-pix_fmt", "yuv420p", file]);
    lists[n++ % lists.length].push(`${r.id}__${k}\t${file}`);
  }
}
lists.forEach((l, i) => writeFileSync(join(out, `list-${i}.tsv`), l.join("\n")));
