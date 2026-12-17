import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {ExerciseTracker} from '../../lib/motion-experimental/src/tracker.ts';
import {getExercise,EXERCISES} from '../../lib/motion-experimental/src/exercises/index.ts';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';

test('five frame rates preserve counts and require a sustained, visible compensation',()=>{
  const rows=JSON.parse(execFileSync(process.execPath,['bench/phase4/compare.mjs'],{encoding:'utf8'}));
  for(const [name,row] of Object.entries(rows)){
    assert.equal(row.cues,name==='sustained'?5:0,name);
    assert.equal(row.reps,5,name);
  }
});

function run(rule,modify=()=>{}){
 const tr=new ExerciseTracker({...getExercise('squat'),faults:[rule]});
 const events=[];
 for(let t=0;t<4500;t+=50){
   const f=makeFrame(t,{kneeFlex:t>=1000&&t<3500?85:0});
   modify(f);
   events.push(...tr.update(f));
 }
 return events;
}
const base=getExercise('squat').faults[0];
test('measurement failure, exceptions and missing baseline remain unassessed',()=>{
 for(const rule of [{...base,measure:()=>null},{...base,test:()=>{throw Error()}},
   {...base,assessable:()=>{throw Error()}},{...base,measure:f=>f.t<1000?null:10,rise:1}]){
   const events=run(rule);
   assert.ok(events.find(e=>e.type==='rep').rep.unassessed.includes(rule.id));
   assert.ok(!events.some(e=>e.type==='fault'));
 }
});
test('new compensation cannot inherit pre-occlusion evidence, active hint clears on loss',()=>{
 const tr=new ExerciseTracker({...getExercise('squat'),faults:[{...base,test:()=>true}]});
 for(let t=0;t<=2000;t+=50)tr.update(makeFrame(t,{kneeFlex:t>=1000?85:0}));
 assert.equal(tr.snapshot().activeFaults.length,1);
 const f=makeFrame(2050,{kneeFlex:85});f.image[25].visibility=0;tr.update(f);
 assert.equal(tr.snapshot().activeFaults.length,0);
 tr.update(makeFrame(2100,{kneeFlex:85}));assert.equal(tr.snapshot().activeFaults.length,0);
});
test('exercise dependencies include the landmarks used by facing, trunk and distance estimates',()=>{
 const checks={'knee-past-toes':[0,7,8,11,12,23,24,27,28],'elbow-drifting':[11,12,23,24],
  'back-not-flat':[11,12,23,24],'heel-lift':[11,12,23,24],'thigh-swinging':[0,7,8],
  'leaning-back':[0,7,8,11,12,23,24],'leaning-forward':[0,7,8,11,12,23,24]};
 for(const [id,ids] of Object.entries(checks)){
   const rules=EXERCISES.flatMap(x=>x.faults).filter(r=>r.id===id);
   assert.ok(rules.length,id);
   for(const rule of rules)for(const side of ['left','right'])
    for(const i of ids)assert.ok(rule.uses(side).includes(i),id+' '+i);
 }
});
