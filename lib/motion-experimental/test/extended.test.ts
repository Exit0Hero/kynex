import { test } from "node:test";
import assert from "node:assert/strict";
import { makeFrame } from "./synthetic.ts";
import { extended as X } from "../src/index.ts";
import type { PoseFrame } from "../src/types.ts";

const W = 640, H = 480;
/** A flat synthetic hand in image coordinates: wrist at (wx, wy), fingers pointing up, `curl` 0 (straight) .. 1. */
function hand(wx: number, wy: number, size = 0.08, curl = 0, label: "Left" | "Right" = "Left", score = 0.95): X.HandDetection {
  const pts: X.Pt[] = [{ x: wx, y: wy, z: 0 }];
  const base = [-0.35, -0.12, 0.1, 0.3]; // knuckle x offsets (index..pinky) in hand sizes
  // thumb: 4 points to the side
  for (let k = 1; k <= 4; k++) pts.push({ x: wx - size * 0.15 * k, y: wy - size * 0.12 * k, z: 0 });
  for (let f = 0; f < 4; f++) {
    const mx = wx + base[f]! * size * 0.6, my = wy - size * 0.55;
    pts.push({ x: mx, y: my, z: 0 });
    let x = mx, y = my, a = Math.atan2(my - wy, mx - wx); // continue the metacarpal direction (straight finger)
    for (let j = 1; j <= 3; j++) { a += curl * (Math.PI / 2.2); x += Math.cos(a) * size * 0.16; y += Math.sin(a) * size * 0.16; pts.push({ x, y, z: 0 }); }
  }
  // reorder into MediaPipe order: wrist, thumb 1-4, then index/middle/ring/pinky (each mcp,pip,dip,tip) — already in that order
  return { image: pts, world: pts.map((p) => ({ x: (p.x - wx) * 0.2, y: (p.y - wy) * 0.2, z: 0 })), handedness: label, score };
}
const poseAt = (t = 1000) => ({ ...makeFrame(t, { abdL: 30, abdR: 30 }), t });

test("schema: >= 130 unique identifiers, valid references, classification and counts", () => {
  const c = X.countsOf();
  assert.ok(c.total >= 130, `total ${c.total}`);
  assert.equal(new Set(X.SCHEMA.map((d) => d.id)).size, X.SCHEMA.length, "duplicate identifiers");
  assert.equal(c.detected + c.derived + c.estimated, c.total);
  assert.equal(c.detectedByPoseModel, 33, "every pose landmark maps to exactly one identifier");
  for (const d of X.SCHEMA) {
    assert.ok(d.region && d.side && d.kind, d.id);
    if (d.parent) assert.ok(X.SCHEMA_BY_ID.has(d.parent), `${d.id} parent ${d.parent}`);
    if (d.kind === "detected") assert.ok(d.sources?.length, d.id);
    else { assert.ok(d.from?.length && d.rule, d.id); for (const f of d.from!) assert.ok(X.SCHEMA_BY_ID.has(f), `${d.id} <- ${f}`); }
    if (d.kind === "estimated") assert.match(d.id, /_est$/, "estimated points are named as estimates");
  }
  // Each model index is claimed by at most one identifier (no double counting of one model point).
  const seen = new Set<string>();
  for (const d of X.SCHEMA) for (const s of d.sources ?? []) { const k = `${s.model}:${s.index}:${d.side}`; assert.ok(!seen.has(k), `two identifiers for ${k}`); seen.add(k); }
  // Spine points are levels on the trunk line, never vertebrae.
  for (const d of X.SCHEMA.filter((d) => /\.(s1|l3|t12|t8|t4|c7)_level_est$/.test(d.id))) assert.match(d.rule!, /not an observed vertebra/);
});

test("correspondence: the pose wrist and the hand wrist are ONE identifier, never averaged", () => {
  const pose = poseAt();
  const lw = pose.image[15]!;
  const h = hand(lw.x + 0.005, lw.y, 0.1, 0, "Left"); // unmirrored frame: the model's "Left" is the subject's left hand
  const g = new X.AnatomyGraph();
  const s = g.update({ t: 1000, frameW: W, frameH: H, pose, hands: { t: 1000, hands: [h], mirrored: false } });
  const w = s.points.get("body.left_wrist")!;
  assert.equal(w.source, "mp-pose", "pose model stays authoritative for the wrist");
  assert.equal(w.x, lw.x, "value is the pose model's own, not an average");
  assert.equal(w.alternatives?.[0]?.source, "mp-hand");
  assert.ok(Math.abs(w.alternatives![0]!.distPx - 0.005 * W) < 1e-6);
  // Finger knuckle: the hand model is the first source, the pose "index" point an approximate alternative.
  const k = s.points.get("hand.left_index_mcp")!;
  assert.equal(k.source, "mp-hand"); assert.equal(k.correspondence, "approximate");
  assert.equal(s.hands[0]!.side, "left"); assert.equal(s.hands[0]!.method, "pose-wrist"); assert.equal(s.hands[0]!.handednessAgrees, true);
  assert.ok(s.counts.beyondPose > 0, "hand points add detected identifiers beyond the pose model");
  assert.equal(s.counts.byModel["mp-hand"] + s.counts.byModel["mp-pose"], s.counts.detected);
});

test("provenance: every available observation names its model, index, coordinate system and time", () => {
  const pose = poseAt();
  const s = new X.AnatomyGraph().update({ t: 1000, frameW: W, frameH: H, pose });
  for (const o of s.points.values()) {
    assert.equal(o.coord, "image-norm");
    if (!o.available) continue;
    assert.ok(o.t !== null);
    if (o.kind === "detected") { assert.equal(o.source, "mp-pose"); assert.ok(Number.isInteger(o.sourceIndex)); }
    else assert.equal(o.source, o.kind);
  }
  // Pose-only derived points carry a pose-world estimate; hand-only derived points never do.
  assert.ok(s.points.get("pelvis.mid_hip")!.world);
  assert.equal(s.counts.detected, 33); assert.equal(s.counts.beyondPose, 0);
  assert.equal(s.points.get("hand.left_middle_tip")!.status, "not-running");
});

test("crop mapping: crop <-> frame round trip, hand ROI ahead of the wrist, clamped to the frame", () => {
  const roi = { x: 100, y: 50, width: 200, height: 200 };
  const p = X.cropToFrame({ x: 0.25, y: 0.5, z: 0.1 }, roi, W, H);
  assert.ok(Math.abs(p.x - (100 + 50) / W) < 1e-12 && Math.abs(p.y - (50 + 100) / H) < 1e-12);
  assert.ok(Math.abs(p.z! - (0.1 * 200) / W) < 1e-12, "depth rescaled like x, not invented");
  const back = X.frameToCrop(p, roi, W, H);
  assert.ok(Math.abs(back.x - 0.25) < 1e-12 && Math.abs(back.y - 0.5) < 1e-12);
  const pose = poseAt();
  const r = X.handRoi(pose, "left", W, H)!;
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= W && r.y + r.height <= H && r.width === r.height);
  const wx = pose.image[15]!.x * W, wy = pose.image[15]!.y * H;
  assert.ok(wx >= r.x && wx <= r.x + r.width && wy >= r.y && wy <= r.y + r.height, "wrist inside its crop");
  const f = X.faceRoi(pose, W, H)!;
  const nx = pose.image[0]!.x * W, ny = pose.image[0]!.y * H;
  assert.ok(nx >= f.x && nx <= f.x + f.width && ny >= f.y && ny <= f.y + f.height);
  const occluded: PoseFrame = { ...pose, image: pose.image.map((q, i) => (i === 13 ? { ...q, visibility: 0.1 } : q)) };
  assert.equal(X.handRoi(occluded, "left", W, H), null, "no crop without the elbow");
});

test("handedness: mirrored vs unmirrored labels, and side from the pose when hands cross", () => {
  const pose = poseAt();
  const lw = pose.image[15]!, rw = pose.image[16]!;
  // No pose wrists (close-up): side from the label, mirror-aware.
  const noPose = (mirrored: boolean) => X.attachHands([hand(0.5, 0.5, 0.1, 0, "Left")], null, mirrored, 4 / 3, { minVisibility: 0.5, attachForearms: 0.8 });
  assert.equal(noPose(false)[0]!.side, "left"); assert.equal(noPose(true)[0]!.side, "right");
  // Hands crossed: the hand sitting on the subject's RIGHT wrist is labelled as the left hand by the model.
  const a = X.attachHands([hand(rw.x, rw.y, 0.1, 0, "Left"), hand(lw.x, lw.y, 0.1, 0, "Right")], pose, false, pose.aspect, { minVisibility: 0.5, attachForearms: 0.8 });
  assert.equal(a[0]!.side, "right"); assert.equal(a[0]!.handednessAgrees, false, "label disagreement is flagged, not followed");
  assert.equal(a[1]!.side, "left"); assert.equal(a[1]!.handednessAgrees, false);
  // Two hands both close-up claiming "Left": only the more confident is kept.
  const two = X.attachHands([hand(0.3, 0.5, 0.1, 0, "Left", 0.6), hand(0.6, 0.5, 0.1, 0, "Left", 0.9)], null, false, 1, { minVisibility: 0.5, attachForearms: 0.8 });
  assert.equal(two[0]!.method, "rejected"); assert.equal(two[1]!.side, "left");
});

test("subject matching: another person's hand or face is rejected, not shown", () => {
  const pose = poseAt();
  const far = hand(0.97, 0.05, 0.05, 0, "Left");
  const s = new X.AnatomyGraph().update({ t: 1000, frameW: W, frameH: H, pose, hands: { t: 1000, hands: [far], mirrored: false },
    face: { t: 1000, image: Array.from({ length: 478 }, () => ({ x: 0.95, y: 0.9, z: 0 })), matrix: null } });
  assert.equal(s.hands[0]!.method, "rejected");
  assert.equal(s.points.get("hand.left_index_tip")!.available, false);
  assert.equal(s.points.get("hand.left_index_tip")!.status, "not-attached");
  assert.equal(s.face!.attached, false);
  assert.equal(s.points.get("face.chin")!.status, "not-attached");
  assert.equal(s.counts.beyondPose, 0);
});

test("stale observations expire; derived points need synchronised inputs; one model's readings preferred", () => {
  const pose = poseAt(2000);
  const lw = pose.image[15]!;
  const h = hand(lw.x, lw.y, 0.1, 0, "Left");
  const g = new X.AnatomyGraph({ maxAgeMs: { "mp-hand": 400 } });
  const fresh = g.update({ t: 2000, frameW: W, frameH: H, pose, hands: { t: 1800, hands: [h], mirrored: false } });
  assert.equal(fresh.points.get("hand.left_index_tip")!.available, true);
  // Palm centre = hand model's own wrist + knuckles at t=1800 (pose wrist at t=2000 not mixed in).
  const pc = fresh.points.get("hand.left_palm_centre")!;
  assert.equal(pc.available, true); assert.equal(pc.t, 1800);
  const stale = g.update({ t: 2300, frameW: W, frameH: H, pose: { ...pose, t: 2300 }, hands: { t: 1800, hands: [h], mirrored: false } });
  assert.equal(stale.points.get("hand.left_index_tip")!.status, "stale");
  assert.equal(stale.points.get("hand.left_palm_centre")!.available, false);
  // Pose itself stale.
  const old = g.update({ t: 3000, frameW: W, frameH: H, pose });
  assert.equal(old.points.get("body.left_knee")!.status, "stale");
  assert.equal(old.points.get("trunk.centre_of_mass_est")!.status, "inputs-unavailable");
});

test("occlusion and size: low visibility, too-small hands and faces become unavailable with a reason", () => {
  const pose = poseAt();
  const occl: PoseFrame = { ...pose, image: pose.image.map((q, i) => (i === 25 ? { ...q, visibility: 0.2 } : q)) };
  const lw = pose.image[15]!;
  const s = new X.AnatomyGraph().update({ t: 1000, frameW: W, frameH: H, pose: occl, hands: { t: 1000, hands: [hand(lw.x, lw.y, 0.02, 0, "Left")], mirrored: false } });
  assert.equal(s.points.get("body.left_knee")!.status, "low-confidence");
  assert.equal(s.points.get("thigh.left_mid")!.status, "inputs-unavailable");
  assert.equal(s.points.get("trunk.centre_of_mass_est")!.available, false, "estimates never fill in for missing inputs");
  assert.equal(s.points.get("hand.left_index_tip")!.status, "too-small");
});

test("estimated points follow their rules and stay on the trunk line", () => {
  const pose = poseAt();
  const s = new X.AnatomyGraph().update({ t: 1000, frameW: W, frameH: H, pose });
  const mh = s.points.get("pelvis.mid_hip")!, ms = s.points.get("trunk.mid_shoulder")!, t8 = s.points.get("trunk.t8_level_est")!;
  assert.equal(t8.kind, "estimated"); assert.equal(t8.source, "estimated");
  assert.ok(Math.abs(t8.x! - (mh.x! + 0.62 * (ms.x! - mh.x!))) < 1e-12 && Math.abs(t8.y! - (mh.y! + 0.62 * (ms.y! - mh.y!))) < 1e-12);
  const com = s.points.get("trunk.centre_of_mass_est")!;
  assert.ok(com.available && com.y! > ms.y! && com.y! < s.points.get("ankle.mid_ankle")!.y!);
});

test("hand proxies: straight vs curled fingers, opening, closure; unavailable without a hand", () => {
  const pose = poseAt();
  const lw = pose.image[15]!;
  const run = (curl: number) => {
    const h = hand(lw.x, lw.y, 0.12, curl, "Left");
    const s = new X.AnatomyGraph().update({ t: 1000, frameW: W, frameH: H, pose, hands: { t: 1000, hands: [h], mirrored: false } });
    return X.handProxies({ snapshot: s, pose, hands: { left: h }, face: null, view: { view: "front" }, aspect: 1 });
  };
  const val = (ps: X.RegionalProxy[], n: string) => ps.find((p) => p.name === n)!.value!;
  const straight = run(0), curled = run(0.8);
  assert.ok(val(straight, "left index finger flexion (MCP+PIP+DIP)") < 1);
  assert.ok(val(curled, "left index finger flexion (MCP+PIP+DIP)") > 100);
  assert.ok(val(straight, "left index finger extension ratio") > 0.99);
  assert.ok(val(curled, "left hand opening (fingertips to wrist, palm lengths)") < val(straight, "left hand opening (fingertips to wrist, palm lengths)"));
  assert.ok(val(curled, "left grip-posture proxy (finger closure 0-1, NOT force)") > val(straight, "left grip-posture proxy (finger closure 0-1, NOT force)"));
  const right = straight.filter((p) => p.name.startsWith("right "));
  assert.ok(right.every((p) => p.value === null && p.reason), "the untracked hand reports unavailable, never a value");
});

test("head angles from a facial transformation matrix (synthetic rotations)", () => {
  const rot = (yaw: number, pitch: number, roll: number) => {
    const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    // R = Ry * Rx * Rz (row-major), stored column-major 4x4.
    const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rx = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]], Rz = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
    const mul = (A: number[][], B: number[][]) => A.map((r) => [0, 1, 2].map((j) => r.reduce((s, a, k) => s + a * B[k]![j]!, 0)));
    const R = mul(mul(Ry, Rx), Rz);
    const m = new Array(16).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[j * 4 + i] = R[i]![j]; m[15] = 1;
    return m;
  };
  const d = Math.PI / 180;
  for (const [y, p, r] of [[30, 0, 0], [0, 20, 0], [0, 0, -15], [25, -10, 12]] as const) {
    const a = X.headAngles(rot(y * d, p * d, r * d))!;
    assert.ok(Math.abs(a.yaw - y) < 1e-6 && Math.abs(a.pitch - p) < 1e-6 && Math.abs(a.roll - r) < 1e-6, JSON.stringify(a));
  }
  assert.equal(X.headAngles(null), null);
});

test("foot proxies: view rules and too-small suppression; stance width in hip widths", () => {
  const pose = poseAt();
  const s = new X.AnatomyGraph().update({ t: 1000, frameW: W, frameH: H, pose });
  const ctx = { snapshot: s, pose, hands: {}, face: null, aspect: pose.aspect };
  const frontP = X.footProxies({ ...ctx, view: { view: "front" } }, 1, W, H);
  const sw = frontP.find((p) => p.name.startsWith("stance width"))!;
  assert.ok(sw.value! > 0.3 && sw.value! < 3, String(sw.value));
  assert.equal(frontP.find((p) => p.name.startsWith("left foot pitch"))!.value, null, "heel rise is not measured from the front");
  const tiny = X.footProxies({ ...ctx, view: { view: "side" } }, 10000, W, H);
  assert.ok(tiny.find((p) => p.name.startsWith("left foot pitch"))!.reason!.includes("too small"));
});

test("temporal: a single-frame spike is flagged and does not drive the filtered rate; nothing is clamped", () => {
  const s: X.Sample[] = [];
  for (let i = 0; i < 60; i++) s.push({ t: i * 33, v: 40 + 20 * Math.sin((i * 33 * 2 * Math.PI) / 1500) });
  s[30] = { t: 990, v: 140 }; // jitter
  const r = X.rates(s);
  assert.ok(r.spikes.includes(30));
  assert.equal(r.rawPeak!.cause, "spike");
  assert.ok(Math.abs(r.rawPeak!.rate) > 2500, "raw peak reported unclamped");
  assert.ok(Math.abs(r.filteredPeak!.rate) < 120, `filtered ${r.filteredPeak!.rate}`); // true peak = 20*2pi/1.5 ~ 84 deg/s
  // A genuine fast movement (no spike) is kept by the filter and classified as sustained.
  const fast: X.Sample[] = Array.from({ length: 60 }, (_, i) => ({ t: i * 33, v: 40 + 60 * Math.sin((i * 33 * 2 * Math.PI) / 600) }));
  const f = X.rates(fast);
  assert.equal(f.rawPeak!.cause, "sustained");
  assert.ok(Math.abs(f.filteredPeak!.rate) > 0.8 * Math.abs(f.rawPeak!.rate) * 0.8);
  // Uneven timestamps: a short interval inflating the raw rate is identified.
  const uneven: X.Sample[] = [{ t: 0, v: 0 }, { t: 70, v: 10 }, { t: 140, v: 20 }, { t: 150, v: 26 }, { t: 220, v: 36 }, { t: 290, v: 46 }];
  assert.equal(X.rates(uneven).rawPeak!.cause, "short-interval");
});

test("temporal: cycles keep peak depth, consistency and bilateral lag", () => {
  const a: X.Sample[] = [], b: X.Sample[] = [];
  for (let i = 0; i < 300; i++) { const t = i * 33; a.push({ t, v: 90 * Math.max(0, Math.sin((t * 2 * Math.PI) / 2000)) }); b.push({ t, v: 90 * Math.max(0, Math.sin(((t - 132) * 2 * Math.PI) / 2000)) }); }
  const c = X.cyclesOf(a, 5);
  assert.equal(c.cycles.length, 5);
  for (const cy of c.cycles) assert.ok(cy.peak > 89, `peak ${cy.peak}`);
  assert.ok(c.consistency.peakCv! < 0.01);
  const lag = X.lagOf(a, b)!;
  assert.ok(Math.abs(lag.lagMs - 132) <= 33, String(lag.lagMs)); assert.ok(lag.correlation > 0.99);
  assert.equal(X.cyclesOf(a.map((s) => ({ ...s, v: s.v! * 0.01 })), 5).cycles.length, 0, "tiny ranges are not cycles");
});

test("scheduler: modes, warm-up, interval, in-flight, stale frames, primary protection, failures, memory, idle unload", () => {
  const sc = new X.RegionalScheduler({ idleUnloadMs: 1000, memoryBudgetMB: 300 });
  assert.deepEqual(sc.setMode("core", 0), []);
  assert.equal(sc.decide("mp-hand", 0, 0).dispatch, false);
  const acts = sc.setMode("extended", 10);
  assert.deepEqual(acts.map((a) => `${a.kind}:${a.model}`).sort(), ["load:mp-face", "load:mp-hand"]);
  assert.deepEqual(sc.decide("mp-hand", 20, 20), { dispatch: false, why: "not-ready" });
  sc.loaded("mp-hand", true); sc.loaded("mp-face", false, "asset missing");
  assert.equal(sc.decide("mp-face", 20, 20).dispatch, false);
  assert.equal(sc.decide("mp-hand", 30, 30).dispatch, true);
  assert.deepEqual(sc.decide("mp-hand", 40, 40), { dispatch: false, why: "in-flight" });
  sc.result("mp-hand", 100, true, 60);
  assert.deepEqual(sc.decide("mp-hand", 150, 150), { dispatch: false, why: "interval" });
  assert.deepEqual(sc.decide("mp-hand", 450, 100), { dispatch: false, why: "stale-frame" });
  // Primary protection: baseline 70 ms, then 120 ms -> regional interval doubles; healthy again -> recovers.
  const base = X.MODE_PLAN.extended["mp-hand"]!;
  sc.primaryHealth(70); sc.primaryHealth(120);
  assert.equal(sc.interval("mp-hand"), 2 * base);
  sc.primaryHealth(120); assert.equal(sc.interval("mp-hand"), 4 * base);
  sc.primaryHealth(70); sc.primaryHealth(70); assert.equal(sc.interval("mp-hand"), base);
  // Memory budget: no dispatch, and housekeeping unloads.
  assert.deepEqual(sc.decide("mp-hand", 5000, 5000, 400), { dispatch: false, why: "memory" });
  assert.equal(sc.housekeeping(5000, 400).some((a) => a.kind === "unload" && a.model === "mp-hand"), true);
  // Consecutive failures disable with a reason; core continues.
  const f = new X.RegionalScheduler();
  f.setMode("hands", 0); f.loaded("mp-hand", true);
  for (let i = 0; i < 3; i++) { assert.equal(f.decide("mp-hand", i * 1000, i * 1000).dispatch, true); f.result("mp-hand", i * 1000 + 10, false, undefined, "worker error"); }
  assert.equal(f.status["mp-hand"].state, "disabled"); assert.match(f.status["mp-hand"].reason!, /core tracking continues/);
  // Timeout counts as a failure.
  const t = new X.RegionalScheduler({ timeoutMs: 500 });
  t.setMode("hands", 0); t.loaded("mp-hand", true); t.decide("mp-hand", 0, 0);
  t.decide("mp-hand", 600, 600); assert.equal(t.status["mp-hand"].timeouts, 1);
  // Idle unload after leaving the mode (worker cleanup).
  const u = new X.RegionalScheduler({ idleUnloadMs: 1000 });
  u.setMode("hands", 0); u.loaded("mp-hand", true); u.decide("mp-hand", 0, 0); u.result("mp-hand", 10, true);
  u.setMode("core", 100);
  assert.deepEqual(u.housekeeping(500, null), []);
  assert.deepEqual(u.housekeeping(1200, null).map((a) => a.kind), ["unload"]);
  assert.equal(X.modeForExercise("neck"), "head"); assert.equal(X.modeForExercise("knee"), "lower");
});

test("late regional results attach to this person's pose at the result's time, not the current pose", () => {
  const then = poseAt(1000);
  const lw = then.image[15]!;
  const h = hand(lw.x, lw.y, 0.12, 0, "Left");
  // By t=1300 the whole body moved 0.2 to the right: the old hand no longer sits on the current wrist.
  const now: PoseFrame = { ...then, t: 1300, image: then.image.map((q) => ({ ...q, x: q.x + 0.2 })) };
  const g = new X.AnatomyGraph();
  const naive = g.update({ t: 1300, frameW: W, frameH: H, pose: now, hands: { t: 1000, hands: [h], mirrored: false } });
  assert.equal(naive.hands[0]!.method, "rejected");
  const right = g.update({ t: 1300, frameW: W, frameH: H, pose: now, hands: { t: 1000, hands: [h], mirrored: false }, poseAt: (t) => (Math.abs(t - 1000) < 50 ? then : null) });
  assert.equal(right.hands[0]!.side, "left");
  assert.equal(right.points.get("hand.left_index_tip")!.available, true);
});

test("scheduler: primary protection follows the primary model's own inference p95 (15% slack), not the camera frame gap", () => {
  const sc = new X.RegionalScheduler();
  sc.setMode("extended", 0); sc.loaded("mp-hand", true); sc.loaded("mp-face", true);
  const base = X.MODE_PLAN.extended["mp-hand"]!;
  for (let i = 0; i < 30; i++) sc.primaryInference(60 + (i % 5)); // uncontended: p95 64
  assert.equal(sc.primaryInferBaselineMs, 64); assert.equal(sc.interval("mp-hand"), base);
  for (let i = 0; i < 15; i++) sc.primaryInference(60 + (i % 5) * 4); // p95 76 > 64 * 1.15
  assert.ok(sc.primaryInferRatio > 1.15); assert.equal(sc.interval("mp-hand"), 2 * base, "regional work slows, the primary does not");
  for (let i = 0; i < 75; i++) sc.primaryInference(60 + (i % 5) * 0.5); // calm again (gradual: the window first flushes the slow frames)
  assert.equal(sc.interval("mp-hand"), base);
  // A camera-limited frame gap (constant 100 ms) alone never looks like contention.
  const g = new X.RegionalScheduler(); g.setMode("hands", 0);
  for (let i = 0; i < 5; i++) g.primaryHealth(100);
  assert.equal(g.interval("mp-hand"), X.MODE_PLAN.hands["mp-hand"]!);
});

test("hand identity without reliable wrists: continuity keeps the side when the label flips; reach check rejects another person's hand", () => {
  const g = new X.AnatomyGraph();
  const at = (t: number, x: number, label: "Left" | "Right") => g.update({ t, frameW: W, frameH: H, pose: null, hands: { t, hands: [hand(x, 0.6, 0.15, 0, label)], mirrored: false } });
  const a = at(1000, 0.5, "Left");
  assert.equal(a.hands[0]!.side, "left"); assert.equal(a.hands[0]!.method, "handedness");
  const b = at(1100, 0.52, "Right"); // label flips (as on the crossing set), the hand barely moved
  assert.equal(b.hands[0]!.side, "left"); assert.equal(b.hands[0]!.method, "continuity"); assert.equal(b.hands[0]!.handednessAgrees, false);
  const c = at(2600, 0.52, "Right"); // more than 1 s later: no continuity, the label decides
  assert.equal(c.hands[0]!.method, "handedness"); assert.equal(c.hands[0]!.side, "right");
  // Body visible with clear shoulders but low-visibility wrists: wrists do not anchor; a hand far outside reach is rejected.
  const p = poseAt(3000);
  const lowWrists: PoseFrame = { ...p, image: p.image.map((q, i) => (i === 15 || i === 16 ? { ...q, visibility: 0.6 } : q)) };
  const r = X.attachHands([hand(p.image[11]!.x + 0.02, p.image[15]!.y, 0.1, 0, "Left"), hand(0.99, 0.99, 0.05, 0, "Left")], lowWrists, false, 1, { minVisibility: 0.5, attachForearms: 0.8, reliableVisibility: 0.8 });
  assert.notEqual(r[0]!.method, "pose-wrist", "a 0.6-visibility wrist does not anchor");
  assert.notEqual(r[0]!.method, "rejected");
  assert.equal(r[1]!.method, "rejected"); assert.match(r[1]!.reason!, /reach/);
});

test("reach check needs a credible body: small spurious shoulders in a hand close-up do not reject the hand", () => {
  const p = poseAt(1000);
  // Spurious tiny "body" in a corner (shoulders 4% of the height apart, no elbows), hand in the middle of the frame.
  const spurious: PoseFrame = { ...p, image: p.image.map((q, i) => (i === 11 ? { ...q, x: 0.1, y: 0.1, visibility: 0.9 } : i === 12 ? { ...q, x: 0.13, y: 0.1, visibility: 0.9 } : [13, 14, 15, 16].includes(i) ? { ...q, visibility: 0.1 } : q)) };
  const a = X.attachHands([hand(0.5, 0.6, 0.15, 0, "Right")], spurious, false, 4 / 3, { minVisibility: 0.5, attachForearms: 0.8, reliableVisibility: 0.8 });
  assert.notEqual(a[0]!.method, "rejected");
  // A credible body still rejects a far hand.
  const credible = X.attachHands([hand(0.99, 0.99, 0.05, 0, "Right")], { ...p, image: p.image.map((q, i) => (i === 15 || i === 16 ? { ...q, visibility: 0.3 } : q)) }, false, 4 / 3, { minVisibility: 0.5, attachForearms: 0.8, reliableVisibility: 0.8 });
  assert.equal(credible[0]!.method, "rejected");
});

test("scheduler: the mode's essential model keeps at least half its rate; enrichment models back off fully", () => {
  const h = new X.RegionalScheduler(); h.setMode("hands", 0); h.loaded("mp-hand", true);
  for (let i = 0; i < 30; i++) h.primaryInference(60);
  for (let k = 0; k < 6; k++) for (let i = 0; i < 15; i++) h.primaryInference(120);
  assert.equal(h.interval("mp-hand"), 2 * X.MODE_PLAN.hands["mp-hand"]!);
  const e = new X.RegionalScheduler(); e.setMode("extended", 0); e.loaded("mp-hand", true);
  for (let i = 0; i < 30; i++) e.primaryInference(60);
  for (let k = 0; k < 6; k++) for (let i = 0; i < 15; i++) e.primaryInference(120);
  assert.equal(e.interval("mp-hand"), 8 * X.MODE_PLAN.extended["mp-hand"]!);
});

test("scheduler: non-essential regional models use at most the duty budget of one core", () => {
  const e = new X.RegionalScheduler({ dutyBudget: 0.25 });
  e.setMode("extended", 0); e.loaded("mp-hand", true);
  for (let i = 0; i < 5; i++) { e.decide("mp-hand", i * 10000, i * 10000); e.result("mp-hand", i * 10000 + 140, true, 140); }
  assert.equal(e.interval("mp-hand"), 560, "140 ms inference -> at most 25% of a core");
  const h = new X.RegionalScheduler({ dutyBudget: 0.25 });
  h.setMode("hands", 0); h.loaded("mp-hand", true);
  for (let i = 0; i < 5; i++) { h.decide("mp-hand", i * 10000, i * 10000); h.result("mp-hand", i * 10000 + 140, true, 140); }
  assert.equal(h.interval("mp-hand"), X.MODE_PLAN.hands["mp-hand"]!, "the essential model is not duty-capped");
});
