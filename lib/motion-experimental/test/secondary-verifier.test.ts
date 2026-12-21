import assert from "node:assert/strict";
import { test } from "node:test";
import { SecondaryClient, type FromSecondary, type SecondaryTransport, type ToSecondary } from "../src/secondary/client.ts";
import { SecondaryVerifier } from "../src/secondary/verifier.ts";
import { COCO_TO_MEDIAPIPE, letterbox } from "../src/secondary/adapters.ts";
import { makeFrame } from "./synthetic.ts";
import type { PoseFrame } from "../src/types.ts";

const W = 640, H = 480;
/** Encodes a pose as MoveNet output for the given crop (inverse of decodeMoveNetRoi). */
function encode(f: PoseFrame, roi: { x: number; y: number; width: number; height: number }, size = 192): Float32Array {
  const box = letterbox(roi.width * W, roi.height * H, size);
  const v = new Float32Array(51);
  COCO_TO_MEDIAPIPE.forEach((i, c) => {
    const p = f.image[i]!;
    v[c * 3] = (((p.y - roi.y) / roi.height) * box.height + box.y) / size;
    v[c * 3 + 1] = (((p.x - roi.x) / roi.width) * box.width + box.x) / size;
    v[c * 3 + 2] = 0.9;
  });
  return v;
}

function rig(opts: { failLoad?: boolean; truth?: (t: number) => PoseFrame } = {}) {
  const pending: (() => void)[] = [];
  const make = (): SecondaryTransport => {
    let cb = (_: FromSecondary) => {};
    return {
      post: (m: ToSecondary) => {
        if (m.type === "load") pending.push(() => cb(opts.failLoad ? { type: "load-error", kind: m.kind, session: m.session, message: "no model" } : { type: "loaded", kind: m.kind, session: m.session, loadMs: 1, backend: "fake" }));
        if (m.type === "infer") {
          const truth = opts.truth?.(m.t) ?? makeFrame(m.t, {});
          pending.push(() => cb({ type: "result", kind: m.kind, id: m.id, session: m.session, t: m.t, inferMs: 20, width: W, height: H, keypoints: encode(truth, m.roi!), ...(m.roi ? { roi: m.roi } : {}) }));
        }
      },
      onMessage: (c) => { cb = c; },
      terminate: () => {},
    };
  };
  const client = new SecondaryClient(make);
  client.begin();
  const flush = async () => { while (pending.length) pending.shift()!(); await new Promise((r) => setTimeout(r, 0)); };
  return { client, flush };
}
const aspect = (f: PoseFrame) => ({ ...f, aspect: W / H });
const img = () => ({ close() {} });

test("live verification: a guard flag triggers MoveNet; a confident primary error is vetoed; correct joints confirmed", async () => {
  const { client, flush } = rig();
  const v = new SecondaryVerifier(client, { kinds: ["movenet-lightning"], need: { requiredJoints: [23, 25, 27] } });
  let t = 0;
  const step = async (f: PoseFrame, jumped: number[] = []) => { const r = v.step(f, f, { costMs: 20, jumped }, img); await flush(); return r; };
  for (; t < 700; t += 33) await step(aspect(makeFrame(t, {})));
  // Primary misplaces the left knee by 0.1 (0.48 torso) with full confidence; the guard flags it.
  const bad = (tt: number) => { const f = aspect(makeFrame(tt, {})); f.image[25] = { ...f.image[25]!, x: f.image[25]!.x + 0.1 }; return f; };
  const r1 = await step(bad(t), [25]); t += 33;
  assert.equal(r1.dispatched?.trigger, "anatomy");
  assert.ok(r1.events.some((e) => e.type === "load"), "first dispatch loads the model");
  for (; t < 1700; t += 33) await step(bad(t), [25]);
  const r2 = v.step(bad(t), bad(t), { costMs: 20, jumped: [25] }, img);
  assert.ok(v.stats.results >= 1, "real (fake-worker) inference completed");
  assert.ok(r2.vetoed.includes(25), `knee vetoed: ${JSON.stringify(v.stats)}`);
  assert.equal(r2.frame!.image[25]!.visibility, 0);
  assert.equal(r2.frame!.image[25]!.x, bad(t).image[25]!.x, "coordinates untouched");
  assert.ok(r2.confirmed.includes(27) && !r2.confirmed.includes(25), "ankle confirmed, knee not");
  v.end();
});

test("load failure: model disabled for the session, frames pass through unchanged", async () => {
  const { client, flush } = rig({ failLoad: true });
  const v = new SecondaryVerifier(client, { kinds: ["movenet-lightning"], need: { requiredJoints: [25] } });
  let t = 0, last: ReturnType<SecondaryVerifier["step"]> | null = null;
  for (; t < 3000; t += 33) { const f = aspect(makeFrame(t, {})); last = v.step(f, f, { costMs: 20, jumped: t > 700 ? [25] : [] }, img); await flush(); assert.equal(last.frame, f); }
  assert.equal(v.orchestrator.modelState("movenet-lightning"), "failed");
  assert.equal(v.stats.failures, 1);
  assert.equal(v.armed(t), false, "nothing usable: never armed again");
});

test("no camera image for the frame: the dispatch is abandoned, not sent with another frame's image", async () => {
  const { client, flush } = rig();
  const v = new SecondaryVerifier(client, { kinds: ["movenet-lightning"], need: { requiredJoints: [25] } });
  let t = 0;
  for (; t < 3000; t += 33) { const f = aspect(makeFrame(t, {})); v.step(f, f, { costMs: 20, jumped: t > 700 ? [25] : [] }, () => null); await flush(); }
  assert.equal(v.stats.dispatches, 0);
  assert.ok(v.stats.noImage >= 1);
});

test("end(): no dispatch afterwards, verdicts dropped", async () => {
  const { client, flush } = rig();
  const v = new SecondaryVerifier(client, { kinds: ["movenet-lightning"], need: { requiredJoints: [25] } });
  v.end();
  for (let t = 0; t < 3000; t += 33) { const f = aspect(makeFrame(t, {})); const r = v.step(f, f, { costMs: 20, jumped: [25] }, img); await flush(); assert.equal(r.dispatched, null); }
});

test("guard.confirm releases an adaptive hold on the next frame", async () => {
  const { JointJumpGuard } = await import("../src/joint-jump.ts");
  const g = new JointJumpGuard({ adaptive: true });
  let t = 0;
  for (; t <= 400; t += 33) g.apply(makeFrame(t, {}));
  const moved = (tt: number) => { const f = makeFrame(tt, {}); f.image[15] = { ...f.image[15]!, x: f.image[15]!.x + 0.09 }; return f; };
  assert.deepEqual(g.apply(moved(t)).jumped, [15]); t += 33;
  assert.deepEqual(g.apply(moved(t)).jumped, [15]); t += 33;
  g.confirm([15]);
  assert.deepEqual(g.apply(moved(t)).jumped, [], "released by an independent confirmation");
});

test("P5.1: preload loads the model at session start; the first trigger verifies; verdict reports source-frame confirmations", async () => {
  const { client, flush } = rig();
  const v = new SecondaryVerifier(client, { kinds: ["movenet-lightning"], need: { requiredJoints: [25] }, preload: true });
  await flush();
  assert.equal(v.orchestrator.modelState("movenet-lightning"), "loaded");
  let t = 0, verdict: unknown = null;
  for (; t < 2000; t += 33) { const f = aspect(makeFrame(t, {})); const r = v.step(f, f, { costMs: 20, jumped: t > 700 ? [25] : [] }, img); await flush(); if (r.verdict) verdict = r.verdict; }
  assert.ok(v.stats.results >= 1, "first trigger verified (no dispatch spent on loading)");
  assert.ok(verdict && (verdict as { confirmed: number[] }).confirmed.includes(25));
  v.end();
});

test("reacquisition discards both cached and in-flight verdicts without disabling the model", async () => {
  const { client, flush } = rig();
  const v = new SecondaryVerifier(client, {
    kinds: ["movenet-lightning"], need: { requiredJoints: [25] }, preload: true,
  });
  await flush();
  const bad = (t: number) => {
    const f = aspect(makeFrame(t, {}));
    f.image[25] = { ...f.image[25]!, x: f.image[25]!.x + 0.1 };
    return f;
  };
  const step = (t: number) => {
    const f = bad(t);
    return v.step(f, f, { costMs: 20, jumped: [25] }, img);
  };
  let t = 0;
  for (; t < 3000; t += 33) {
    step(t);
    await flush();
    // Wait for a completed inference and then test the cached verdict before it expires.
    if (v.stats.results > 0) break;
  }
  assert.ok(v.stats.results > 0);
  const before = step(t + 33);
  assert.ok(before.vetoed.includes(25), "previous subject has a concrete veto");
  v.resetSubject();
  const acquired = step(t + 66);
  assert.deepEqual(acquired.vetoed, []);
  assert.deepEqual(acquired.confirmed, []);
  assert.equal(acquired.verdict, undefined);
  await flush();
  // Arrange an in-flight request, then change epoch before its response arrives.
  for (t += 99; t < 6000; t += 33) {
    const dispatched = v.stats.dispatches;
    step(t);
    if (v.stats.dispatches > dispatched) break;
    await flush();
  }
  assert.ok(t < 6000, "second inference dispatched");
  const results = v.stats.results;
  v.resetSubject();
  await flush();
  assert.equal(v.stats.results, results, "old epoch response cannot restore a verdict");
  const fresh = step(t + 33);
  assert.deepEqual(fresh.vetoed, []);
  assert.deepEqual(fresh.confirmed, []);
  assert.equal(fresh.verdict, undefined);
  assert.equal(v.orchestrator.modelState("movenet-lightning"), "loaded");
  // A subsequent subject can still get a valid independent result.
  for (t += 66; t < 9000 && v.stats.results === results; t += 33) {
    step(t);
    await flush();
  }
  assert.ok(v.stats.results > results);
  v.end();
});
