/**
 * Sprint 3 Day 5 (criteria bench/results/2026-12-31-sprint3-day5/CRITERIA.md), S3-8c and S3-8d: each of the five weekly
 * verdicts, the "engineering estimate" label, no adherence input, insufficient confidence instead of a change.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeRecord, MDC95, weeklyVerdicts, type AssessmentRecord, type SideSummary } from "../src/assessment/index.ts";
import { reliabilityOf } from "../src/reliability.ts";

const EX = "test-exercise-day5";
MDC95[EX] = { deg: 5, tier: "SIMULATED", clinicallyValidated: false, source: "unit test" };

const summary = (median: number | null, trials = 6, usable = true): SideSummary => ({
  side: "left", trials, start: null, peak: { median: 0, sd: 0, min: 0, max: 0, n: trials },
  activeRange: median === null ? null : { median, sd: 1, min: median - 1, max: median + 1, n: trials },
  uncertainty: 6.5, uncertaintySource: "simulated-envelope", reliability: reliabilityOf("squat", 0), usable, reasons: usable ? [] : ["view outside limit"], clinicallyValidated: false,
});
async function chain(values: (number | null)[], o: { view?: "front" | "side"; hash?: string } = {}): Promise<AssessmentRecord[]> {
  const out: AssessmentRecord[] = [];
  for (const [i, v] of values.entries()) {
    out.push(await makeRecord({
      kind: i ? "weekly" : "baseline", week: i, createdAt: `2026-12-${10 + i}T10:00:00Z`, exerciseId: EX, protocolId: "p", protocolHash: i && o.hash ? o.hash : "h", engineVersion: "test",
      calibration: { accepted: true, reasons: [], sides: [], turnDeg: 0, view: i && o.view ? o.view : "front", shoulderToTorso: null },
      summaries: [summary(v)], evidence: { tier: "SIMULATED", clinicallyValidated: false },
    }, out.at(-1) ?? null));
  }
  return out;
}
const verdict = async (values: (number | null)[], o = {}) => { const [b, ...w] = await chain(values, o); return weeklyVerdicts(b!, w)[0]!; };

test("S3-8c: each of the five verdicts", async () => {
  assert.equal((await verdict([50, 58])).verdict, "improvement");
  assert.equal((await verdict([50, 53])).verdict, "stable");
  assert.equal((await verdict([50, 44])).verdict, "possible deterioration");
  assert.equal((await verdict([50, 58, 59, 58])).verdict, "possible plateau", "earlier change, last three within MDC");
  assert.equal((await verdict([50, null])).verdict, "insufficient confidence");
});

test("S3-8c: improvement needs the latest to have moved from two weeks before; otherwise plateau rules apply", async () => {
  assert.equal((await verdict([50, 52, 54, 60])).verdict, "improvement");
  assert.equal((await verdict([50, 57, 58, 59])).verdict, "possible plateau");
});

test("S3-8c: every verdict is labelled an engineering estimate, SIMULATED, not clinically validated, with its numbers and reason", async () => {
  for (const vals of [[50, 58], [50, 53], [50, 44], [50, 58, 59, 58], [50, null]]) {
    const v = await verdict(vals);
    assert.equal(v.label, "engineering estimate");
    assert.equal(v.tier, "SIMULATED");
    assert.equal(v.clinicallyValidated, false);
    assert.ok(v.reason.length > 0);
    assert.doesNotMatch(v.reason, /\b(correct|safe|good|normal|better|worse|healthy)\b/i);
  }
});

test("S3-8d: no usable measurement, too few trials, another view or protocol, or no MDC: insufficient confidence, never a change", async () => {
  const [b, w] = await chain([50, 70]);
  const few = { ...w!, summaries: [summary(70, 2)] } as AssessmentRecord;
  assert.equal(weeklyVerdicts(b!, [few])[0]!.verdict, "insufficient confidence");
  const unusable = { ...w!, summaries: [summary(70, 6, false)] } as AssessmentRecord;
  assert.equal(weeklyVerdicts(b!, [unusable])[0]!.verdict, "insufficient confidence");
  assert.equal((await verdict([50, 70], { view: "side" })).verdict, "insufficient confidence");
  assert.equal((await verdict([50, 70], { hash: "other" })).verdict, "insufficient confidence");
  const [b2, w2] = await chain([50, 70]);
  assert.equal(weeklyVerdicts({ ...b2!, exerciseId: "no-mdc-exercise" } as AssessmentRecord, [w2!])[0]!.verdict, "insufficient confidence");
});

test("S3-8c: adherence is not an input (only measurement records are; missing sessions change nothing)", async () => {
  // The function takes records only: a week with no session simply has no record; the verdict depends on the values.
  assert.equal(weeklyVerdicts.length, 2);
  const a = await verdict([50, 58]);
  const [b, , w3] = await chain([50, 40, 58]);
  const skipped = weeklyVerdicts(b!, [w3!])[0]!;
  assert.equal(skipped.verdict, a.verdict);
});
