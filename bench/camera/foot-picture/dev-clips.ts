// Development recordings only (bench/data-split.json): where could the foot check change anything?  node dev-clips.ts <poses dir> [dir of .foot.json for the ones that differ]
import { existsSync, readFileSync } from "node:fs"; import { join } from "node:path"; import { gunzipSync } from "node:zlib";
import { run } from "./score.ts";
const [dir, read] = process.argv.slice(2) as [string, string?], dev = JSON.parse(readFileSync(new URL("../../data-split.json", import.meta.url), "utf8")).development as string[];
const ex = (id: string) => (/lunge/.test(id) ? "forward-lunge" : /squat/.test(id) ? "squat" : /bridge/.test(id) ? "glute-bridge" : /abduction/.test(id) ? "shoulder-abduction" : "shoulder-flexion"), s = (x: number | null) => (x === null ? "no" : x.toFixed(1)), none = [{ rows: [], shin: 0.2 }, { rows: [], shin: 0.2 }];
const labels = new Map(readFileSync(new URL("../../development-labels.tsv", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => [l.split("\t")[0]!, l.split("\t")[1]!]));
console.log("| Recording | Exercise | By eye | Today: start, count | New rule | No ankle line |\n|---|---|---|---|---|---|");
for (const id of dev) { const p = join(dir, `${id}.pf.json.gz`); if (!existsSync(p)) { console.log(`| ${id} | not read |`); continue; }
  const rows = (JSON.parse(gunzipSync(readFileSync(p)).toString()).frames as number[][]).map((a) => ({ t: a[0]!, H: 720, pf: a.length > 1 ? a : null, feet: none })), show = (r: ReturnType<typeof run>) => `${s(r.start)}, ${r.full}+${r.short}`, a = show(run(rows, "today", ex(id))), c = show(run(rows, "no line", ex(id))), q = read && join(read, `${id}.foot.json`);
  console.log(`| ${id} | ${ex(id)} | ${labels.get(id) ?? "-"} | ${a} | ${a === c ? "same by logic" : q && existsSync(q) ? show(run(JSON.parse(readFileSync(q, "utf8")), "either", ex(id))) : "**to read**"} | ${c} |`); }
