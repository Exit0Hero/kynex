import { test } from "node:test";
import assert from "node:assert/strict";
import { DepthNet, depthNetFor, readDepthWeights, type DepthWeights } from "../src/depth-net.ts";
import { makeFrame } from "./synthetic.ts";

// a network that changes nothing: the readings must then be plain geometry of the body points handed in
const still = (blocks = 1, h = 4): DepthWeights => {
  const z = (...shape: number[]) => ({ shape, data: new Float32Array(shape.reduce((a, b) => a * b, 1)) }), one = { shape: [h], data: new Float32Array(h).fill(1) };
  const tensors: DepthWeights["tensors"] = { "a.weight": z(h, 17 * 6 * 2), "a.bias": z(h), "n.weight": one, "n.bias": z(h), "o.weight": z(36, h), "o.bias": z(36), "u.weight": z(8, h), "u.bias": { shape: [8], data: new Float32Array(8).fill(Math.log(5)) } };
  for (let b = 0; b < blocks; b++) Object.assign(tensors, { [`b.${b}.0.weight`]: one, [`b.${b}.0.bias`]: z(h), [`b.${b}.1.weight`]: z(h, h), [`b.${b}.1.bias`]: z(h), [`b.${b}.4.weight`]: z(h, h), [`b.${b}.4.bias`]: z(h) });
  return { lagsMs: [0, 100], blocks, tensors };
};

test("with a network that adds nothing, the knee bend is the body points' own knee bend", () => {
  const net = new DepthNet(still());
  for (const kneeFlex of [0, 40, 90]) {
    const r = new DepthNet(still()).update(makeFrame(0, { kneeFlex }));
    assert.ok(r); assert.ok(Math.abs(r.angle.knee[0] - kneeFlex) < 3, `${r.angle.knee[0]} for ${kneeFlex}`);
    assert.ok(Math.abs(r.expectedError.elbow[1] - 5) < 1e-3);
  }
  assert.ok(net.update(makeFrame(0, {})));
});

test("time going back or a long gap starts afresh instead of mixing two people", () => {
  const net = new DepthNet(still());
  net.update(makeFrame(0, { kneeFlex: 90 })); net.update(makeFrame(5000, { kneeFlex: 0 }));
  const again = net.update(makeFrame(100, { kneeFlex: 40 }));
  assert.deepEqual(again?.angle, new DepthNet(still()).update(makeFrame(100, { kneeFlex: 40 }))?.angle);
});

test("body points that are missing give no reading, never a guess", () => {
  const f = makeFrame(0, {});
  assert.equal(new DepthNet(still()).update({ ...f, world: [] } as never), null);
});

test("weights file: names, shapes and values come back", () => {
  const head = new TextEncoder().encode(JSON.stringify({ lagsMs: [0], blocks: 0, tensors: [{ name: "a.bias", shape: [2], scale: 0.5 }] }) + "\n"), file = new Uint8Array(head.length + 4);
  file.set(head); new DataView(file.buffer).setInt16(head.length, 3, true); new DataView(file.buffer).setInt16(head.length + 2, -4, true);
  assert.deepEqual([...readDepthWeights(file).tensors["a.bias"]!.data], [1.5, -2]);
});

test("an exercise it was not trained on gets no correction at all", () => {
  assert.ok(depthNetFor("elbow-flexion", still()));
  for (const id of ["lunge", "shoulder-press", "heel-raise", ""]) assert.equal(depthNetFor(id, still()), null);
});
