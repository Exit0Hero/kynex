import assert from "node:assert/strict";
import { test } from "node:test";
import { analyseFrame, frameAt, summarise, toCsv, toJson, LAB_FORMAT, LIMITATIONS, type LabFrame, type LabMeta } from "./session.ts";
import { angle2d } from "./draw.ts";
import { project } from "./skeleton3d.ts";
import { ViewTracker } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../../lib/motion-experimental/test/synthetic.ts";

const lf = (t: number, v: number | null, extra: Partial<LabFrame> = {}): LabFrame => ({ t, img: [], wld: null, suspect: [], view: "front", viewConfidence: 1, available: v !== null, p: { "left knee flexion": v }, why: v === null ? ["not observed: 25"] : [], ...extra });

test("frameAt returns the last frame at or before t", () => {
  const fs = [lf(0, 1), lf(33, 2), lf(66, 3)];
  assert.equal(frameAt(fs, -1), null);
  assert.equal(frameAt(fs, 40)!.t, 33);
  assert.equal(frameAt(fs, 1000)!.t, 66);
});

test("summarise: availability, range, peak rate and cycles from available frames only", () => {
  const fs: LabFrame[] = [];
  for (let k = 0; k < 300; k++) { const t = k * 33; fs.push(lf(t, k % 50 === 7 ? null : 5 + 85 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 2000)))); }
  const s = summarise(fs, "left knee flexion");
  assert.ok(s.availability > 0.97 && s.availability < 1);
  assert.ok(Math.abs(s.max! - 90) < 1 && Math.abs(s.min! - 5) < 1);
  assert.equal(s.cycles, 5, "5 excursions out and back home in 9.9 s of a 2 s cycle (the 5th returns below the 20% band at 9.9 s)");
  assert.ok(s.peakRate! > 100 && s.peakRate! < 160, String(s.peakRate)); // max slope 85*pi/2 = 134 deg/s
});

test("CSV: unavailable values are empty (never filled), cells with commas are quoted", () => {
  const csv = toCsv([lf(0, 10), lf(33, null, { why: ["needs side view, camera sees front", "x"] })], ["left knee flexion"]);
  const lines = csv.trim().split("\n");
  assert.equal(lines[0], "t_ms,view,view_confidence,measurement_available,suspect_joints,left knee flexion,unavailable_reasons");
  assert.match(lines[2]!, /^33,front,1,false,,,"needs side view, camera sees front; x"$/);
});

test("JSON export carries format, limitations and per-proxy summaries", () => {
  const meta: LabMeta = { format: LAB_FORMAT, id: "x", createdAt: "2026-12-10T00:00:00Z", exercise: null, mirrored: true, aspect: 4 / 3, engine: "experimental", switches: "{}", appBuild: "t", durationMs: 33, limitations: LIMITATIONS };
  const j = JSON.parse(toJson(meta, [lf(0, 10), lf(33, 20)]));
  assert.equal(j.format, LAB_FORMAT);
  assert.ok(j.limitations.length >= 4);
  assert.equal(j.summaries[0].range, 10);
  assert.equal(j.frames.length, 2);
});

test("analyseFrame: proxies not observable in the current view are stored as null, with reasons", () => {
  const f = makeFrame(0, { kneeFlex: 60 }); // front view
  const view = new ViewTracker({ stable: true }).update(f);
  const { frame } = analyseFrame(f as never, 0, view, [23, 25, 27], "side");
  assert.ok(Math.abs(frame.p["left knee flexion"]! - 60) < 3);
  assert.equal(frame.p["left ankle dorsiflexion proxy"], null, "needs a side view: not filled in");
  assert.equal(frame.available, false);
  assert.ok(frame.why.some((w) => /side view/.test(w)));
});

test("2D overlay angle and 3D projection", () => {
  const img = [[0.5, 0.2, 1], [0.5, 0.5, 1], [0.8, 0.5, 1]];
  assert.ok(Math.abs(angle2d(img, [0, 1, 2], 1)! - 90) < 1e-6);
  assert.equal(angle2d([[0.5, 0.2, 0.1], ...img.slice(1)], [0, 1, 2], 1), null, "unobserved joint -> no angle");
  const p = project([1, 0, 0], { yaw: Math.PI / 2, pitch: 0, zoom: 1 }, 100, 0, 0);
  assert.ok(Math.abs(p.x) < 1e-9, "a 90 deg yaw turns +x into depth");
});

test("summarise: no cycles counted over a range too small to mean movement", () => {
  const fs: LabFrame[] = [];
  for (let k = 0; k < 100; k++) fs.push({ ...lf(k * 33, null), p: { "left knee alignment (frontal, 2D)": 0.01 * Math.sin(k), "left knee flexion": 2 * Math.sin(k) }, available: true });
  assert.equal(summarise(fs, "left knee alignment (frontal, 2D)").cycles, 0);
  assert.equal(summarise(fs, "left knee flexion").cycles, 0);
});
