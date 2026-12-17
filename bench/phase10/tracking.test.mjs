import {test} from 'node:test';
import assert from 'node:assert/strict';
import {benchmark,squat} from './compare.mjs';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';
import {DisplaySmoother} from '../../lib/motion-experimental/src/filters.ts';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';

test('balanced arms with and without a squat, plus clean overlay re-entry',()=>{
  assert.deepEqual(benchmark(),{cycles:60,matched:60,wrongOrExtra:0,controls:60,falseLabels:0,returns:25,staleReturns:0});
});
function cycle(yaw,width,occluded=false){
  const m=new MovementPattern(),out=[];
  for(let t=0;t<=3000;t+=50){
    const f=squat(t,Math.sin(Math.PI*t/3000)**2,yaw,'clasped',width);
    if(occluded && t>=1350 && t<=1650)f.image[27].visibility=.1;
    const event=m.update(f);if(event)out.push(event);
  }
  assert.equal(out.length,1);
  return out[0];
}
test('stance tracks visible width and stays unavailable across side views or lost ankles',()=>{
  assert.equal(cycle(0,.28).stanceToShoulderRatio,.7);
  assert.equal(cycle(0,.44).stanceToShoulderRatio,1.1);
  assert.equal(cycle(1.4,.36).stanceToShoulderRatio,null);
  assert.equal(cycle(0,.36,true).stanceToShoulderRatio,null);
});
test('joining hands during a unilateral raise cannot complete the raise',()=>{
  const m=new MovementPattern();
  for(let i=0;i<=20;i++){
    const f=i<5?makeFrame(i*50):i<15?makeFrame(i*50,{abdL:80}):squat(i*50,0,0,'held');
    assert.equal(m.update(f),null);
  }
});
test('a suspect point is hidden without moving adjacent points or changing world data',()=>{
  const d=new DisplaySmoother();
  d.apply(makeFrame(0));
  const f=makeFrame(33,{abdL:65});f.suspect=[15];
  const out=d.apply(f);
  assert.equal(out.image[15].visibility,0);
  assert.equal(out.world,f.world);
  assert.equal(f.image[15].visibility,.99);
  assert.notEqual(out.image[13].x,f.image[13].x);
});

import {squatView} from '../../artifacts/web/src/lib/squat-view.ts';
import {getExercise} from '../../lib/motion-experimental/src/exercises/index.ts';
test('profile is opt-in, scoped to squat and never mutates the prescribed definition',()=>{
  const def=getExercise('squat'),other=getExercise('forward-lunge');
  assert.equal(squatView(def,false,()=> 'side'),def);
  assert.equal(squatView(other,true,()=> 'side'),other);
  assert.equal(squatView(def,true,()=>{throw Error('blocked')}),def);
  const profile=squatView(def,true,()=> 'side');
  assert.equal(profile.view,'side');
  assert.equal(def.view,'front');
  assert.ok(profile.faults.every(rule=>rule.assessable()===false));
});
