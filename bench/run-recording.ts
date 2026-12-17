/**
 * One app diagnostics run: browser latency and availability, and (with --labels) counting scored against a person's
 * labels. Labels are reference-relative: agreement with the annotator, never clinical accuracy.
 *
 *   node bench/run-recording.ts --diag run.json --exercise squat [--labels labels.json] [--device "phone model"]
 *     [--evidence PHYSICAL|RECORDED_REFERENCE|RECORDED_NO_REFERENCE] [--name my-run]
 *
 * labels.json: { "exercise": "squat", "source": "human-annotator", "stationary": [], "reps": [ { "kind": "full",
 *   "startMs": 1200, "peakMs": 2100, "endMs": 3000, "side": null } ] }  (times on the diag run's frame clock)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { diagFrames, summariseDiag, type DiagRunJson } from "./src/diag.ts";
import { runPipeline } from "./src/pipeline.ts";
import { aggregate, scoreSequence } from "./src/score.ts";
import type { SequenceLabels } from "./src/labels.ts";
import { gitCommit, type EvidenceTier, type RunMeta } from "./src/meta.ts";
import { AGG_HEADER, AGG_RULE, aggRow, metaBlock } from "./src/report.ts";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ""), process.argv[i + 1] ?? "");
const diagPath = args.get("diag");
const exercise = args.get("exercise");
if (!diagPath || !exercise) throw new Error("--diag and --exercise are required");
const run = JSON.parse(readFileSync(diagPath, "utf8")) as DiagRunJson;
const sum = summariseDiag(run);
const labels = args.get("labels") ? (JSON.parse(readFileSync(args.get("labels")!, "utf8")) as SequenceLabels) : null;
if (sum.engine !== "original" && sum.engine !== "experimental") throw Error("Unknown recorded engine");
if (labels && (labels.exercise !== exercise || labels.source !== "human-annotator"))
  throw Error("Use matching human annotations for recorded scoring");
if (args.has("evidence") && !["PHYSICAL", labels ? "RECORDED_REFERENCE" : "RECORDED_NO_REFERENCE"].includes(args.get("evidence")!))
  throw Error("Evidence tier inconsistent with recording");
const frames = diagFrames(run);
if (!frames.some(Boolean)) throw Error("No replayable MR5 poses");
const out = runPipeline(exercise, frames, { engine: sum.engine, placement: true });
const meta: RunMeta = {
  commit: gitCommit(),
  evidence: (args.get("evidence") as EvidenceTier) ?? (labels ? "RECORDED_REFERENCE" : "RECORDED_NO_REFERENCE"),
  device: args.get("device") ?? "unknown (give --device)",
  browser: sum.ua,
  model: "pose_landmarker_full",
  backend: sum.backend,
  resolution: sum.resolution,
  engine: sum.engine,
  switches: sum.switches ?? {},
  pipeline: `replay: ${sum.engine} default smoother and tracker with placement (capture switches are descriptive)`,
  dataset: diagPath,
  createdAt: new Date().toISOString(),
};
const lines = [
  `# Recording benchmark: ${args.get("name") ?? diagPath}`, "", metaBlock(meta), "",
  "## Browser timing (proxy; excludes camera exposure and read-out)",
  `- Duration ${sum.durationS.toFixed(1)} s · processed ${sum.processedFps.toFixed(1)} fps · with pose ${sum.poseFps.toFixed(1)} fps`,
  `- Inference median ${sum.inferMs.median.toFixed(1)} ms, p95 ${sum.inferMs.p95.toFixed(1)} ms`,
  `- Processing (start to drawn) median ${sum.processingMs.median.toFixed(1)} ms, p95 ${sum.processingMs.p95.toFixed(1)} ms`,
  sum.captureToRenderMs ? `- Capture to drawn median ${sum.captureToRenderMs.median.toFixed(1)} ms, p95 ${sum.captureToRenderMs.p95.toFixed(1)} ms (n ${sum.captureToRenderMs.n}, ${sum.captureToRenderMs.source})` : "- Capture to drawn: not measurable (no capture timestamps on this browser)",
  `- Tracking interruptions (> 500 ms without a pose): ${sum.interruptions.count}, ${sum.interruptions.totalS.toFixed(1)} s · long tasks > 50 ms: ${sum.longTasksOver50ms}`,
  "", "## Counting (replay)",
  `- Replayed reps: ${out.reps.filter((r) => r.full).length} full, ${out.reps.filter((r) => !r.full).length} partial`,
];
if (labels) lines.push("", AGG_HEADER, AGG_RULE, aggRow("labelled", aggregate([scoreSequence(out, labels)])));
else lines.push("- No labels: counts are engine behaviour, not accuracy.");
const outDir = join(dirname(fileURLToPath(import.meta.url)), "out");
mkdirSync(outDir, { recursive: true });
const name = args.get("name") ?? "recording";
writeFileSync(join(outDir, `${name}.md`), lines.join("\n") + "\n");
writeFileSync(join(outDir, `${name}.json`), JSON.stringify({ meta, timing: sum, reps: out.reps }, null, 1));
console.log(lines.join("\n"));

