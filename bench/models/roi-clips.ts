// Per-clip person regions for the MoveNet runs (?roi=primary): reads the MediaPipe pf files (directory argv[2]) and the
// clip list (argv[3] = id<TAB>path), writes artifacts/web/public/zz-devdata/roi-<id>.json aligned to the extracted PNG
// index (fps 15, frame k <-> f<k+1>.png). Same rule as roiAround() in lib/motion-experimental/src/secondary/adapters.ts.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { roiAround } from "../../lib/motion-experimental/src/secondary/adapters.ts";
const [pfDir, list, devdata = "artifacts/web/public/zz-devdata"] = process.argv.slice(2);
for (const line of readFileSync(list!, "utf8").trim().split("\n")) {
  const id = line.split("\t")[0]!;
  const pf = JSON.parse(gunzipSync(readFileSync(join(pfDir!, `${id}.pf.json.gz`))).toString()) as { frames: number[][] };
  const n = readdirSync(join(devdata, id)).filter((f) => f.endsWith(".png")).length;
  const rois: (ReturnType<typeof roiAround> | null)[] = Array.from({ length: n }, () => null);
  for (const f of pf.frames) {
    if (f.length < 2 + 33 * 5) continue;
    const k = Math.round((f[0]! / 1000) * 15);
    if (k >= n) continue;
    const pts = Array.from({ length: 33 }, (_, i) => ({ x: f[2 + 5 * i]!, y: f[3 + 5 * i]!, z: 0, visibility: f[5 + 5 * i]! }));
    rois[k] = roiAround(pts, f[1]!);
  }
  writeFileSync(join(devdata, `roi-${id}.json`), JSON.stringify(rois));
  console.log(id, n, rois.filter(Boolean).length);
}
