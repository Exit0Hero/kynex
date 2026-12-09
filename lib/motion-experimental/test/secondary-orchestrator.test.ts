import assert from "node:assert/strict";
import { test } from "node:test";
import { AdaptiveOrchestrator, LOW_CONF_MS, MIN_INTERVAL_MS, type ExerciseNeed } from "../src/secondary/orchestrator.ts";

const SQUAT: ExerciseNeed = { requiredJoints: [23, 24, 25, 26, 27, 28] };
const vis = (low: number[] = [], v = 0.3) => Array.from({ length: 33 }, (_, i) => (low.includes(i) ? v : 0.95));
/** Feed n frames at 30 fps from t0, cost ms each. */
function feed(o: AdaptiveOrchestrator, t0: number, n: number, opts: { cost?: number; low?: number[]; anatomy?: boolean; gap?: number } = {}) {
  let t = t0; const decisions = [];
  for (let k = 0; k < n; k++) {
    t += opts.gap ?? 33.3;
    o.observePrimary({ t, costMs: opts.cost ?? 25, visibility: vis(opts.low), anatomyFlag: opts.anatomy });
    const d = o.decide(t);
    if (d) decisions.push({ t, ...d });
  }
  return { t, decisions };
}

test("no dispatch before 10 primary frames have been observed (budgets judgeable)", () => {
  const o = new AdaptiveOrchestrator(["movenet-lightning"], SQUAT);
  const r = feed(o, 0, 10, { low: [27] });
  assert.equal(r.decisions.length, 0, "10 frames give 9 intervals: not yet judgeable");
});

test("nothing runs while the primary is confident and no switch asks for audits (no model on every frame)", () => {
  const o = new AdaptiveOrchestrator(["movenet-lightning", "rtmpose"], SQUAT);
  assert.equal(feed(o, 0, 900).decisions.length, 0);
});

test("low confidence on a required joint for >= 200 ms triggers the cheapest independent model, once in flight", () => {
  const o = new AdaptiveOrchestrator(["movenet-thunder", "movenet-lightning", "hand"], SQUAT);
  const { decisions } = feed(o, 0, 60, { low: [27] });
  assert.equal(decisions.length, 1, "one in flight, no queue");
  assert.equal(decisions[0]!.kind, "movenet-lightning");
  assert.equal(decisions[0]!.trigger, "low-confidence");
  assert.ok(decisions[0]!.t >= LOW_CONF_MS);
  assert.equal(decisions[0]!.load, true);
});

test("dispatches are spaced by MIN_INTERVAL_MS and escalate after a disputed result", () => {
  const o = new AdaptiveOrchestrator(["movenet-lightning", "movenet-thunder"], SQUAT);
  let r = feed(o, 0, 20, { low: [27] });
  assert.equal(r.decisions.length, 1);
  const first = r.decisions[0]!.t;
  o.completed("movenet-lightning", 80, { compared: 10, disputed: 4 });
  r = feed(o, r.t, 60, { low: [27] });
  assert.ok(r.decisions.length >= 1);
  assert.equal(r.decisions[0]!.kind, "movenet-thunder", "escalated");
  assert.ok(r.decisions[0]!.t - first >= MIN_INTERVAL_MS, `spacing ${r.decisions[0]!.t - first}`);
});

test("a same-family or hand-only model is never used to verify the body", () => {
  const o = new AdaptiveOrchestrator(["hand"], SQUAT);
  assert.equal(feed(o, 0, 60, { low: [27] }).decisions.length, 0);
});

test("anatomy flags trigger verification", () => {
  const o = new AdaptiveOrchestrator(["rtmpose"], SQUAT);
  const r = feed(o, 0, 20, { anatomy: true });
  assert.equal(r.decisions[0]?.trigger, "anatomy");
});

test("budgets: high primary cost or long frame gaps suspend secondaries", () => {
  const a = new AdaptiveOrchestrator(["movenet-lightning"], SQUAT);
  assert.equal(feed(a, 0, 60, { low: [27], cost: 60 }).decisions.length, 0);
  assert.match(a.suspendReason ?? "", /primary cost/);
  const b = new AdaptiveOrchestrator(["movenet-lightning"], SQUAT);
  assert.equal(feed(b, 0, 60, { low: [27], gap: 140 }).decisions.length, 0);
  assert.match(b.suspendReason ?? "", /frame gap/);
});

test("thermal proxy: a sustained frame-rate drop against the session baseline suspends secondaries", () => {
  const o = new AdaptiveOrchestrator(["movenet-lightning"], SQUAT, { budgets: { frameGapMs: 1000 } });
  let r = feed(o, 0, 330); // 11 s at 30 fps: baseline
  r = feed(o, r.t, 250, { gap: 45 }); // ~22 fps for 11 s
  const after = feed(o, r.t, 30, { low: [27], gap: 45 });
  assert.equal(after.decisions.length, 0);
  assert.match(o.suspendReason ?? "", /frame rate/);
});

test("a model that fails to load is dropped; the next one is used; with none left nothing runs", () => {
  const o = new AdaptiveOrchestrator(["movenet-lightning", "rtmpose"], SQUAT);
  let r = feed(o, 0, 20, { low: [27] });
  o.failed(r.decisions[0]!.kind);
  r = feed(o, r.t, 40, { low: [27] });
  assert.equal(r.decisions[0]!.kind, "rtmpose");
  o.failed("rtmpose");
  assert.deepEqual(o.usable(), []);
  assert.equal(feed(o, r.t, 60, { low: [27] }).decisions.length, 0);
});

test("two slow inferences disable that model for the session", () => {
  const o = new AdaptiveOrchestrator(["movenet-lightning"], SQUAT);
  let r = feed(o, 0, 20, { low: [27] });
  o.completed("movenet-lightning", 500);
  r = feed(o, r.t, 40, { low: [27] });
  o.completed("movenet-lightning", 500);
  assert.equal(o.modelState("movenet-lightning"), "disabled");
});

test("memory cap: models that do not fit are never loaded; LRU models are unloaded to make room", () => {
  const tight = new AdaptiveOrchestrator(["rtmw"], { requiredJoints: [27, 28], feet: true }, { budgets: { memoryMB: 40 } });
  assert.equal(feed(tight, 0, 60).decisions.length, 0);
  assert.equal(tight.modelState("rtmw"), "disabled");
  const o = new AdaptiveOrchestrator(["movenet-lightning", "rtmpose"], SQUAT, { budgets: { memoryMB: 35 } });
  let r = feed(o, 0, 20, { low: [27] });
  assert.equal(r.decisions[0]!.kind, "movenet-lightning");
  o.completed("movenet-lightning", 50, { compared: 2, disputed: 0 }); // inconclusive -> escalate to rtmpose (rank 2)
  r = feed(o, r.t, 40, { low: [27] });
  assert.equal(r.decisions[0]!.kind, "rtmpose");
  assert.deepEqual(r.decisions[0]!.unload, ["movenet-lightning"]);
});

test("distal needs run at a low rate with a model that provides them", () => {
  const o = new AdaptiveOrchestrator(["rtmw", "movenet-lightning"], { requiredJoints: [27, 28], feet: true });
  const all = [];
  let t = 0;
  for (let k = 0; k < 300; k++) { // 10 s; each inference completes in the next frame
    const r = feed(o, t, 1); t = r.t;
    for (const d of r.decisions) { all.push(d); o.completed(d.kind, 120); }
  }
  assert.ok(all.length >= 2 && all.length <= 3, String(all.length));
  assert.ok(all.every((d) => d.kind === "rtmw" && d.trigger === "distal"));
});

// ---- Phase 4 (P4.8): relative budgets ----
import { AdaptiveOrchestrator as Orch, RELATIVE_BASELINE_MS } from "../src/secondary/orchestrator.ts";
const visAll = Array.from({ length: 33 }, () => 0.95);
function feedRel(o: InstanceType<typeof Orch>, from: number, to: number, cost: number, gap: number, anatomy = false) {
  for (let t = from; t < to; t += gap) o.observePrimary({ t, costMs: cost, visibility: visAll, anatomyFlag: anatomy });
  return to;
}
test("relative budgets: a slow but steady device (70 ms primary) may verify; the fixed budget never would", () => {
  const rel = new Orch(["movenet-lightning"], { requiredJoints: [25] }, { relative: true });
  const abs = new Orch(["movenet-lightning"], { requiredJoints: [25] });
  let t = feedRel(rel, 0, RELATIVE_BASELINE_MS + 200, 70, 75);
  feedRel(abs, 0, RELATIVE_BASELINE_MS + 200, 70, 75);
  t = feedRel(rel, t, t + 300, 70, 75, true); feedRel(abs, t - 300, t, 70, 75, true);
  assert.ok(rel.decide(t), "relative: dispatch");
  assert.equal(abs.decide(t), null, "fixed 45 ms budget: suspended");
  assert.ok(rel.relativeBaseline()!.cost >= 70);
});
test("relative budgets: no dispatch before the baseline; suspension when the primary degrades > 25%", () => {
  const o = new Orch(["movenet-lightning"], { requiredJoints: [25] }, { relative: true });
  let t = feedRel(o, 0, 1500, 40, 50, true);
  assert.equal(o.decide(t), null, "baseline not measured yet");
  t = feedRel(o, t, RELATIVE_BASELINE_MS + 500, 40, 50, true);
  t = feedRel(o, t, t + 2000, 60, 50, true); // primary now 50% slower than its baseline
  assert.equal(o.decide(t), null);
  assert.match(o.suspendReason ?? "", /primary cost/);
});
test("relative budgets: hard ceiling (device too slow) and the 10% secondary duty cap", () => {
  const slow = new Orch(["movenet-lightning"], { requiredJoints: [25] }, { relative: true });
  let t = feedRel(slow, 0, RELATIVE_BASELINE_MS + 500, 130, 140, true);
  assert.equal(slow.decide(t), null);
  assert.match(slow.suspendReason ?? "", /too slow/);
  const o = new Orch(["movenet-lightning"], { requiredJoints: [25] }, { relative: true });
  t = feedRel(o, 0, RELATIVE_BASELINE_MS + 500, 40, 50, true);
  const d = o.decide(t)!; assert.ok(d);
  o.completed(d.kind, 1200, { compared: 10, disputed: 0 }, t); // 1.2 s of secondary work in 10 s = 12%
  t = feedRel(o, t, t + 1000, 40, 50, true);
  assert.equal(o.decide(t), null);
  assert.match(o.suspendReason ?? "", /duty/);
});
