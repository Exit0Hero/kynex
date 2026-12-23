// SIMULATED: camera-stream boundary, through the same readiness marker and real exercise tracker.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ReacquisitionReadiness } from "./camera-continuity.ts";
import { SubjectContinuity } from "./subject-continuity.ts";
import { ExerciseTracker, getExercise, framingFor } from "@kynex/motion-experimental";
import { makeFrame, run, wave } from "../../../../lib/motion-experimental/test/synthetic.ts";

test("normal start passes poses unchanged; reconnect marks just the first delivered measurement pose", () => {
  const pose = makeFrame(100, {});
  const initial = new ReacquisitionReadiness();
  assert.equal(initial.deliver(pose), pose);
  assert.equal(initial.pending, false);
  const reconnect = new ReacquisitionReadiness(true);
  for (let i = 0; i < 5; i++) assert.equal(reconnect.deliver(null), null);
  assert.equal(reconnect.pending, true);
  const marked = reconnect.deliver(pose);
  assert.deepEqual(marked, { ...pose, reacquired: true });
  assert.equal(pose.reacquired, undefined, "do not mutate a capture pose or its raw diagnostics");
  assert.equal(reconnect.pending, false);
  assert.equal(reconnect.deliver(pose), pose);
});

test("new stream's ambiguous subject acquisition cannot consume the readiness marker", () => {
  const selection = new SubjectContinuity({ multiple: "continuity" });
  const ready = new ReacquisitionReadiness(true);
  const a = makeFrame(100, {});
  const b = makeFrame(100, {});
  assert.equal(ready.deliver(selection.select([a, b])), null);
  assert.ok(ready.pending);
  const accepted = selection.select([makeFrame(200, {})]);
  assert.ok(accepted);
  assert.equal(selection.needsReadiness, false, "fresh lock has no memory of the old stream");
  assert.equal(ready.deliver(accepted)?.reacquired, true);
  assert.equal(ready.pending, false);
});

test("subject reacquisition and worker fallback can request readiness again, without a camera restart", () => {
  const gate = new ReacquisitionReadiness();
  for (let i = 0; i < 2; i++) {
    gate.require();
    gate.require();
    assert.equal(gate.deliver(null), null);
    assert.equal(gate.deliver(makeFrame(100 + i, {}))?.reacquired, true);
    assert.equal(gate.deliver(makeFrame(101 + i, {}))?.reacquired, undefined);
  }
});

const ramp = (t: number, a: number) => t >= a && t < a + 2000 ? 20 + 140 * (1 - Math.abs(t-a-1000)/1000) : 20;
function sequence(placement: boolean, reconnectMark: boolean) {
  const tracker = new ExerciseTracker(getExercise("shoulder-abduction")!, { placement, resetCycleOnReacquisition: true });
  let ready = new ReacquisitionReadiness();
  let switched = false;
  const placementEvents: boolean[] = [];
  for (const frame of run(20000, t => ({ abdL: Math.max(ramp(t,3000),ramp(t,7000),ramp(t,14000)), abdR:20 }))) {
    if (frame.t >= 7950 && frame.t < 8200) {
      if (!switched) { ready = new ReacquisitionReadiness(reconnectMark); switched = true; }
      ready.deliver(null);
      tracker.miss();
      continue;
    }
    for (const e of tracker.update(ready.deliver(frame)!)) {
      if (e.type === "placement") placementEvents.push(e.ok);
    }
  }
  return { result: tracker.finish(), placementEvents };
}
for (const placement of [false, true]) {
  test((placement ? "prescribed" : "practice") + ": short camera replacement cannot complete the old rep", () => {
    const before = sequence(placement, false);
    const after = sequence(placement, true);
    assert.equal(before.result.reps.filter(r => r.full).length, 3, "pre-fix unmarked boundary joins the interrupted rep");
    assert.equal(after.result.reps.filter(r => r.full).length, 2, "earlier and later verified reps survive");
    assert.ok(after.result.reps.some(r => r.full && r.endMs < 7950));
    assert.ok(after.result.reps.some(r => r.full && r.startMs >= 14000));
    assert.equal(after.result.reps.filter(r => r.startMs < 7950 && r.endMs >= 8200).length, 0);
    if (placement) assert.deepEqual(after.placementEvents, [true, false, true], "existing placement must be reconfirmed");
  });
}

test("new camera stream breaks an unfinished continuous hold rather than joining its duration", () => {
  for (const reconnecting of [false, true]) {
    const tr = new ExerciseTracker(getExercise("single-leg-stance")!, { side: "right", overrides: {hold: {targetSeconds:60}} });
    const frames = run(12000, t => ({liftR:t>1500?.1:0}),30);
    for (const f of frames.filter(f=>f.t<6000)) tr.update(f);
    const before = tr.snapshot().holdSeconds;
    assert.ok(before>3);
    tr.miss();
    const gate = new ReacquisitionReadiness(reconnecting);
    const events = tr.update(gate.deliver(frames.find(f=>f.t>=6350)!)!);
    assert.equal(events.some(e=>e.type==="hold-broken"), reconnecting);
    assert.equal(tr.snapshot().holdsCompleted,0);
    if (reconnecting) assert.equal(tr.snapshot().holdSeconds,0);
    else assert.ok(tr.snapshot().holdSeconds>=before && tr.snapshot().holdSeconds-before<=.201);
  }
});

// The same synthetic yaw / chest-up crop used by neck-cycle-regression.test.ts.
for (const head of [false, true]) {
  test((head ? "chest-up" : "torso") + " neck rotation: restart discards stale neutral calibration", () => {
    const def = getExercise("neck-rotation")!;
    for (const reconnecting of [false, true]) {
      const tr = new ExerciseTracker(def, {placement:true, framing:head?"head":framingFor(def), peakRefinement:true, resetCycleOnReacquisition:true});
      let gate = new ReacquisitionReadiness(), switched = false;
      let calibrations = 0;
      const turn = (t:number,a:number,sign:number) => t>=a && t<a+2000 ? sign*wave(t-a,0,70,2000) : 0;
      for(let t=0;t<18000;t+=1000/30) {
        if(t>=7950 && t<8200) {
          if(!switched) {gate = new ReacquisitionReadiness(reconnecting); switched = true;}
          gate.deliver(null); tr.miss(); continue;
        }
        const f=makeFrame(t,{headYaw:turn(t,3000,1)+turn(t,7000,-1)+turn(t,14000,-1)});
        if(head) f.image=f.image.map(p=>({...p,x:(p.x-.5)*3+.5,y:(p.y-.2)*3+.2}));
        for(const e of tr.update(gate.deliver(f)!)) if(e.type==="baseline-ready") calibrations++;
      }
      const reps=tr.finish().reps.filter(r=>r.full);
      assert.equal(calibrations,reconnecting?2:1);
      assert.deepEqual(reps.map(r=>r.side),reconnecting?["left","right"]:["left","right","right"]);
      if(reconnecting) assert.ok(reps[1]!.startMs>=14000);
    }
  });
}
