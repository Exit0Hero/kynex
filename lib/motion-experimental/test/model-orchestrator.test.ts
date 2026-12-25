import { test } from "node:test";
import assert from "node:assert/strict";
import { EXERCISE_BY_ID, Orchestrator, planFor, POLICIES, requiredIds, type OrchestratedFrame, type SkipRecord } from "../src/models/orchestrator.ts";
import { RTMW3D_DESCRIPTOR, type ModelAdapter, type ModelDescriptor, type ModelInput, type ModelObservation, type LandmarkSet } from "../src/models/registry.ts";
import { SCHEMA_BY_ID, POSE_NAMES } from "../src/extended/schema.ts";

const desc = (id: string, family: ModelDescriptor["family"] = "pose", landmarkCount = 33): ModelDescriptor => ({ id, label: id, family, landmarkCount, landmarkScheme: "", spaces: ["image-normalized"], confidenceKind: "none", limitations: [], availability: { state: "available" } });
const COCO = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle"];
// A plausible standing pose: x from index, arms down; visibility per index.
const poseSet = (vis: (i: number) => number = () => 0.9): LandmarkSet => ({ label: "pose", space: "image-normalized", confidenceKind: "mp-visibility",
  landmarks: POSE_NAMES.map((name, i) => ({ name, index: i, x: 0.3 + (i % 2) * 0.4, y: 0.1 + i * 0.025, z: 0, confidence: vis(i) })) });
const cocoSet = (): LandmarkSet => ({ label: "pose", space: "image-normalized", confidenceKind: "movenet-score", landmarks: COCO.map((name, i) => ({ name, index: i, x: 0.31, y: 0.5, confidence: 0.6 })) });

class Fake implements ModelAdapter {
  inits = 0; disposes = 0; calls: ModelInput[] = [];
  gate: (() => void) | null = null;
  holdNext = false;
  readonly descriptor: ModelDescriptor; sets: (i: ModelInput) => LandmarkSet[]; fail: boolean;
  constructor(descriptor: ModelDescriptor, sets: (i: ModelInput) => LandmarkSet[] = () => [], fail = false) { this.descriptor = descriptor; this.sets = sets; this.fail = fail; }
  async init() { this.inits++; }
  async dispose() { this.disposes++; }
  async infer(input: ModelInput): Promise<ModelObservation> {
    this.calls.push(input);
    if (this.holdNext) { this.holdNext = false; await new Promise<void>((r) => { this.gate = r; }); }
    await new Promise((r) => setTimeout(r, 1));
    if (this.fail) throw new Error("boom");
    return { modelId: this.descriptor.id, frameId: input.frameId, t: input.t, imageWidth: input.width, imageHeight: input.height, latencyMs: 1, sets: this.sets(input) };
  }
}
class Unavail implements ModelAdapter { readonly descriptor = RTMW3D_DESCRIPTOR; async init() { throw new Error("unavailable"); } async infer(): Promise<ModelObservation> { throw new Error("unavailable"); } async dispose() {} }
const img = () => { const o = { closed: 0, close() { o.closed++; } }; return o; };
const frame = (frameId: number, image = img()): ModelInput & { image: { closed: number } } => ({ frameId, t: frameId * 33, width: 1000, height: 1000, image });
const tick = () => new Promise((r) => setTimeout(r, 5));

function rig(opts: { poseVis?: (i: number) => number; moveNetFails?: boolean; moveNetEmpty?: boolean; budgetMs?: number; toleranceDiag?: number } = {}) {
  const pose = new Fake(desc("mp-pose-full"), () => [poseSet(opts.poseVis)]);
  const light = new Fake(desc("movenet-lightning", "pose", 17), () => (opts.moveNetEmpty ? [] : [cocoSet()]), !!opts.moveNetFails);
  const thunder = new Fake(desc("movenet-thunder", "pose", 17), () => [cocoSet()]);
  const hand = new Fake(desc("mp-hand", "hand", 21));
  const face = new Fake(desc("mp-face", "face", 478));
  const frames: OrchestratedFrame[] = [], skips: SkipRecord[] = [];
  const o = new Orchestrator([pose, light, thunder, hand, face, new Unavail()], { budgetMs: opts.budgetMs ?? 1000, ...(opts.toleranceDiag !== undefined ? { toleranceDiag: opts.toleranceDiag } : {}), onFrame: (f) => frames.push(f), onSkip: (s) => skips.push(s) });
  return { o, pose, light, thunder, hand, face, frames, skips };
}

test("explicit policy for exactly the 36 library exercises; required identifiers exist in the schema", () => {
  assert.equal(POLICIES.length, 36); // 25 + the 11 moved from tap counting (20 Dec 2026)
  assert.deepEqual(new Set(POLICIES.map((p) => p.exerciseId)), new Set(EXERCISE_BY_ID.keys()));
  for (const p of POLICIES) for (const id of requiredIds(p.exerciseId)) assert.ok(SCHEMA_BY_ID.has(id), `${p.exerciseId}: ${id}`);
  assert.deepEqual(requiredIds("calf-raise"), ["body.left_knee", "body.right_knee", "body.left_ankle", "body.right_ankle"]);
});

test("deterministic exercise-aware selection with roles and reasons", () => {
  const { o } = rig();
  const models = [desc("mp-pose-full"), desc("movenet-lightning"), desc("movenet-thunder"), desc("mp-hand", "hand"), desc("mp-face", "face"), RTMW3D_DESCRIPTOR];
  const ctx = { models, budgetMs: 100, estimatesMs: new Map<string, number>() };
  const squat = planFor("squat", ctx);
  assert.deepEqual(squat.map((e) => [e.modelId, e.role, e.run]), [["mp-pose-full", "primary", true], ["movenet-lightning", "verification", true], ["rtmw3d-x", "unavailable", false]]);
  assert.deepEqual(planFor("squat", ctx), squat, "same inputs, same plan");
  assert.ok(planFor("neck-rotation", ctx).some((e) => e.modelId === "mp-face" && e.role === "regional"));
  assert.ok(planFor("elbow-flexion", ctx).some((e) => e.modelId === "mp-hand" && e.role === "regional"));
  assert.match(planFor("calf-raise", ctx).find((e) => e.modelId === "rtmw3d-x")!.reason, /heel and toe/);
  // Budget: measured costs decide what fits after the primary.
  const tight = planFor("elbow-flexion", { ...ctx, budgetMs: 80, estimatesMs: new Map([["mp-pose-full", 60], ["mp-hand", 40], ["movenet-lightning", 30]]) });
  assert.equal(tight.find((e) => e.modelId === "mp-hand")!.run, false);
  assert.match(tight.find((e) => e.modelId === "mp-hand")!.reason, /exceeds remaining budget/);
  // Viewpoint mismatch: verification is not triggered.
  const side = planFor("squat", { ...ctx, view: "side" });
  assert.equal(side.find((e) => e.role === "verification")!.run, false);
  // Without MediaPipe Pose, Thunder becomes primary and its gaps are stated.
  const noMp = planFor("calf-raise", { ...ctx, models: models.filter((m) => m.id !== "mp-pose-full") });
  assert.equal(noMp[0]!.modelId, "movenet-thunder");
  assert.equal(o.plan("squat").length > 0, true);
});

test("sequential inference, bounded queue: newest frame waits, older pending frames are superseded and closed", async () => {
  const { o, pose, frames, skips } = rig();
  await o.setExercise("squat");
  pose.holdNext = true;
  const f0 = frame(0), f1 = frame(1), f2 = frame(2), f3 = frame(3);
  o.submit(f0); await tick();
  o.submit(f1); o.submit(f2); o.submit(f3);
  assert.equal(f1.image.closed, 1); assert.equal(f2.image.closed, 1); assert.equal(f3.image.closed, 0);
  pose.gate!(); await o.flush(); await o.stop();
  assert.deepEqual(frames.map((f) => f.frameId), [0, 3]);
  assert.deepEqual(skips.filter((s) => s.reason === "superseded").map((s) => s.frameId), [1, 2]);
  assert.equal(o.stats.maxConcurrent, 1);
  assert.equal(f0.image.closed, 1); assert.equal(f3.image.closed, 1);
});

test("exercise change cancels in-flight work: its result is stale and never delivered", async () => {
  const { o, pose, light, frames, skips } = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9) });
  await o.setExercise("squat");
  pose.holdNext = true;
  o.submit(frame(0)); await tick();
  const change = o.setExercise("neck-rotation");
  pose.gate!(); await change;
  assert.equal(frames.length, 0);
  assert.ok(skips.some((s) => s.frameId === 0 && s.reason === "stale"));
  assert.equal(light.calls.length, 0, "verification after the change was cancelled, not run");
  o.submit(frame(1)); await o.flush(); await o.stop();
  assert.equal(frames[0]!.exerciseId, "neck-rotation");
});

test("stop during a frame in flight: the frame is discarded as stale, not delivered", async () => {
  const { o, pose, frames, skips } = rig();
  await o.setExercise("squat");
  pose.holdNext = true;
  o.submit(frame(0)); await tick();
  const s = o.stop(); pose.gate!(); await s;
  assert.equal(frames.length, 0);
  assert.ok(skips.some((x) => x.frameId === 0 && x.reason === "stale"));
});

test("stop disposes every loaded model; frames after stop are refused and closed", async () => {
  const { o, pose, light, face, skips } = rig();
  await o.setExercise("neck-rotation");
  assert.equal(face.inits, 1);
  await o.stop();
  assert.ok(pose.disposes >= 1 && light.disposes >= 1 && face.disposes >= 1);
  const f = frame(9); o.submit(f);
  assert.equal(f.image.closed, 1);
  assert.equal(skips.at(-1)!.reason, "not-running");
});

test("verification is confidence-triggered and never turns into a verified measurement", async () => {
  // All required points observed: verification not run.
  let r = rig();
  await r.o.setExercise("squat"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  assert.equal(r.light.calls.length, 0);
  assert.ok(r.frames[0]!.verification.every((v) => v.secondary === "not-run" && /not triggered/.test(v.detail!)));
  // Uncertain left knee: MoveNet runs; its observation is recorded with a distance, primary status unchanged.
  r = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9) });
  await r.o.setExercise("squat"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  const knee = r.frames[0]!.verification.find((v) => v.id === "body.left_knee")!;
  assert.equal(knee.primary, "uncertain");
  assert.equal(knee.secondary, "observed");
  assert.ok(knee.distancePx === undefined || knee.distancePx >= 0);
  assert.ok(r.frames[0]!.observations.some((o) => o.role === "verification" && o.observation.modelId === "movenet-lightning"));
  assert.ok(!JSON.stringify(r.frames[0]!.verification).includes("verified"));
  // Secondary found nothing: recorded as missing.
  r = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9), moveNetEmpty: true });
  await r.o.setExercise("squat"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  assert.equal(r.frames[0]!.verification.find((v) => v.id === "body.left_knee")!.secondary, "missing");
  // Secondary failed: not-run with the failure, never a silent pass.
  r = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9), moveNetFails: true });
  await r.o.setExercise("squat"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  const v = r.frames[0]!.verification.find((x) => x.id === "body.left_knee")!;
  assert.equal(v.secondary, "not-run"); assert.match(v.detail!, /failed: boom/);
  assert.equal(r.o.stats.errors, 1);
});

test("regional crops are placed from the same frame's primary pose; without a primary pose they are skipped with a reason", async () => {
  let r = rig();
  await r.o.setExercise("elbow-flexion"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  assert.equal(r.hand.calls.length, 2);
  assert.ok(r.hand.calls.every((c) => c.roi && c.roi.width > 0));
  assert.deepEqual(r.frames[0]!.executions.filter((e) => e.role === "regional").map((e) => e.target), ["left hand", "right hand"]);
  r = rig();
  r.pose.sets = () => [];
  await r.o.setExercise("neck-rotation"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  assert.equal(r.face.calls.length, 0);
  assert.match(r.frames[0]!.executions.find((e) => e.modelId === "mp-face")!.detail!, /no primary pose/);
  assert.equal(r.frames[0]!.observations.filter((o) => o.role === "primary").length, 1, "the empty primary observation is still recorded, separately");
});

test("the first call of each model is warm-up: recorded separately, not used as its cost", async () => {
  const { o } = rig();
  await o.setExercise("squat");
  o.submit(frame(0)); await o.flush();
  assert.ok(o.warmupMs.has("mp-pose-full"));
  assert.equal(o.estimates().has("mp-pose-full"), false);
  o.submit(frame(1)); await o.flush();
  assert.equal(o.estimates().has("mp-pose-full"), true);
  await o.stop();
});

test("frames are delivered in order only; an older frame arriving later is stale", async () => {
  const { o, frames, skips } = rig();
  await o.setExercise("squat");
  o.submit(frame(5)); await tick(); await tick();
  o.submit(frame(4)); await o.flush(); await o.stop();
  assert.deepEqual(frames.map((f) => f.frameId), [5]);
  assert.ok(skips.some((s) => s.frameId === 4 && s.reason === "stale"));
});

test("day 6B arbitration: crop alone cannot confer regional identity; full-frame verification is unknown-subject; no substitution", async () => {
  // Left wrist (pose 15) at x=0.7,y=0.475 (poseSet). Hand crop reports its wrist 1 px away in the full frame (crop note present).
  const r = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9), toleranceDiag: 0.01 });
  r.hand.sets = (i) => i.roi ? [{ label: "hand-0", space: "image-normalized", confidenceKind: "none", handedness: "Left", landmarks: [{ name: "wrist", index: 0, x: 0.701, y: 0.475 }] }] : [];
  const notes = r.hand.infer.bind(r.hand);
  r.hand.infer = async (i) => ({ ...(await notes(i)), notes: ["crop test"] });
  await r.o.setExercise("elbow-flexion"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  const a = r.frames[0]!.arbitration!;
  assert.ok(Math.abs(a.tolerancePx - 0.01 * Math.hypot(1000, 1000)) < 1e-9);
  const wrist = a.points.find((p) => p.id === "body.left_wrist" && p.space === "image-normalized")!;
  assert.equal(wrist.agreement, "primary-only"); assert.equal(wrist.selected!.modelId, "mp-pose-full"); assert.equal(wrist.selected!.x, 0.7);
  const regional = a.associations.filter((x) => x.role === "regional");
  assert.equal(regional.length, 2);
  assert.ok(regional.every((x) => x.subjectId === null));
  assert.equal(a.rejected.filter(x => x.modelId === "mp-hand" && x.reason === "unknown-subject").length, 2);
  assert.equal(wrist.support.length, 0);
  assert.ok(r.frames[0]!.regionalQuality);
  // Squat with an uncertain knee: MoveNet runs full frame, so it is unknown-subject and never confirms.
  const s = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9), toleranceDiag: 0.02 });
  await s.o.setExercise("squat"); s.o.submit(frame(0)); await s.o.flush(); await s.o.stop();
  const b = s.frames[0]!.arbitration!;
  assert.deepEqual(b.rejected, [{ modelId: "movenet-lightning", reason: "unknown-subject" }]);
  assert.ok(b.points.every((p) => p.agreement === "primary-only" || p.agreement === "unavailable"));
  assert.ok(b.points.every((p) => p.selected === null || p.selected.modelId === "mp-pose-full"));
  // Unset tolerance: no arbitration.
  const c = rig(); await c.o.setExercise("squat"); c.o.submit(frame(0)); await c.o.flush(); await c.o.stop();
  assert.equal(c.frames[0]!.arbitration, undefined);
});

test("day 4C: verifier runs on a patient crop; associated as the same person it may support, but not via its torso anchors", async () => {
  const MAP = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  const r = rig({ poseVis: (i) => (i === 25 ? 0.2 : 0.9), toleranceDiag: 0.01 });
  r.light.sets = () => [{ label: "pose", space: "image-normalized", confidenceKind: "movenet-score",
    landmarks: MAP.map((m, c) => ({ name: COCO[c]!, index: c, x: 0.3 + (m % 2) * 0.4 + 0.001, y: 0.1 + m * 0.025, confidence: 0.8 })) }];
  await r.o.setExercise("squat"); r.o.submit(frame(0)); await r.o.flush(); await r.o.stop();
  const f = r.frames[0]!;
  assert.ok(r.light.calls[0]!.roi, "verification ran on a crop");
  assert.equal(f.association!.decision, "same");
  const a = f.arbitration!;
  assert.equal(a.rejected.length, 0);
  const pt = (id: string) => a.points.find((p) => p.id === id && p.space === "image-normalized")!;
  // COCO joints are defined differently from MediaPipe's (day 2): they support with a recorded distance, never confirm.
  assert.equal(pt("body.right_knee").agreement, "approximate");
  assert.equal(pt("body.right_knee").support[0]!.modelId, "movenet-lightning");
  assert.ok(pt("body.right_knee").support[0]!.distancePx < 2);
  assert.equal(pt("body.left_knee").selected!.status, "uncertain", "support never upgrades an uncertain primary point");
  assert.equal(pt("body.left_shoulder").agreement, "primary-only", "association anchors cannot also confirm");
  assert.equal(pt("body.right_knee").selected!.modelId, "mp-pose-full");
});
