import { test } from "node:test";
import assert from "node:assert/strict";
import type { FrameReliability, ViewEstimate } from "@kynex/motion-experimental";
import { ViewGate, withReliability } from "./view-gate.ts";

const view = (v: ViewEstimate["view"], confidence: number, extra: Partial<ViewEstimate> = {}): ViewEstimate => ({ view: v, confidence, turnDeg: 0, widthRatio: 0.5, rollDeg: 0, mirroredSuspected: false, ...extra });
const rel = (ok: boolean, reasons: string[] = []): FrameReliability => ({ observation: 0.9, occluded: [], temporalSuspect: [], geometry: "ok", viewpoint: { view: "front", confidence: 0.9, supported: ok }, agreement: "no-secondary", measurementAvailable: ok, reasons });

test("view gate: a committed view with ~0 confidence is shown as uncertain and never as ready (the Phase 6 'front (0%)' case)", () => {
  const g = new ViewGate();
  let r = g.update(view("front", 0), rel(true), 0);
  for (let t = 66; t < 3000; t += 66) r = g.update(view("front", 0.01), rel(true), t);
  assert.equal(r.named, false); assert.equal(r.label, "view uncertain"); assert.equal(r.ready, false);
  assert.match(r.reasons[0]!, /uncertain/);
  assert.equal(r.gatedView!.view, "uncertain", "view-dependent measurements are withheld");
});

test("view gate: confidence is smoothed over time with hysteresis (no flicker), and readiness needs the engine's availability", () => {
  const g = new ViewGate();
  let r = g.update(view("side", 0.9), rel(true), 0);
  assert.equal(r.named, true, "a confident first frame names the view");
  for (let t = 66; t < 1000; t += 66) r = g.update(view("side", 0.9), rel(true), t);
  assert.equal(r.ready, true); assert.equal(r.label, "side view");
  r = g.update(view("side", 0.1), rel(true), 1066); // one weak frame
  assert.equal(r.named, true, "a single weak frame does not drop the view");
  for (let t = 1132; t < 3000; t += 66) r = g.update(view("side", 0.1), rel(true), t);
  assert.equal(r.named, false);
  const h = new ViewGate(); h.update(view("front", 0.9), rel(false, ["left knee not observed"]), 0);
  const x = h.update(view("front", 0.9), rel(false, ["left knee not observed"]), 66);
  assert.equal(x.named, true); assert.equal(x.ready, false); assert.deepEqual(x.reasons, ["left knee not observed"]);
  const c = new ViewGate().update(view("changing", 0.8), rel(true), 0);
  assert.equal(c.label, "view changing"); assert.equal(c.ready, false);
});

test("view gate: camera tilt and mirroring are reported", () => {
  const r = new ViewGate().update(view("front", 0.9, { rollDeg: -22, mirroredSuspected: true }), rel(true), 0);
  assert.equal(r.orientation, "camera tilted -22° · video probably mirrored");
});

test("view gate: an uncertain view withholds only view-DEPENDENT measurements (free movement stays available)", () => {
  const g = new ViewGate();
  let r = g.update(view("front", 0.05), null, 0);
  for (let t = 66; t < 2000; t += 66) r = g.update(view("front", 0.05), null, t);
  assert.equal(r.named, false);
  const dependent = withReliability(r, rel(true), true);
  assert.equal(dependent.ready, false, "a squat needing a front view is not ready");
  assert.match(dependent.reasons[0]!, /uncertain/);
  const independent = withReliability(r, rel(true), false);
  assert.equal(independent.ready, true, "free movement (any view) is not withheld by the view gate");
  assert.equal(independent.label, "view uncertain", "the view is still labelled uncertain, never named");
  assert.equal(withReliability(r, rel(false, ["left knee not observed"]), false).ready, false, "the engine's own availability still decides");
});
