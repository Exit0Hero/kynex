// The existing cut and whole versions (make-cuts.mjs) under other light, contrast, floor and shoe colours, made by computer.  node conditions.mjs <cuts dir> <out dir>
import { execFileSync } from "node:child_process"; import { mkdirSync, readdirSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const [src, out] = process.argv.slice(2), KINDS = ["visible-3", "visible-1", "cut-quarter", "cut-half", "cut-ankle", "cut-shin"];
const C = { // fixed before running
  dim: "eq=brightness=-0.12:contrast=0.45:gamma=0.75,noise=alls=14:allf=t", // evening room: dark, flat, grainy
  bright: "eq=brightness=0.22:contrast=1.25", // window light, washed out
  lowcontrast: "eq=contrast=0.35:brightness=0.02", // shoes and floor close together
  inverted: "negate", // dark shoes become pale and pale floor dark: the colour contrast the other way round
  warm: "colorbalance=rm=.35:bm=-.35:rs=.3:bs=-.3", // lamp light, wooden-floor colour
};
mkdirSync(out, { recursive: true }); const list = [];
for (const f of readdirSync(src).filter((x) => x.endsWith(".mp4"))) { const [id, k] = f.replace(".mp4", "").split("__"); if (!KINDS.includes(k)) continue;
  for (const [c, v] of Object.entries(C)) { const d = join(out, c); mkdirSync(d, { recursive: true }); const o = join(d, f).replaceAll("\\", "/"); execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(src, f), "-t", "3", "-an", "-vf", v, "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p", o]); list.push([c, `${id}__${k}\t${o}`]); } }
for (const c of Object.keys(C)) writeFileSync(join(out, `${c}.tsv`), list.filter((x) => x[0] === c).map((x) => x[1]).join("\n"));
console.log(list.length);
