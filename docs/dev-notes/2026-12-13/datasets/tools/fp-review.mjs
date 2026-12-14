// Evidence review of "potential false positives" (full reps in videos not classed Suitable). No labels exist, so
// nothing here is confirmed. Separates pose-model limits (person/visibility) from movement-engine questions.
// usage: node tools/fp-review.mjs  -> reports/fp-review-<date>.md
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "D:/dev/kynex-datasets", ix = JSON.parse(readFileSync(`${ROOT}/index.json`, "utf8"));
const L = ["# Potential false positives: evidence review (" + new Date().toISOString().slice(0, 10) + ")", "",
  "No independent labels: none of these is a confirmed false positive. 'Pose-model limit' = the person or landmarks were",
  "poorly detected, so any count is doubtful whatever the engine does. 'Engine question' = detection was good, so the",
  "count depends on the engine's own gates (e.g. it accepted a view the triage heuristic calls wrong).", "",
  "| video | exercise | triage seen / needed | person | visibility | engine view accepted | exp full | orig full | attribution |", "|---|---|---|---|---|---|---|---|---|"];
const sum = { pose: 0, engine: 0, reps: 0 };
for (const [id, v] of Object.entries(ix.videos)) {
  const x = v.result, o = v.resultOriginal; if (!x || x.error || !x.full) continue;
  const s = x.suitability ?? {}; if (s.suitable) continue;
  const det = x.withPerson / Math.max(1, x.frames), vis = x.metrics?.meanVisibility ?? 0;
  const st = x.metrics?.statusFrames ?? {}, tot = Object.values(st).reduce((a, b) => a + b, 0), acc = tot ? 1 - (st["wrong-view"] ?? 0) / tot : 0;
  const pose = det < 0.5 || vis < 0.6;
  const why = pose ? "pose-model limit (detection " + Math.round(det * 100) + " %, visibility " + vis + ")"
    : s.viewObserved !== s.prescribedView ? "engine question: engine view gate accepted " + Math.round(acc * 100) + " % of frames that triage calls " + s.viewObserved + " (triage is a 2D heuristic; gate uses 3D body turn)"
    : "engine question: position/interruption flags; exercise not human-checked";
  sum[pose ? "pose" : "engine"] += x.full; sum.reps += x.full;
  L.push(`| ${id} | ${v.exercise} | ${s.viewObserved}/${s.positionObserved} vs ${s.prescribedView}/${s.prescribedPosition} | ${Math.round(det * 100)} % | ${vis} | ${Math.round(acc * 100)} % | ${x.full} | ${o && !o.error ? o.full : "-"} | ${why} |`);
}
L.push("", `Total ${sum.reps} full reps: ${sum.pose} attributable to pose-model detection limits, ${sum.engine} open engine questions.`,
  "Next evidence needed: a human check of each video's exercise and an independent rep count (thumbnail sheets in reports/thumbs/).");
const f = `${ROOT}/reports/fp-review-${new Date().toISOString().slice(0, 10)}.md`; writeFileSync(f, L.join("\n")); console.log(f, JSON.stringify(sum));
