// node bench/camera/measure-lunges.ts <clip.pf.json.gz> <annotations.json> <out.json>
// All real-person inputs and outputs stay outside git. No runtime camera changes.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { measureLungeRecording } from "../src/lunge-recording.ts";
const [clip, annotations, out] = process.argv.slice(2);
if (!clip || !annotations || !out) {
  console.error("usage: measure-lunges.ts <clip.pf.json.gz> <annotations.json> <out.json>");
  process.exit(2);
}
const result = measureLungeRecording(
  JSON.parse(gunzipSync(readFileSync(clip)).toString("utf8")),
  JSON.parse(readFileSync(annotations, "utf8")),
);
writeFileSync(out, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
console.log(`Measured ${result.observations.length} annotated frames; reference available: ${result.referenceAvailable}`);
