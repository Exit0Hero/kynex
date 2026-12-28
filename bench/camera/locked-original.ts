// Day 7 (bench/results/2026-12-28-day7/CRITERIA.md): the original Kynex engine (lib/motion, its own smoother,
// placement on, no identity guard) on the same landmark files and map as eval-videos.ts. RECORDED VIDEO.
//   node bench/camera/locked-original.ts <poses dir> <map.tsv> <labels.tsv> <out.json>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parseCountLabels } from "../src/count-labels.ts";
import { runPipeline } from "../src/pipeline.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const [dir, mapPath, labelsPath, outPath] = process.argv.slice(2);
if (!dir || !mapPath || !labelsPath || !outPath) throw new Error("usage: locked-original.ts <poses dir> <map.tsv> <labels.tsv> <out.json>");
const labels = parseCountLabels(readFileSync(labelsPath, "utf8"));
const rows: { id: string; exercise: string; split: string; full: number; label: number | null; countErr: number | null; error?: string }[] = [];
for (const line of readFileSync(mapPath, "utf8").split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l && !l.startsWith("#"))) {
  const [id, ex, split] = line.split("\t") as [string, string, string];
  const p = join(dir, `${id}.pf.json.gz`);
  if (!existsSync(p) || ex === "-") continue;
  const j = JSON.parse(gunzipSync(readFileSync(p)).toString()) as { frames: number[][] };
  const frames: (PoseFrame | null)[] = j.frames.map((a) => (a.length <= 1 ? null : unpackDiagFrame(a)));
  const ref = labels.get(id);
  const label = ref?.reportOnly ? null : ref?.reps ?? null;
  try {
    const out = runPipeline(ex, frames, { engine: "original", placement: true });
    const full = out.reps.filter((r) => r.full).length;
    rows.push({ id, exercise: ex, split, full, label, countErr: label === null ? null : full - label });
  } catch (e) {
    rows.push({ id, exercise: ex, split, full: 0, label, countErr: label === null ? null : -label, error: String(e) });
  }
}
writeFileSync(outPath, JSON.stringify(rows, null, 1));
console.log(`${rows.length} clips; errors: ${rows.filter((r) => r.error).map((r) => `${r.id} (${r.error})`).join(", ") || "none"}`);
