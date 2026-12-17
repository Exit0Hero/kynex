import assert from "node:assert/strict";
import { test } from "node:test";
import { ModelRegistry, RTMW3D_DESCRIPTOR, type ModelAdapter, type ModelDescriptor, type ModelInput, type ModelObservation } from "../src/models/registry.ts";

const desc = (id: string, over: Partial<ModelDescriptor> = {}): ModelDescriptor => ({
  id, label: id, family: "pose", landmarkCount: 4, landmarkScheme: "test", spaces: ["image-normalized"], confidenceKind: "none", limitations: [], availability: { state: "available" }, ...over,
});
/** Fake adapter that records lifecycle calls into a shared log and detects overlapping inference. */
function fake(id: string, log: string[], opts: { lms?: number; failInit?: boolean; delay?: number } = {}): ModelAdapter {
  let live = false, inFlight = 0;
  return {
    descriptor: desc(id),
    async init() { log.push(`init ${id}`); if (opts.failInit) throw new Error("boom"); live = true; },
    async infer(i: ModelInput): Promise<ModelObservation> {
      if (!live) throw new Error(`${id} not initialised`);
      inFlight++; if (inFlight > 1) throw new Error("overlap");
      await new Promise((r) => setTimeout(r, opts.delay ?? 1));
      inFlight--;
      log.push(`infer ${id} ${i.frameId}`);
      const n = opts.lms ?? 4;
      return { modelId: id, frameId: i.frameId, t: i.t, imageWidth: i.width, imageHeight: i.height, latencyMs: 5 + i.frameId,
        sets: n ? [{ label: "pose", space: "image-normalized", confidenceKind: "none", landmarks: Array.from({ length: n }, (_, k) => ({ name: `p${k}`, index: k, x: 0.5, y: 0.5 })) }] : [] };
    },
    async dispose() { log.push(`dispose ${id}`); live = false; },
  };
}
const frames = (n: number, closed: number[] = []) => async function* () {
  for (let i = 0; i < n; i++) yield { frameId: i, t: i * 66, width: 640, height: 480, image: { close: () => closed.push(i) } };
};

test("only one model is initialised at a time; select disposes the previous model first", async () => {
  const log: string[] = [], r = new ModelRegistry();
  r.register(fake("a", log)); r.register(fake("b", log));
  await r.select("a"); await r.select("b");
  assert.deepEqual(log, ["init a", "dispose a", "init b"]);
  assert.equal(r.activeId, "b");
  await r.release(); await r.release();
  assert.deepEqual(log.slice(-1), ["dispose b"]);
  assert.equal(r.activeId, null);
});

test("concurrent infer calls are serialised (no overlapping inference)", async () => {
  const log: string[] = [], r = new ModelRegistry();
  r.register(fake("a", log, { delay: 5 }));
  await r.select("a");
  const outs = await Promise.all([0, 1, 2].map((i) => r.infer({ frameId: i, t: i, width: 1, height: 1, image: null })));
  assert.deepEqual(outs.map((o) => o.frameId), [0, 1, 2]);
});

test("compare runs models strictly one after another on identical frames and closes every frame", async () => {
  const log: string[] = [], closed: number[] = [], r = new ModelRegistry();
  r.register(fake("a", log)); r.register(fake("b", log, { lms: 2 }));
  const d = await r.compare(["a", "b"], frames(3, closed));
  assert.deepEqual(log, ["init a", "infer a 0", "infer a 1", "infer a 2", "dispose a", "init b", "infer b 0", "infer b 1", "infer b 2", "dispose b"]);
  assert.equal(closed.length, 6);
  const [da, db] = d;
  assert.equal(da!.calls, 3); assert.equal(da!.detectionRate, 1); assert.equal(da!.primaryCoverage, 1);
  assert.equal(db!.primaryCoverage, 0.5);
  assert.equal(da!.latencyP50, 6);
});

test("no detection is reported as an empty observation, not as placeholder landmarks", async () => {
  const log: string[] = [], r = new ModelRegistry();
  r.register(fake("a", log, { lms: 0 }));
  const [d] = await r.compare(["a"], frames(2));
  assert.equal(d!.detectionRate, 0); assert.equal(d!.meanLandmarks, 0);
});

test("unavailable models are listed but cannot be selected or compared", async () => {
  const log: string[] = [], r = new ModelRegistry();
  r.register({ ...fake("x", log), descriptor: RTMW3D_DESCRIPTOR });
  assert.equal(r.list()[0]!.availability.state, "unavailable");
  await assert.rejects(r.select("rtmw3d-x"), /unavailable/);
  assert.deepEqual(await r.compare(["rtmw3d-x"], frames(1)), []);
  assert.deepEqual(log, []);
});

test("an init failure is recorded, the model is disposed, and the next model still runs", async () => {
  const log: string[] = [], r = new ModelRegistry();
  r.register(fake("bad", log, { failInit: true })); r.register(fake("ok", log));
  const d = await r.compare(["bad", "ok"], frames(1));
  assert.equal(d[0]!.lastError, "boom"); assert.equal(d[0]!.calls, 0);
  assert.equal(d[1]!.calls, 1);
  assert.deepEqual(log, ["init bad", "dispose bad", "init ok", "infer ok 0", "dispose ok"]);
  assert.equal(r.activeId, null);
});

test("duplicate registration is refused", () => {
  const r = new ModelRegistry(); r.register(fake("a", []));
  assert.throws(() => r.register(fake("a", [])), /already registered/);
});
