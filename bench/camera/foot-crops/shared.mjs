// Do two recordings share identical readings, or does one change picture shape midway? Either means pictures were mixed up
// during extraction (browser picture cache, found 1 Jan 2027). node bench/camera/foot-crops/shared.mjs <poses dir> [older dir to compare]
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
const [dir, older] = process.argv.slice(2), seen = new Map(), bad = [], changed = [];
const frames = (d, x) => JSON.parse(gunzipSync(readFileSync(join(d, x)))).frames;
const files = readdirSync(dir).filter((x) => x.endsWith(".pf.json.gz"));
for (const x of files) {
  const fr = frames(dir, x), per = {};
  for (const a of fr) {
    if (a.length < 2) continue;
    const h = createHash("md5").update(JSON.stringify(a.slice(1))).digest("hex"), o = seen.get(h);
    if (o && o !== x) per[o] = (per[o] ?? 0) + 1; else seen.set(h, x);
  }
  for (const [o, k] of Object.entries(per)) if (k > 2) bad.push(`${x} = ${o} x${k}`);
  if (new Set(fr.filter((a) => a.length > 1).map((a) => a[1])).size > 1) bad.push(`${x} changes picture shape`);
  if (older && existsSync(join(older, x))) {
    const b = frames(older, x), n = Math.min(fr.length, b.length);
    const off = Array.from({ length: n }, (_, i) => i).filter((i) => fr[i].length !== b[i].length || (fr[i].length > 1 && [11, 12, 23, 24, 25, 26, 27, 28].some((k) => Math.abs(fr[i][3 + k * 5] - b[i][3 + k * 5]) > 0.05)));
    if (off.length) changed.push(`${x.replace(".pf.json.gz", "")} ${off.length} of ${n} pictures (first ${(off[0] / 15).toFixed(1)} s, last ${(off.at(-1) / 15).toFixed(1)} s)`);
  }
}
console.log(`${files.length} files; mixed up: ${bad.length ? bad.join("; ") : "none"}`);
if (older) console.log(`differ from the older readings by more than 5 % of the height: ${changed.length}\n  ${changed.join("\n  ")}`);
