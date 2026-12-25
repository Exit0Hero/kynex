import { test } from "node:test";
import assert from "node:assert/strict";
import { SceneSentinel, SentinelSchedule, poseRegion, SENTINEL_W as W, SENTINEL_H as H, SENTINEL_QUIET_MS, SENTINEL_BACKSTOP_MS } from "./scene-sentinel.ts";

const flat = (v = 100) => new Uint8Array(W * H).fill(v);
const paint = (f: Uint8Array, x0: number, y0: number, x1: number, y1: number, v: number) => { for (let y = Math.floor(y0 * H); y < y1 * H; y++) for (let x = Math.floor(x0 * W); x < x1 * W; x++) f[y * W + x] = v; return f; };
const patient = [0.35, 0.1, 0.55, 0.95] as const;

test("SN-u1 the first frame never claims stillness; a still scene is still", () => {
  const s = new SceneSentinel();
  assert.equal(s.update(flat(), patient).moving, true);
  assert.equal(s.update(flat(), patient).moving, false);
});

test("SN-u2 the patient moving inside their own region does not trigger; anything moving outside does", () => {
  const s = new SceneSentinel();
  s.update(flat(), patient);
  assert.equal(s.update(paint(flat(), 0.38, 0.2, 0.52, 0.9, 200), patient).moving, false, "own movement");
  s.update(flat(), patient);
  assert.equal(s.update(paint(flat(), 0.85, 0.3, 0.95, 0.9, 200), patient).moving, true, "a person entering at the side (a sudden large change)");
  const d = new SceneSentinel(); d.update(flat(), patient);
  assert.equal(d.update(paint(flat(), 0.9, 0.5, 0.94, 0.56, 200), patient).moving, false, "a small change on one frame only: debounced");
  assert.equal(d.update(paint(flat(), 0.9, 0.6, 0.94, 0.66, 200), patient).moving, true, "the same small change on the next frame: counts");
});

test("SN-u3 camera shake or a light change moves the whole picture and triggers", () => {
  const s = new SceneSentinel();
  s.update(flat(100), patient);
  assert.equal(s.update(flat(130), patient).moving, true);
});

test("SN-u4 small sensor noise does not trigger", () => {
  const s = new SceneSentinel();
  const noisy = () => { const f = flat(); for (let i = 0; i < f.length; i++) f[i] = 100 + ((i * 7919) % 11) - 5; return f; };
  s.update(noisy(), patient);
  assert.equal(s.update(noisy().map((v, i) => v + ((i % 3) - 1) * 4), patient).moving, false);
});

test("SN-u5 with no region, or a patient filling the picture, it never claims stillness", () => {
  const s = new SceneSentinel();
  s.update(flat(), null); assert.equal(s.update(flat(), null).moving, false, "no region: the whole picture is checked");
  const t = new SceneSentinel(); t.update(flat(), [0, 0, 1, 1]);
  assert.equal(t.update(flat(), [0, 0, 1, 1]).moving, true);
});

test("SN-u6 schedule: one-person only after the quiet time, back to two at once on movement or doubt, and a backstop", () => {
  const sc = new SentinelSchedule(), still = { share: 0, moving: false }, mov = { share: 1, moving: true };
  let t = 0;
  for (; t < SENTINEL_QUIET_MS; t += 67) assert.equal(sc.decide(t, still, true), "two");
  assert.equal(sc.decide(t, still, true), "one");
  assert.equal(sc.decide(t += 67, mov, true), "two", "movement: the same frame is two-person");
  assert.equal(sc.decide(t += 67, still, true), "two", "quiet time starts again");
  assert.equal(sc.decide(t += 67, still, false), "two", "not established");
  const s2 = new SentinelSchedule(); let u = 0, last = 0, maxGap = 0;
  for (; u < 20000; u += 67) { if (s2.decide(u, still, true) === "two") { maxGap = Math.max(maxGap, u - last); last = u; } }
  assert.ok(maxGap <= SENTINEL_BACKSTOP_MS + 67, `backstop ${maxGap}`);
});

test("SN-u7 poseRegion uses visible points only", () => {
  const pts = Array.from({ length: 33 }, (_, i) => ({ x: 0.4 + (i % 5) * 0.02, y: 0.1 + i * 0.02, visibility: i === 0 ? 0.1 : 0.9 }));
  const r = poseRegion(pts)!;
  assert.ok(r[1] > 0.1, "the invisible point is left out");
  assert.equal(poseRegion(pts.slice(0, 3)), null);
});

test("SN-u8 attempt 2: the patient's own region over the last second is ignored (a squat moving the box down)", () => {
  const s = new SceneSentinel();
  const body = (top: number) => paint(flat(), 0.38, top, 0.52, 0.95, 200);
  s.update(body(0.1), [0.38, 0.1, 0.52, 0.95]);
  // the head leaves the top of a now lower box: inside the 1 s union, so not movement outside
  assert.equal(s.update(body(0.4), [0.38, 0.4, 0.52, 0.95]).moving, false);
  assert.equal(s.update(body(0.4), [0.38, 0.4, 0.52, 0.95]).moving, false);
});
