// P0 (19 Dec 2026): an optional model that cannot start or keeps failing must never stop the primary.
// Exact field failure: Movement Lab > Live Intelligence > squat; MoveNet Lightning's files were not installed and the
// development server answered with index.html, so its init rejected with "Failed to parse model JSON …" and
// Orchestrator.setExercise aborted the whole run. Criteria: docs/camera-evidence/2026-12-19_p0-model-loading-criteria.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Orchestrator, type OrchestratedFrame } from "../src/models/orchestrator.ts";
import { type ModelAdapter, type ModelDescriptor, type ModelInput, type ModelObservation, type LandmarkSet } from "../src/models/registry.ts";
import { POSE_NAMES } from "../src/extended/schema.ts";

const desc = (id: string, family: ModelDescriptor["family"] = "pose", landmarkCount = 33): ModelDescriptor => ({ id, label: id, family, landmarkCount, landmarkScheme: "", spaces: ["image-normalized"], confidenceKind: "none", limitations: [], availability: { state: "available" } });
const poseSet = (vis: (i: number) => number = () => 0.9): LandmarkSet => ({ label: "pose", space: "image-normalized", confidenceKind: "mp-visibility",
  landmarks: POSE_NAMES.map((name, i) => ({ name, index: i, x: 0.3 + (i % 2) * 0.4, y: 0.1 + i * 0.025, z: 0, confidence: vis(i) })) });
const PARSE_ERROR = "Failed to parse model JSON of response from /models/secondary/movenet-lightning.json. Please make sure the server is serving valid JSON for this request.";

class Fake implements ModelAdapter {
  inits = 0; disposes = 0; calls = 0;
  readonly descriptor: ModelDescriptor;
  o: { initError?: string; inferFails?: number; sets?: () => LandmarkSet[] };
  constructor(descriptor: ModelDescriptor, o: { initError?: string; inferFails?: number; sets?: () => LandmarkSet[] } = {}) { this.descriptor = descriptor; this.o = o; }
  async init() { this.inits++; if (this.o.initError) throw new Error(this.o.initError); }
  async dispose() { this.disposes++; }
  async infer(input: ModelInput): Promise<ModelObservation> {
    this.calls++;
    await new Promise((r) => setTimeout(r, 1));
    if (this.o.inferFails && this.calls <= this.o.inferFails) throw new Error("movenet error");
    return { modelId: this.descriptor.id, frameId: input.frameId, t: input.t, imageWidth: input.width, imageHeight: input.height, latencyMs: 1, sets: this.o.sets?.() ?? [] };
  }
}
const frame = (frameId: number): ModelInput => ({ frameId, t: frameId * 33, width: 1000, height: 1000, image: { close() {} } });

// uncertainKnee: the primary leaves a required point uncertain, so the conditional verifier runs on every frame.
function rig(o: { poseInit?: string; lightInit?: string; lightInferFails?: number; uncertainKnee?: boolean } = {}) {
  const vis = o.uncertainKnee ? (i: number) => (i === 25 ? 0.2 : 0.9) : undefined;
  const pose = new Fake(desc("mp-pose-full"), { ...(o.poseInit ? { initError: o.poseInit } : {}), sets: () => [poseSet(vis)] });
  const light = new Fake(desc("movenet-lightning", "pose", 17), { ...(o.lightInit ? { initError: o.lightInit } : {}), ...(o.lightInferFails ? { inferFails: o.lightInferFails } : {}) });
  const frames: OrchestratedFrame[] = [];
  const orch = new Orchestrator([pose, light], { budgetMs: 1000, onFrame: (f) => frames.push(f) });
  return { orch, pose, light, frames };
}
async function run(orch: Orchestrator, n: number) { for (let i = 1; i <= n; i++) { orch.submit(frame(i)); await orch.flush(); } }

test("P0-3: MoveNet failing to start (HTML instead of model JSON) no longer stops the squat run", async () => {
  const { orch, light, frames } = rig({ lightInit: PARSE_ERROR });
  assert.ok(orch.plan("squat").some((e) => e.modelId === "movenet-lightning" && e.role === "verification"), "precondition: squat plans MoveNet");
  await orch.setExercise("squat"); // threw before the fix
  assert.equal(light.inits, 1);
  const status = orch.modelStatus();
  assert.deepEqual(status.find((s) => s.modelId === "mp-pose-full"), { modelId: "mp-pose-full", state: "ready" });
  const mn = status.find((s) => s.modelId === "movenet-lightning")!;
  assert.equal(mn.state, "failed");
  assert.match(mn.reason!, /Failed to parse model JSON/);
  const plan = orch.plan();
  assert.deepEqual(plan.find((e) => e.modelId === "movenet-lightning")?.role, "unavailable");
  assert.match(plan.find((e) => e.modelId === "movenet-lightning")!.reason, /could not start/);
  await run(orch, 5);
  assert.equal(frames.length, 5, "the primary delivers every frame");
  assert.ok(frames.every((f) => f.executions.every((x) => x.modelId !== "movenet-lightning")), "the failed model is not called");
  assert.equal(orch.stats.errors, 0);
  assert.equal(orch.stats.primaryErrors, 0);
});

test("P0-3: a failed optional model is not retried when the same exercise is reselected (preflight), but is on a new selection", async () => {
  const { orch, light } = rig({ lightInit: PARSE_ERROR });
  await orch.setExercise("squat");
  assert.equal(orch.modelStatus().find((s) => s.modelId === "movenet-lightning")!.state, "failed");
  light.o.initError = undefined; // files installed meanwhile
  await orch.setExercise("squat");
  assert.equal(light.inits, 1, "same exercise: no second start-up attempt");
  assert.equal(orch.modelStatus().find((s) => s.modelId === "movenet-lightning")!.state, "failed");
  orch.retryFailed();
  await orch.setExercise("squat");
  assert.equal(light.inits, 2);
  assert.equal(orch.modelStatus().find((s) => s.modelId === "movenet-lightning")!.state, "ready");
  assert.equal(orch.plan().find((e) => e.modelId === "movenet-lightning")?.role, "verification");
});

test("P0-4: a primary that cannot start still fails clearly", async () => {
  const { orch } = rig({ poseInit: "pose model missing" });
  await assert.rejects(orch.setExercise("squat"), /primary model mp-pose-full could not start: pose model missing/);
});

test("P0-5: an optional model failing 3 times in a row is switched off; the run continues", async () => {
  const { orch, frames } = rig({ lightInferFails: 1000, uncertainKnee: true });
  await orch.setExercise("squat");
  await run(orch, 8);
  assert.equal(frames.length, 8);
  const lightCalls = frames.flatMap((f) => f.executions).filter((x) => x.modelId === "movenet-lightning");
  assert.equal(lightCalls.length, 3, "called until the third consecutive error, then not again");
  assert.equal(orch.stats.errors, 3);
  assert.equal(orch.stats.primaryErrors, 0);
  const mn = orch.modelStatus().find((s) => s.modelId === "movenet-lightning")!;
  assert.equal(mn.state, "failed");
  assert.match(mn.reason!, /3 consecutive errors/);
});

test("P0-5: an occasional optional error does not switch the model off", async () => {
  const { orch, frames } = rig({ lightInferFails: 2, uncertainKnee: true });
  await orch.setExercise("squat");
  await run(orch, 6);
  assert.equal(frames.flatMap((f) => f.executions).filter((x) => x.modelId === "movenet-lightning").length, 6);
  assert.equal(orch.modelStatus().find((s) => s.modelId === "movenet-lightning")!.state, "ready");
});
