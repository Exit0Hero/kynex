import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phase2Motion } from '../../artifacts/web/src/lib/phase2-motion.ts';
import { PoseSmoother } from '../../lib/motion-experimental/src/filters.ts';
import { generate } from '../src/synthetic.ts';
import { runPipeline } from '../src/pipeline.ts';
import { scoreSequence } from '../src/score.ts';

test('original, storage errors, unknown modes and other exercises stay off',()=>{
  const both=()=> 'both';
  for (const flags of [phase2Motion(false,'squat',true,both),phase2Motion(true,'squat',false,both),
    phase2Motion(true,'neck-rotation',true,both),phase2Motion(true,'squat',true,()=>{throw Error()}),
    phase2Motion(true,'squat',true,()=> 'random')])
    assert.deepEqual(flags,{adaptiveMeasurement:false,squatOnset:false});
  assert.deepEqual(phase2Motion(true,'shoulder-abduction',true,both),{adaptiveMeasurement:true,squatOnset:false});
  assert.deepEqual(phase2Motion(true,'squat',true,both),{adaptiveMeasurement:true,squatOnset:true});
});
test('invalid observations clear image and world history',()=>{
  const s=new PoseSmoother({adaptiveMeasurement:true});
  const pose=(t,x,visibility=1)=>({t,aspect:1,image:[{x,y:.5,z:0,visibility}],world:[{x,y:.5,z:0}]});
  s.apply(pose(0,.1)); s.apply(pose(40,.2));
  assert.equal(s.apply(pose(80,.8,.1)).world[0].visibility,0);
  const f=s.apply(pose(120,.7));
  assert.equal(f.image[0].x,.7);assert.equal(f.world[0].x,.7);
});
test('isolated first jump gets no additional gain',()=>{
  const a=new PoseSmoother(),b=new PoseSmoother({adaptiveMeasurement:true});
  for(const [t,x] of [[0,.2],[40,.2],[80,.9]]) {
    const f={t,aspect:1,image:[{x,y:0,z:0}],world:[{x,y:0,z:0}]};
    assert.deepEqual(a.apply(f),b.apply(f));
  }
});
test('fast squat cases recover observed reps without extra false counts',()=>{
  let recovered=0;
  for(const fps of [10,15,20,25,30,60]) {
    const {frames,labels}=generate({exercise:'squat',fps,speed:'fast',seed:101});
    const score=enabled=>scoreSequence(runPipeline('squat',frames,{
      filter:new PoseSmoother({adaptiveMeasurement:enabled}),trackerOptions:{squatOnset:enabled}}),labels);
    const before=score(false),after=score(true);
    assert.equal(after.fp,0); recovered+=before.fn-after.fn;
  }
  assert.ok(recovered>0);
});

import {jointEvidence} from './anatomy.mjs';
test('3D knee angles stay side-specific and withhold unreliable evidence',()=>{
  const f={world:[],image:Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1,presence:1}))};
  for(const k of [25,26]) {
    f.world[k]={x:0,y:0,z:0}; f.world[k-2]={x:0,y:-1,z:0};
    f.world[k+2]={x:k===25?1:0,y:k===25?0:1,z:0};
  }
  const left=()=>jointEvidence(f,'squat','left');
  assert.equal(left(),90);assert.equal(jointEvidence(f,'squat','right'),180);
  f.image[25].visibility=.1; assert.equal(left(),null);
  f.image[25].visibility=1; f.suspect=[25];assert.equal(left(),null);
  f.suspect=[]; f.world[27]=f.world[25];assert.equal(left(),null);
});
