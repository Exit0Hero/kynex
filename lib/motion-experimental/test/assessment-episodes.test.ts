/**
 * Sprint 3 Day 2 (criteria bench/results/2026-12-31-sprint3-day2/CRITERIA.md): the assessment engine reads movement
 * episodes, so a limited range below the counting edge is measured. Rules S3-3 (L-2), D2-1, D2-2. SIMULATED (synthetic
 * poses); nothing here is a clinical accuracy. L-1 stays recorded as failed in assessment.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calibrate, compareToBaseline, makeRecord, protocolFor, protocolHash, summarise, trialsFromEpisodes, VIEW_LIMITS, viewLimitReason,
  type AssessmentRecord, type RecordContent,
} from "../src/assessment/index.ts";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import type { PoseFrame } from "../src/types.ts";
import { makeFrame, type PoseParams } from "./synthetic.ts";

const squat = getExercise("squat")!;
const abduction = getExercise("shoulder-abduction")!;
const DT = 1000 / 30;

function still(ms: number, p: PoseParams = {}, t0 = 0): PoseFrame[] {
  const out: PoseFrame[] = [];
  for (let t = t0; t < t0 + ms; t += DT) out.push(makeFrame(t, p));
  return out;
}
/** Same session shape as the Day 7 L-1 test: standing, then `n` cos reps to `peak`, 1 s rest between. */
function session(n: number, peak: number, at: (v: number, k: number) => PoseParams, cycleMs = 2400): PoseFrame[] {
  const frames = still(2500, at(0, 0));
  let t = 2500;
  for (let k = 0; k < n; k++) {
    for (const t0 = t; t < t0 + cycleMs; t += DT) frames.push(makeFrame(t, at(peak * (1 - Math.cos(2 * Math.PI * (t - t0) / cycleMs)) / 2, k)));
    for (const t1 = t; t < t1 + 1000; t += DT) frames.push(makeFrame(t, at(0, k)));
  }
  for (const t1 = t; t < t1 + 1500; t += DT) frames.push(makeFrame(t, at(0, n)));
  return frames;
}
const squats = (peak: number, n = 5) => session(n, peak, (v) => ({ kneeFlex: v }));
const raises = (peak: number, n = 6) => session(n, peak, (v, k) => (k % 2 ? { abdR: v } : { abdL: v }));

function episodeTrials(def: typeof squat, frames: PoseFrame[]) {
  const tr = new ExerciseTracker(def, { measurementEpisodes: true });
  for (const f of frames) tr.update(f);
  const r = tr.finish();
  return { reps: r.reps, ...trialsFromEpisodes(r.measurement!.episodes) };
}

async function record(def: typeof squat, frames: PoseFrame[], prev: AssessmentRecord | null) {
  const cal = calibrate(def, still(2000));
  const summaries = summarise(def.id, def.metric.unit, episodeTrials(def, frames).trials, cal);
  const protocol = protocolFor(def.id, { view: "front", laterality: def.laterality });
  const content: RecordContent = {
    kind: prev ? "weekly" : "baseline", week: prev ? prev.week + 1 : 0, createdAt: "2026-12-31T10:00:00Z",
    exerciseId: def.id, protocolId: protocol.id, protocolHash: await protocolHash(protocol), engineVersion: "test",
    calibration: { accepted: cal.accepted, reasons: cal.reasons, sides: cal.sides, turnDeg: cal.turnDeg, view: cal.view, shoulderToTorso: cal.shoulderToTorso },
    summaries, evidence: { tier: "SIMULATED", clinicallyValidated: false },
  };
  return makeRecord(content, prev);
}

// Same wording check as L-1 (assessment.test.ts), extended to episode trials.
const banned = /^(correct|safe|safety|good|normal|pass|passed|score|ok|quality|verdict)$/i;
const bannedValue = /\b(correct|safe|good form|normal|healthy|improv|worse|better)\b/i;
const walk = (v: unknown, path: string): string[] => {
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => [...(banned.test(k) && k !== "verdict" ? [`${path}.${k}`] : []), ...walk(x, `${path}.${k}`)]);
  return typeof v === "string" && bannedValue.test(v) ? [`${path}=${v}`] : [];
};

test("S3-3 (L-2): 40/50 deg squat and 80/90 deg arm raise are measured from episodes, short of target, with no correctness or safety wording", async () => {
  const cases = [[squat, squats(40), 40], [squat, squats(50), 50], [abduction, raises(80), 80], [abduction, raises(90), 90]] as const;
  for (const [def, frames, peak] of cases) {
    const { trials } = episodeTrials(def, frames);
    const sides = def.id === "squat" ? [...new Set(trials.map((t) => t.side))] : ["left", "right"];
    for (const side of sides) {
      const ts = trials.filter((t) => t.side === side);
      assert.ok(ts.length >= 3, `${def.id} ${peak} ${side}: ${ts.length} trials`);
      for (const t of ts) {
        assert.equal(t.reachedTarget, false, `${def.id} ${peak} ${side}`);
        assert.ok(t.activeRange !== null && Math.abs(t.activeRange - peak) <= 7.5, `${def.id} ${peak} ${side}: active range ${t.activeRange}`);
      }
    }
    const base = await record(def, frames, null);
    const cmp = compareToBaseline(base, await record(def, frames, base));
    assert.deepEqual(walk(trials, "trials"), []);
    assert.deepEqual(walk(base, "record"), []);
    assert.deepEqual(walk(cmp, "comparison"), []);
    assert.ok(cmp.sides.length > 0 && cmp.sides.every((s) => ["beyond-uncertainty", "within-uncertainty", "not-comparable"].includes(s.verdict)));
  }
});

test("D2-1: severely restricted movement (squat 10-40, arm raise 20-70) is measured inside its own uncertainty band", () => {
  const report: string[] = [];
  for (const [def, peaks, make] of [[squat, [10, 15, 20, 30, 40], (p: number) => squats(p, 3)], [abduction, [20, 30, 50, 70], (p: number) => raises(p, 6)]] as const) {
    for (const peak of peaks) {
      const { trials } = episodeTrials(def, make(peak));
      const sums = summarise(def.id, def.metric.unit, trials, calibrate(def, still(2000)));
      report.push(`${def.id} ${peak}: ${trials.length} trials, ranges ${trials.map((t) => t.activeRange!.toFixed(1)).join(" ")}`);
      if (peak < 10) continue;
      assert.ok(trials.length > 0, `${def.id} ${peak}: no trial`);
      for (const t of trials) {
        const band = sums.find((s) => s.side === t.side)!.uncertainty;
        assert.ok(Math.abs(t.activeRange! - peak) <= band, `${def.id} ${peak}: range ${t.activeRange} band ${band}`);
      }
    }
  }
  console.log(report.join("\n"));
});

test("D2-2: a still person gives no trial from episodes", () => {
  for (const def of [squat, abduction]) {
    const { trials } = episodeTrials(def, still(60_000));
    assert.equal(trials.length, 0, def.id);
  }
});

test("Day 2: not-measurable episodes give no trial and are counted by reason; counted reps stay linked", () => {
  const { trials, notMeasurable } = trialsFromEpisodes([
    { side: "left", status: "not-measurable", reason: "interrupted: identity doubt", startMs: 0, peakMs: 0, endMs: 900, startValue: null, peakValue: null, activeRange: null, noiseFloor: 2, minReliable: 6, frames: 27, measuredFrames: 10, reachedCountingTarget: null, links: [] },
    { side: "left", status: "measured", reason: null, startMs: 1000, peakMs: 1500, endMs: 2000, startValue: 5, peakValue: 95, activeRange: 90, noiseFloor: 2, minReliable: 6, frames: 30, measuredFrames: 30, reachedCountingTarget: true, links: ["counted"] },
  ]);
  assert.deepEqual(notMeasurable, { "interrupted: identity doubt": 1 });
  assert.equal(trials.length, 1);
  assert.equal(trials[0]!.reachedTarget, true);
  assert.deepEqual(trials[0]!.links, ["counted"]);
  const { reps, trials: big } = episodeTrials(squat, squats(90));
  assert.ok(reps.length >= 3 && big.filter((t) => t.links!.includes("counted")).length === reps.length, `${reps.length} reps`);
});

// Sprint 3 Day 3, S3-5b (criteria bench/results/2026-12-31-sprint3-day3/CRITERIA.md): the weekly assessment refuses a
// session outside the exercise's measured view limit; exercises without a limit are unchanged.
test("S3-5b: inside the view limit accepted; outside marked not usable with the view-limit reason; no limit = unchanged", () => {
  const trial = (turn: number | null) => [{ side: null, startMs: 0, start: 170, startSource: "rep-rest" as const, peak: 90, activeRange: 80, turnAtPeak: turn, confidence: "ok" as const, reachedTarget: true }];
  for (const [id, lim] of Object.entries(VIEW_LIMITS)) {
    const inside = summarise(id, "deg", trial(lim.maxTurn - 5), null)[0]!;
    assert.ok(!inside.reasons.some((r) => /view limit/.test(r)), `${id} inside: ${inside.reasons}`);
    const out = summarise(id, "deg", trial(lim.maxTurn + 15), null)[0]!;
    assert.equal(out.usable, false, id);
    assert.ok(out.reasons.some((r) => /outside this exercise's measured view limit/.test(r)), `${id}: ${out.reasons}`);
    assert.equal(viewLimitReason(id, -(lim.maxTurn + 15)) !== null, true, "sign of the turn does not matter");
    assert.equal(viewLimitReason(id, null), null, "unknown turn is not refused by this rule");
  }
  assert.equal(viewLimitReason("side-bend", 80), null);
  assert.ok(!summarise("elbow-flexion", "deg", trial(80), null)[0]!.reasons.some((r) => /view limit/.test(r)));
});
