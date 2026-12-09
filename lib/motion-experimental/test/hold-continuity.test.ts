import assert from "node:assert/strict";
import { test } from "node:test";
import { getExercise } from "../src/exercises/index.ts";
import { ExerciseTracker } from "../src/tracker.ts";
import { run } from "./synthetic.ts";

const poses = () => run(12000, t => ({ liftR: t > 1500 ? .1 : 0 }), 30);
const tracker = () => new ExerciseTracker(getExercise("single-leg-stance")!, { side: "right", overrides: { hold: { targetSeconds: 60 } } });

test("a two-second unobserved hold cannot be credited as continuous", () => {
  const tr=tracker();
  const frames=poses();
  for(const f of frames.filter(f=>f.t<6000)) tr.update(f);
  assert.ok(tr.snapshot().holdSeconds>3);
  const recovered=frames.find(f=>f.t>=8000)!;
  const events=tr.update(recovered);
  assert.ok(events.some(e=>e.type==="hold-broken"));
  assert.equal(tr.snapshot().holdSeconds,0);
  assert.equal(tr.snapshot().holdsCompleted,0);
});
test("a short gap caps credited time without discarding all previous hold progress",()=>{
  const tr=tracker();const frames=poses();
  for(const f of frames.filter(f=>f.t<6000)) tr.update(f);
  const before=tr.snapshot().holdSeconds;
  const events=tr.update(frames.find(f=>f.t>=6350)!);
  assert.ok(!events.some(e=>e.type==="hold-broken"));
  assert.ok(tr.snapshot().holdSeconds>=before && tr.snapshot().holdSeconds-before<=.201);
});
