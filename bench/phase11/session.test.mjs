import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TrackingLoss} from '../../artifacts/web/src/lib/tracking-loss.ts';
import {TrackingGuide} from '../../artifacts/web/src/lib/guidance.ts';
import {resetDisplay} from '../../artifacts/web/src/lib/camera-continuity.ts';

test('reacquisition clears measurement and drawing history even across a short gap',()=>{
  const prev={t:40,aspect:1},next={t:120,aspect:1};
  assert.equal(resetDisplay(prev,next,false),false);
  assert.equal(resetDisplay(prev,next,true),true);
});
test('only count active loss and freeze at the last observation',()=>{
  const loss=new TrackingLoss();
  for(let t=0;t<30000;t+=100)loss.sample(t,false,false);
  assert.deepEqual(loss.snapshot(),{episodes:0,seconds:0});
  for(let t=30000;t<=32000;t+=100)loss.sample(t,true,t===30000);
  assert.deepEqual(loss.snapshot(),{episodes:1,seconds:2});
  loss.breakSequence();
  for(let t=32100;t<62000;t+=100)loss.sample(t,false,false);
  assert.deepEqual(loss.snapshot(),{episodes:1,seconds:2});
  for(let t=62000;t<=64000;t+=100)loss.sample(t,true,t===64000);
  assert.deepEqual(loss.snapshot(),{episodes:2,seconds:4});
});
test('short misses and missing callbacks cannot accumulate across boundaries',()=>{
  const loss=new TrackingLoss();
  for(const start of [0,20000,40000]){
    for(let t=start;t<=start+1500;t+=100)loss.sample(t,true,false);
  }
  loss.sample(NaN,true,false);
  assert.deepEqual(loss.snapshot(),{episodes:0,seconds:0});
});
test('an interruption cannot immediately trigger stale guidance on resume',()=>{
  const guide=new TrackingGuide();
  const miss={ok:false,cause:'absent',edges:[]};
  guide.update(miss,0);
  guide.suspend();
  assert.equal(guide.current,'normal');
  assert.equal(guide.update(miss,50000).say,null);
});

import {InferenceWatch, CameraContinuity} from '../../artifacts/web/src/lib/camera-continuity.ts';
test('moving preview cannot conceal a stalled pose worker and late results cannot win',()=>{
  const w=new InferenceWatch(),camera=new CameraContinuity(0,true);
  let failures=0,closed=0;
  const done=w.begin(0,()=>failures++,()=>closed++);
  for(let t=50;t<5000;t+=50){camera.frame(t);w.poll(t);}
  assert.equal(failures,0);
  assert.equal(camera.stalled(5000),false);
  w.poll(5000);w.poll(6000);
  assert.deepEqual([failures,closed,done()],[1,1,false]);
});
test('background time never triggers a worker fallback',()=>{
  const w=new InferenceWatch();
  const done=w.begin(0,()=>assert.fail(),()=>assert.fail());
  w.visibility(500,false);w.poll(60000);
  w.visibility(61000,true);w.poll(65500);
  assert.equal(done(),true);
  w.poll(88000);
});
test('stopping releases held frames once without starting another model',()=>{
  const w=new InferenceWatch();
  let closed=0;
  const done=w.begin(0,()=>assert.fail(),()=>closed++);
  w.cancel();w.cancel();w.poll(7000);
  assert.equal(closed,1);assert.equal(done(),false);
});
