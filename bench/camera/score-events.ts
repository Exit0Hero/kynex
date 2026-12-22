// Local only. Pass eval-videos JSON and independent clip-ID keyed SequenceLabels JSON.
import { readFileSync } from "node:fs";
import { scoreRecorded } from "../src/recorded-events.ts";
const [results, labels] = process.argv.slice(2);
if (!results || !labels) throw Error("usage: node bench/camera/score-events.ts results.json annotations.json");
const rows = scoreRecorded(JSON.parse(readFileSync(results, "utf8")), JSON.parse(readFileSync(labels, "utf8")));
const pct = (a: number, b: number) => b ? Number((100 * a / b).toFixed(2)) : null;
for (const split of new Set(rows.map(r => r.split))) {
  const group = rows.filter(r => r.split === split);
  const refused = group.filter(r => !r.placed).length;
  for (const subset of ["all", "placed"]) {
    const clips = group.filter(r => subset === "all" || r.placed);
    const sum = (field: "tp" | "fp" | "fn" | "wrongClass") => clips.reduce((n, r) => n + r[field], 0);
    const tp = sum("tp"), fp = sum("fp"), fn = sum("fn");
    const negatives = clips.filter(r => r.negative);
    console.log(JSON.stringify({ split, subset, clips: clips.length, splitRefusalPct: pct(refused, group.length),
      tp, fp, fn, attemptPrecisionPct: pct(tp, tp + fp), attemptRecallPct: pct(tp, tp + fn),
      wrongClass: sum("wrongClass"), negativeClips: negatives.length,
      negativeFalseReps: negatives.reduce((n, r) => n + r.fp, 0) }));
  }
}
