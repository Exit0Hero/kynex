import { test } from "node:test";
import assert from "node:assert/strict";
import { StartGate, MIN_MS, NO_VOICE_MS, MAX_MS, afterStart, faultCountsAfterStart, holdInProgress, shownHoldSeconds } from "./start-gate.ts";

test("counting starts only after the instruction has finished, once", () => {
  const g = new StartGate();
  assert.equal(g.counting, false);
  assert.equal(g.placed(1000), true);
  // Instruction spoken from 1.1 s to 3.6 s.
  const goes: number[] = [];
  for (let t = 1000; t < 8000; t += 33) if (g.update(t, t >= 1100 && t < 3600, true) === "go") goes.push(t);
  assert.equal(goes.length, 1);
  assert.ok(goes[0]! >= 3600 && goes[0]! < 3700, `go at ${goes[0]}`);
  assert.equal(g.counting, true);
  assert.equal(g.placed(9000), false, "only the first placement starts the gate");
});

test("never starts before MIN_MS even if the voice has not started yet", () => {
  const g = new StartGate();
  g.placed(0);
  assert.equal(g.update(100, false, true), null);
  assert.equal(g.update(MIN_MS, false, true), "go");
});

test("voice off: starts after NO_VOICE_MS; a stuck voice cannot block beyond MAX_MS", () => {
  const off = new StartGate();
  off.placed(0);
  assert.equal(off.update(NO_VOICE_MS - 1, false, false), null);
  assert.equal(off.update(NO_VOICE_MS, false, false), "go");
  const stuck = new StartGate();
  stuck.placed(0);
  assert.equal(stuck.update(MAX_MS - 1, true, true), null);
  assert.equal(stuck.update(MAX_MS, true, true), "go");
});

test("before placement nothing happens", () => {
  const g = new StartGate();
  assert.equal(g.update(5000, false, true), null);
  assert.equal(g.stage, "waiting");
});

test("reps and holds that ended before the start signal are not saved", () => {
  const reps = [{ endMs: 900 }, { endMs: 1999 }, { endMs: 2000 }, { endMs: 3500 }];
  assert.deepEqual(afterStart(reps, 2000), [{ endMs: 2000 }, { endMs: 3500 }]);
  assert.deepEqual(afterStart(reps, Infinity), []);
  assert.deepEqual(afterStart(reps, 0).length, 4);
});

test("faults of the left-out reps are taken off the fault counts", () => {
  assert.deepEqual(faultCountsAfterStart({ knee: 3, trunk: 1 }, [{ faults: ["knee", "trunk"] }, { faults: [] }]), { knee: 2 });
  assert.deepEqual(faultCountsAfterStart({ knee: 1 }, [{ faults: ["knee"] }, { faults: ["knee"] }]), {});
  assert.deepEqual(faultCountsAfterStart({ knee: 2 }, []), { knee: 2 });
});

test("the start signal never comes while the person is out of place; it comes once they are back", () => {
  // Phone run (squat, 11 Dec 2026): in place at 34.4 s, the line ended about 38 s, out of place 37.9-47.6 s; the old
  // gate gave "go" at 37.9 s, as the person stepped out.
  const g = new StartGate();
  g.placed(34400);
  const placedAt = (t: number) => !(t >= 37900 && t < 47600);
  let go: number | null = null;
  for (let t = 34400; t < 60000 && go === null; t += 33) if (g.update(t, t < 38000, true, placedAt(t)) === "go") go = t;
  assert.ok(go !== null && go >= 47600 && go < 47700, `go at ${go}`);
});

test("a later set or the other side waits for its own start signal (phone test, 11 Dec 2026)", () => {
  const g = new StartGate();
  g.placed(0);
  assert.equal(g.update(MIN_MS, false, true), "go");
  // After the rest: "Now the right side. Start on the beep." spoken from 30 s to 32.5 s.
  g.announce(30000);
  assert.equal(g.counting, false, "the first side's start does not carry over");
  const goes: number[] = [];
  for (let t = 30000; t < 40000; t += 33) if (g.update(t, t < 32500, true) === "go") goes.push(t);
  assert.equal(goes.length, 1);
  assert.ok(goes[0]! >= 32500 && goes[0]! < 32600, `go at ${goes[0]}`);
});

test("a hold already in progress holds the start signal back, past MAX_MS too, until it ends", () => {
  // Second side of single-leg stance: the foot is lifted during the instruction (1 s) and kept up until 11 s.
  const g = new StartGate();
  g.announce(0);
  const holding = (t: number) => t >= 1000 && t < MAX_MS + 3000;
  let waits = 0;
  let go = -1;
  for (let t = 0; t < MAX_MS + 6000 && go < 0; t += 33) {
    const r = g.update(t, t < 2500, true, true, holding(t));
    if (r === "wait-hold") waits++;
    if (r === "go") go = t;
  }
  assert.ok(waits > 0, "the signal was due and held back");
  assert.ok(go >= MAX_MS + 3000 && go < MAX_MS + 3100, `go at ${go}: the first frame after the foot came down`);
  // Not holding: unchanged behaviour.
  const h = new StartGate();
  h.announce(0);
  assert.equal(h.update(MIN_MS, false, true, true, false), "go");
});

test("hold time is not shown before the start signal; a hold in progress is seen in either engine's snapshot", () => {
  assert.equal(shownHoldSeconds({ holdSeconds: 6.4 }, false), 0);
  assert.equal(shownHoldSeconds({ holdSeconds: 6.4 }, true), 6.4);
  assert.equal(shownHoldSeconds(null, true), 0);
  assert.equal(holdInProgress({ status: "holding", holdSeconds: 0 }), true, "first frame in the hold zone");
  assert.equal(holdInProgress({ status: "ready", holdSeconds: 0.4 }), true, "short dropout inside a hold");
  assert.equal(holdInProgress({ status: "ready", holdSeconds: 0 }), false);
});
