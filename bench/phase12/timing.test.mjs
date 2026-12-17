import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ExerciseTracker} from '../../lib/motion-experimental/src/tracker.ts';
import {getExercise} from '../../lib/motion-experimental/src/exercises/index.ts';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {InferenceWatch} from '../../artifacts/web/src/lib/camera-continuity.ts';

function holding(){
  const m=new ExerciseTracker(getExercise('single-leg-stance'),{side:'left',overrides:{hold:{targetSeconds:3}}});
  for(let t=0;t<=2000;t+=100)m.update(makeFrame(t,{liftL:.15}));
  assert.equal(m.snapshot().holdSeconds,2);
  return m;
}
test('a broken hold stops at its last observed in-zone timestamp',()=>{
  const m=holding();
  m.update(makeFrame(8000,{liftL:.15}));
  const [h]=m.finish().holds;
  assert.deepEqual([h.startMs,h.endMs,h.seconds,h.completed],[0,2000,2,false]);
});
test('time outside the zone does not count even inside the release grace period',()=>{
  const m=holding();
  for(let t=2100;t<=2500;t+=100)m.update(makeFrame(t));
  m.update(makeFrame(2600,{liftL:.15}));
  assert.equal(m.snapshot().holdSeconds,2);
  for(let t=2700;t<=3600;t+=100)m.update(makeFrame(t,{liftL:.15}));
  assert.equal(m.finish().holds[0].endMs,3600);
});
test('out-of-order, duplicate or invalid times cannot corrupt a hold',()=>{
  const m=holding();
  for(const t of [2000,1000,NaN,Infinity])assert.deepEqual(m.update(makeFrame(t,{liftL:.15})),[]);
  assert.equal(m.snapshot().holdSeconds,2);
  assert.equal(m.finish().holds[0].endMs,2000);
});
test('reacquisition cannot join two holds, even after a short gap',()=>{
  const m=holding();
  const events=m.update({...makeFrame(2100,{liftL:.15}),reacquired:true});
  assert.equal(events.filter(e=>e.type==='hold-broken').length,1);
  for(let t=2200;t<=3200;t+=100)m.update(makeFrame(t,{liftL:.15}));
  assert.equal(m.finish().holds.some(h=>h.completed),false);
});
test('an obscured foot cannot add time or retrospectively extend the interval',()=>{
  const m=holding();
  for(let t=2100;t<=2600;t+=100){
    const f=makeFrame(t,{liftL:.15});f.image[27].visibility=0;m.update(f);
  }
  m.update(makeFrame(2700,{liftL:.15}));
  assert.equal(m.snapshot().holdSeconds,2);
});
test('the outer watchdog allows first-frame compilation before falling back',()=>{
  const w=new InferenceWatch();
  let failed=0;
  const complete=w.begin(0,()=>failed++,()=>{},15000);
  w.poll(6000);
  assert.equal(failed,0);
  assert.equal(complete(),true);
  w.begin(7000,()=>failed++,()=>{},15000);
  w.poll(22000);
  assert.equal(failed,1);
});
test('a missing pose breaks evidence even when the next pose arrives quickly',()=>{
  const m=holding();m.miss();
  m.update(makeFrame(2150,{liftL:.15}));
  assert.equal(m.snapshot().holdSeconds,2);
});
test('low-rate devices retain the previous hold credit cap',()=>{
  const m=holding();
  for(let t=2250;t<=3250;t+=250)m.update(makeFrame(t,{liftL:.15}));
  assert.equal(m.finish().holds[0].completed,true);
});
test('a stall cannot satisfy initial placement or neutral calibration',()=>{
  for(const name of ['squat','neck-rotation']){
    const m=new ExerciseTracker(getExercise(name),{placement:name==='squat'});
    m.update(makeFrame(0));
    const ready=e=>e.type==='baseline-ready'||(e.type==='placement' && e.ok);
    assert.equal(m.update(makeFrame(3000)).some(ready),false);
    const events=[];
    for(let t=3100;t<=4800;t+=100)events.push(...m.update(makeFrame(t)));
    assert.equal(events.filter(ready).length,1);
  }
});
test('a new lock requires its own neutral reference',()=>{
  const m=new ExerciseTracker(getExercise('neck-rotation'));
  for(let t=0;t<=2000;t+=100)m.update(makeFrame(t));
  assert.equal(m.snapshot().status,'ready');
  m.update({...makeFrame(2100),reacquired:true});
  assert.equal(m.snapshot().status,'calibrating');
});
test('missing neutral measurements cannot pass calibration',()=>{
  const def=getExercise('neck-rotation');
  const m=new ExerciseTracker({...def,metric:{...def.metric,baselineOf:()=>null}});
  for(let t=0;t<=3500;t+=100)assert.equal(m.update(makeFrame(t)).some(e=>e.type==='baseline-ready'),false);
});
