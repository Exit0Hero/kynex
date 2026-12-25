import assert from "node:assert/strict";
import { test } from "node:test";
import { PoseSmoother, DisplaySmoother } from "../src/filters.ts";
import type { PoseFrame } from "../src/types.ts";
function frame(t: number, x = .4): PoseFrame {
  const p = { x, y:.5, z:0, visibility:.9, presence:.9 };
  return {t,aspect:4/3,image:Array.from({length:33},()=>({...p})),world:Array.from({length:33},()=>({...p}))};
}
test("hidden joint cannot poison measurement or drawing after reacquisition", () => {
  const m=new PoseSmoother(),d=new DisplaySmoother();
  m.apply(frame(0));d.apply(frame(0));
  for(let t=33;t<=330;t+=33){
    const f=frame(t);f.image[15]!.x=.95;f.image[15]!.visibility=.1;f.world[15]!.x=.95;
    assert.equal(m.apply(f).world[15]!.visibility,0);assert.equal(d.apply(f).image[15]!.visibility,0);
  }
  const f=frame(363);
  assert.equal(m.apply(f).world[15]!.x,.4);assert.equal(d.apply(f).image[15]!.x,.4);
});
test("low presence resets history even with high visibility",()=>{
  const m=new PoseSmoother(),d=new DisplaySmoother();m.apply(frame(0));d.apply(frame(0));
  const f=frame(33);f.image[15]!.presence=.1;f.image[15]!.x=.9;f.world[15]!.x=.9;
  assert.equal(m.apply(f).image[15]!.visibility,0);assert.equal(d.apply(f).image[15]!.visibility,0);
  const recovered=frame(66,.7);assert.equal(m.apply(recovered).world[15]!.x,.7);assert.equal(d.apply(recovered).image[15]!.x,.7);
});
test("other observed joints retain filtering history",()=>{
  const m=new PoseSmoother(),control=new PoseSmoother();m.apply(frame(0));control.apply(frame(0));
  const f=frame(33,.6);f.image[15]!.visibility=.1;const c=frame(33,.6);
  assert.deepEqual(m.apply(f).image[16],control.apply(c).image[16]);
});
test("display keeps world geometry untouched and does not mutate input",()=>{
  const d=new DisplaySmoother(),f=frame(0);f.image[15]!.presence=.1;
  const before=structuredClone(f),out=d.apply(f);assert.deepEqual(f,before);assert.equal(out.world,f.world);
});

test("camera switch measurementSmoothing off: raw coordinates, same hidden-joint gating", () => {
  const raw = new PoseSmoother({ passThrough: true });
  const smooth = new PoseSmoother();
  for (let i = 0; i < 10; i++) {
    const f = frame(i * 33, 0.4 + 0.02 * i);
    f.image[15]!.visibility = 0.1; // hidden wrist
    const a = raw.apply(f), b = smooth.apply(f);
    assert.equal(a.image[0]!.x, f.image[0]!.x); // unfiltered
    assert.equal(a.image[15]!.visibility, 0); // still marked not observed
    assert.equal(b.image[15]!.visibility, 0);
    assert.equal(a.image[0]!.presence, 0.9); // presence passed through
  }
});

test("explicit suspect flags block measurement, drawing and peak refinement even if visibility stayed high", () => {
  for (const passThrough of [false, true]) {
    const m = new PoseSmoother({ keepUnsmoothed: true, passThrough });
    const d = new DisplaySmoother();
    const bad = frame(33, .8);
    bad.suspect = [25];
    const output = m.apply(bad);
    for (const points of [output.image, output.world, output.unsmoothed!.image, output.unsmoothed!.world, d.apply(bad).image]) {
      assert.equal(points[25]!.visibility, 0);
      assert.equal(points[26]!.visibility, .9);
    }
    assert.equal(bad.image[25]!.visibility, .9);
    assert.equal(m.apply(frame(66)).image[25]!.x, .4);
  }
});

test("reacquisition preserves the tracker readiness signal and starts both filters clean", () => {
  for (const smoother of [new PoseSmoother(), new DisplaySmoother()]) {
    smoother.apply(frame(0));
    const f = frame(33, .65);
    f.reacquired = true;
    const out = smoother.apply(f);
    assert.equal(out.reacquired, true);
    assert.equal(out.image[15]!.x, .65);
    assert.equal(out.world[15]!.x, .65);
    assert.equal(smoother.apply(frame(66)).reacquired, undefined);
  }
});
