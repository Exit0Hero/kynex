// DEVELOPMENT ONLY: replays saved landmarks of real recordings through the mobility measurer. No reference angles exist
// for these clips, so this shows plausibility only, never accuracy.
//   node bench/mobility/replay.ts <dir with *.pf.json.gz> <map.tsv>
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { MobilityMeasurer, type MobilityStep } from "../../lib/motion-experimental/src/mobility/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";

const [dir, map] = process.argv.slice(2);
if (!dir || !map) { console.error("usage: replay.ts <dir> <map.tsv>"); process.exit(2); }
const STEPS: Record<string, MobilityStep[]> = {
  "neck-side-bend": [{ joint: "neck", side: null }],
  "neck-rotation": [{ joint: "neck", side: null }],
  "shoulder-flexion": [{ joint: "shoulder", side: "left" }, { joint: "shoulder", side: "right" }],
};
for (const line of readFileSync(map, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const [id, ex] = line.split("\t");
  const file = join(dir, `${id}.pf.json.gz`);
  if (!ex || !STEPS[ex] || !existsSync(file)) continue;
  const j = JSON.parse(gunzipSync(readFileSync(file)).toString()) as { frames: number[][] };
  for (const step of STEPS[ex]) {
    const m = new MobilityMeasurer(step), smooth = new PoseSmoother();
    const blocks: Record<string, number> = {};
    for (const raw of j.frames) {
      const f = unpackDiagFrame(raw);
      const live = m.update(f ? smooth.apply(f) : null, f?.t ?? raw[0]);
      const k = live.block ?? live.phase;
      blocks[k] = (blocks[k] ?? 0) + 1;
    }
    const s = m.snapshot();
    console.log(id, step.joint, step.side ?? "", "| tries", s.tries.map((t) => `${t.side?.[0] ?? ""}${t.angle}`).join(" ") || "none", "| missed", s.missed, "|", JSON.stringify(blocks));
  }
}
