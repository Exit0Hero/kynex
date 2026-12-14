import assert from "node:assert/strict";
import { test } from "node:test";
import { applyVeto, judge, type SecondarySample } from "../src/secondary/arbitration.ts";
import { COCO_TO_MEDIAPIPE } from "../src/secondary/adapters.ts";
import type { Point3, PoseFrame } from "../src/types.ts";
import { makeFrame } from "./synthetic.ts";

/** A secondary observation of a frame: COCO joints only, 2D, z NaN; optional per-joint offsets (image units). */
function secondaryOf(f: PoseFrame, shift: Record<number, [number, number]> = {}, dx = 0): Point3[] {
  const out: Point3[] = Array.from({ length: 33 }, () => ({ x: NaN, y: NaN, z: NaN, visibility: 0 }));
  for (const i of COCO_TO_MEDIAPIPE) {
    const p = f.image[i]!, s = shift[i] ?? [0, 0];
    out[i] = { x: p.x + s[0] + dx, y: p.y + s[1], z: NaN, visibility: 0.9 };
  }
  return out;
}
const sample = (source: PoseFrame, candidates: Point3[][], kind: SecondarySample["kind"] = "movenet-lightning"): SecondarySample => ({ kind, source, candidates });

test("agreement confirms; nothing changes", () => {
  const f = makeFrame(0, { kneeFlex: 30 });
  const j = judge(sample(f, [secondaryOf(f)]));
  assert.equal(j.status, "applied");
  assert.equal(j.disputed, 0);
  assert.ok(j.compared >= 13);
  const out = applyVeto(makeFrame(33, { kneeFlex: 30 }), sample(f, [secondaryOf(f)]), j);
  assert.deepEqual(out.vetoed, []);
});

test("gross disagreement on a knee: that knee is marked not observed in image and world; nothing moves; no depth used", () => {
  const f = makeFrame(0, { kneeFlex: 30 });
  const s = sample(f, [secondaryOf(f, { 25: [0.15, 0] })]); // 0.15 image units ~ 0.5+ torso lengths
  const j = judge(s);
  assert.equal(j.verdicts.get(25), "disputed");
  const cur = makeFrame(33, { kneeFlex: 30 });
  const out = applyVeto(cur, s, j);
  assert.deepEqual(out.vetoed, [25]);
  assert.equal(out.frame.image[25]!.visibility, 0);
  assert.equal(out.frame.world[25]!.visibility, 0);
  assert.equal(out.frame.image[25]!.x, cur.image[25]!.x, "coordinates untouched");
  assert.equal(out.frame.world[25]!.z, cur.world[25]!.z, "primary depth untouched");
  assert.ok(Number.isFinite(out.frame.world[25]!.z), "secondary NaN depth never enters");
  assert.equal(out.frame.image[26]!.visibility, cur.image[26]!.visibility);
});

test("hip centres differ by definition: a moderate hip offset is not a dispute", () => {
  const f = makeFrame(0, {});
  const j = judge(sample(f, [secondaryOf(f, { 23: [0.04, 0.03], 24: [-0.04, 0.03] })]));
  assert.equal(j.verdicts.get(23), "confirmed");
  assert.equal(j.verdicts.get(24), "confirmed");
});

test("same-family or hand models never veto", () => {
  const f = makeFrame(0, {});
  assert.equal(judge(sample(f, [secondaryOf(f, { 25: [0.2, 0] })], "hand")).status, "not-independent");
});

test("stale, other aspect ratio, or moved joint: no veto", () => {
  const f = makeFrame(0, { kneeFlex: 30 });
  const s = sample(f, [secondaryOf(f, { 25: [0.15, 0] })]);
  const j = judge(s);
  assert.equal(applyVeto(makeFrame(300, { kneeFlex: 30 }), s, j).status, "stale");
  assert.equal(applyVeto({ ...makeFrame(33, { kneeFlex: 30 }), aspect: 4 / 3 }, s, j).status, "stale");
  const moved = applyVeto(makeFrame(66, { kneeFlex: 80 }), s, j);
  assert.ok(!moved.vetoed.includes(25), "the knee moved since the analysed frame");
});

test("subject matching: another person only -> no-subject; two plausible matches -> ambiguous", () => {
  const f = makeFrame(0, {});
  assert.equal(judge(sample(f, [secondaryOf(f, {}, 0.5)])).status, "no-subject");
  assert.equal(judge(sample(f, [secondaryOf(f), secondaryOf(f, {}, 0.01)])).status, "ambiguous");
  assert.equal(judge(sample(f, [secondaryOf(f), secondaryOf(f, {}, 0.5)])).status, "applied");
});

test("a joint the primary did not observe is never filled in from the secondary", () => {
  const f = makeFrame(0, {});
  f.image[27] = { ...f.image[27]!, visibility: 0.1 };
  const s = sample(f, [secondaryOf(f)]);
  const j = judge(s);
  assert.equal(j.verdicts.has(27), false, "not compared");
  const cur = makeFrame(33, {});
  cur.image[27] = { ...cur.image[27]!, visibility: 0.1 };
  const out = applyVeto(cur, s, j);
  assert.equal(out.frame.image[27]!.visibility, 0.1);
  assert.equal(out.frame, cur, "same object: nothing added");
});

import { decodeMoveNetRoi, roiAround } from "../src/secondary/adapters.ts";
test("decodeMoveNetRoi maps crop outputs back to source image coordinates", () => {
  // 640x480 image, square ROI centred at (0.5, 0.5), 0.375 wide (=240 px) and 0.5 high (=240 px).
  const roi = { x: 0.3125, y: 0.25, width: 0.375, height: 0.5 };
  const v = new Float32Array(51);
  v[5 * 3] = 0.25; v[5 * 3 + 1] = 0.75; v[5 * 3 + 2] = 0.9; // left shoulder at crop (x 0.75, y 0.25)
  const out = decodeMoveNetRoi(v, 192, 640, 480, roi);
  assert.ok(Math.abs(out[11]!.x - (0.3125 + 0.75 * 0.375)) < 1e-6);
  assert.ok(Math.abs(out[11]!.y - (0.25 + 0.25 * 0.5)) < 1e-6);
  assert.ok(Number.isNaN(out[11]!.z), "no depth invented");
  assert.equal(out[12]!.visibility, 0, "score 0 joints are not observed");
});
test("roiAround: square in pixels around seen landmarks, null with too few", () => {
  const pts = Array.from({ length: 33 }, (_, i) => ({ x: 0.4 + (i % 5) * 0.05, y: 0.2 + (i % 7) * 0.1, z: 0, visibility: 0.9 }));
  const r = roiAround(pts, 4 / 3)!;
  assert.ok(Math.abs(r.width * (4 / 3) - r.height) < 1e-9, "square in pixels");
  assert.ok(r.x <= 0.4 && r.x + r.width >= 0.6 && r.y <= 0.2 && r.y + r.height >= 0.8);
  assert.equal(roiAround(pts.map((p, i) => (i < 28 ? { ...p, visibility: 0.1 } : p)), 4 / 3), null);
});

// ---- Phase 4 (P4.3): robust (leave-one-out) identity ----
import { judge as judge4 } from "../src/secondary/arbitration.ts";
import { makeFrame as mk4 } from "./synthetic.ts";
const pts = (f: ReturnType<typeof mk4>) => f.image.map((p) => ({ ...p, z: NaN, visibility: 0.9 }));
test("robust identity: a misplaced primary shoulder is DISPUTED (standard identity: no-subject)", () => {
  const truth = mk4(0, {});
  const primary = { ...truth, image: truth.image.map((p, i) => (i === 11 ? { ...p, x: p.x + 0.1 } : p)) }; // ~0.48 torso
  const sample = { kind: "movenet-lightning" as const, source: primary, candidates: [pts(truth)] };
  assert.equal(judge4(sample).status, "no-subject");
  const r = judge4(sample, { robust: true });
  assert.equal(r.status, "applied");
  assert.equal(r.verdicts.get(11), "disputed");
  assert.equal(r.verdicts.get(12), "confirmed");
});
test("robust identity keeps identity protection: a different person or two displaced anchors -> no-subject", () => {
  const truth = mk4(0, {});
  const beside = pts(truth).map((p) => ({ ...p, x: p.x + 0.13 })); // ~0.6 torso to the side
  assert.equal(judge4({ kind: "movenet-lightning", source: truth, candidates: [beside] }, { robust: true }).status, "no-subject");
  const twoOff = pts(truth).map((p, i) => (i === 11 || i === 12 ? { ...p, y: p.y - 0.1 } : p));
  assert.equal(judge4({ kind: "movenet-lightning", source: truth, candidates: [twoOff] }, { robust: true }).status, "no-subject");
  assert.equal(judge4({ kind: "movenet-lightning", source: truth, candidates: [pts(truth), pts(truth)] }, { robust: true }).status, "ambiguous");
});
