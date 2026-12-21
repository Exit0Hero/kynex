import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import type { PoseFrame } from "@kynex/motion";
import { DisplaySmoother } from "@kynex/motion-experimental";
import { sessionDisplaySmoother } from "./session-display.ts";
import { previewPose } from "./skeleton-overlay.ts";

const frame = (t: number, x: number): PoseFrame => {
  const p = { x, y: .5, z: 0, visibility: .95 };
  return { t, aspect: 4/3, image: [p], world: [p] };
};
const on = { displaySmoothing: true };
const off = { displaySmoothing: false };

test("account arriving after mount enables the drawing smoother at camera start", () => {
  assert.equal(sessionDisplaySmoother(undefined, on), null);
  const smoother = sessionDisplaySmoother({ DisplaySmoother }, on);
  assert.ok(smoother instanceof DisplaySmoother);
  smoother.apply(frame(0, .5));
  assert.notEqual(smoother.apply(frame(33, .503)).image[0]!.x, .503);
});

test("each camera restart starts clean, and disabling the switch never keeps the old filter", () => {
  const engine = { DisplaySmoother };
  const a = sessionDisplaySmoother(engine, on)!;
  a.apply(frame(0, .3));
  const b = sessionDisplaySmoother(engine, on)!;
  assert.notEqual(a, b);
  assert.equal(b.apply(frame(33, .7)).image[0]!.x, .7);
  assert.equal(sessionDisplaySmoother(engine, off), null);
});

test("patient and practice drawing use display coordinates without modifying measured input", () => {
  const measured = frame(100, .6), drawing = frame(100, .55);
  const t = { t0: 100, presentation: 90, inferMs: 20 };
  assert.deepEqual(previewPose(measured, drawing, t, 130, true), { frame: drawing, source: 90, fresh: true });
  assert.equal(measured.image[0]!.x, .6);
  assert.equal(previewPose(measured, null, t, 130, true).frame, measured);
  assert.equal(previewPose(measured, drawing, t, 290, true).frame, null);
  assert.equal(previewPose(null, drawing, t, 130, true).frame, null);
  assert.equal(previewPose(measured, drawing, undefined, 130, true).frame, null);
});

test("shared camera actually creates a new display smoother from the selected engine at start; both patient entry points draw the preview", () => {
  const source = readFileSync(new URL("./pose.ts", import.meta.url), "utf8");
  assert.match(source, /const engine = engineRef\.current;[\s\S]*?displaySmoother\.current = sessionDisplaySmoother\(engine, sw\)/);
  for (const path of ["../components/ExerciseRun.tsx", "../pages/TryItPage.tsx"]) {
    const page = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.match(page, /previewPose\(frame, display, timing,/);
    assert.match(page, /drawPose\(canvas\.current, video, drawing,/);
  }
});
