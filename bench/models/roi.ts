// Writes artifacts/web/public/zz-devdata/roi-<set>.json: per frame, the square person region from MediaPipe Full's
// landmarks (same rule as roiAround() in lib/motion-experimental/src/secondary/adapters.ts), for ?roi=primary runs.
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { roiAround } from "../../lib/motion-experimental/src/secondary/adapters.ts";
const here = dirname(fileURLToPath(import.meta.url));
const dims: Record<string, [number, number]> = { squats: [720, 1280], pose1: [576, 576] };
for (const set of Object.keys(dims)) {
  const r = JSON.parse(readFileSync(join(here, "..", "out", "models", `mp-full-${set}-CPU.json`), "utf8")) as { frames: { pts: number[][] | null }[] };
  const [W, H] = dims[set]!;
  const rois = r.frames.map((f) => (f.pts ? roiAround(f.pts.map(([x, y, v]) => ({ x: x! / W, y: y! / H, z: 0, visibility: v! })), W / H) : null));
  writeFileSync(join(here, "..", "..", "artifacts", "web", "public", "zz-devdata", `roi-${set}.json`), JSON.stringify(rois));
  console.log(set, rois.filter(Boolean).length, "rois");
}
