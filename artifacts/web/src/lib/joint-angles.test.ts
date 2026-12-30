/**
 * Report mockup v2 (approved 31 Dec 2026): joint angles from the saved track, shown only for clearly seen movements.
 * Synthetic poses through the real track encoder/decoder. SIMULATED; not clinically validated.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { angleSeries, jointsFor, labelsAt, seenStats, wordFor } from "./joint-angles.ts";
import type { SavedEpisode } from "./measurement-report.ts";
import { decodeTrack, TrackRecorder } from "./track.ts";

const DT = 1000 / 30;
function trackOf(abd: (t: number) => number, ms = 6000) {
  const rec = new TrackRecorder();
  for (let t = 0; t <= ms; t += DT) rec.add(makeFrame(t, { abdL: abd(t) }) as never);
  return decodeTrack(rec.encode()!);
}
const ep = (startMs: number, endMs: number, reliable: boolean, side: "left" | "right" = "left"): SavedEpisode => ({
  set: 1, side, status: "measured", reason: null, startMs, peakMs: (startMs + endMs) / 2, endMs, startValue: 0, peakValue: 60, activeRange: 60,
  reachedCountingTarget: false, links: [], visibility: reliable ? "fully-seen" : "partly-seen", turnAtPeak: 0, confidence: reliable ? 1 : 0.4, reliable, exclusions: reliable ? [] : ["joints partly hidden during the movement"],
});
// Left arm up to 60 deg between 1 s and 3 s (peak at 2 s), and again between 4 s and 6 s.
const abd = (t: number) => (t >= 1000 && t <= 3000 ? 60 * Math.sin((Math.PI * (t - 1000)) / 2000) : t >= 4000 && t <= 6000 ? 60 * Math.sin((Math.PI * (t - 4000)) / 2000) : 0);

test("joints labelled follow the exercise's camera rules, plus trunk lean", () => {
  const arm = jointsFor("shoulder-abduction").map((j) => `${j.key}:${j.side}`);
  assert.ok(arm.includes("shoulder:left") && arm.includes("shoulder:right") && arm.includes("trunk:null"));
  const squat = jointsFor("squat").map((j) => j.key);
  assert.ok(squat.includes("knee"));
});

test("shoulder angle from the track is close to the synthetic angle at the peak", () => {
  const tr = trackOf(abd);
  const l = labelsAt(tr, [ep(1000, 3000, true)], "shoulder-abduction", 2000).find((x) => x.key === "shoulder" && x.side === "left")!;
  assert.equal(l.state, "seen");
  assert.ok(Math.abs(l.value! - 60) <= 5, `got ${l.value}`);
  assert.equal(l.word, "raised");
});

test("no number unless the movement was clearly seen: not seen in an unclear movement, none between movements", () => {
  const tr = trackOf(abd);
  const eps = [ep(1000, 3000, true), ep(4000, 6000, false)];
  const at = (ms: number) => labelsAt(tr, eps, "shoulder-abduction", ms).find((x) => x.key === "shoulder" && x.side === "left")!;
  assert.deepEqual([at(5000).value, at(5000).word, at(5000).state], [null, "not seen", "not-seen"]);
  assert.deepEqual([at(3500).value, at(3500).state], [null, "between"]);
  // Trunk lean is shown only while a clearly seen movement is under way.
  const trunk = (ms: number) => labelsAt(tr, eps, "shoulder-abduction", ms).find((x) => x.key === "trunk")!;
  assert.equal(trunk(2000).state, "seen");
  assert.equal(trunk(5000).value, null);
});

test("graph: only inside movements; max and average from clearly seen parts only", () => {
  const tr = trackOf((t) => (t >= 4000 && t <= 6000 ? 1.5 * abd(t) : abd(t)));
  const runs = angleSeries(tr, [ep(1000, 3000, true), ep(4000, 6000, false)], "shoulder", "left");
  assert.equal(runs.length, 2);
  assert.ok(runs.flat().every((p) => (p.ms >= 1000 && p.ms <= 3000) || (p.ms >= 4000 && p.ms <= 6000)));
  const st = seenStats(runs)!;
  assert.ok(st.max < 66, `the 90 deg unclear movement must not set the max (got ${st.max})`);
  assert.ok(st.maxMs >= 1000 && st.maxMs <= 3000);
  assert.equal(seenStats(angleSeries(tr, [ep(4000, 6000, false)], "shoulder", "left")), null);
});

test("words describe, never judge", () => {
  for (const k of ["shoulder", "elbow", "hip", "knee", "trunk"] as const)
    for (const d of [0, 30, 90, 170]) assert.doesNotMatch(wordFor(k, d), /good|bad|correct|safe|normal|better|worse/i);
});
