import assert from 'node:assert/strict';
import {test} from 'node:test';
import {classifyTorsoTurn as classify,estimateViewpoint as estimate,summariseViewpointEvidence as summary} from '../src/models/viewpoint-evidence.ts';
import {summariseExerciseIntelligence} from '../src/models/exercise-profiles.ts';
import type {BioFrame,BioPoint} from '../src/models/biomechanics.ts';
type Point=BioPoint&{z?:number};
function f(i:number,hip=0,shoulder=hip,t=i*100,generation=1,width=1000,exerciseId='squat'):BioFrame {
 const points:Point[]=[];
 for(const [name,angle,y] of [['hip',hip,.6],['shoulder',shoulder,.3]] as const){
  for(const [side,sign] of [['left',-1],['right',1]] as const){
   const id='body.'+side+'_'+name,a=angle*Math.PI/180;
   points.push({id,x:.5+sign*.1*Math.cos(a),y,status:'observed',space:'image-normalized',modelId:'mp-pose-full'});
   points.push({id,x:sign*.15*Math.cos(a),y:y-.6,z:sign*.15*Math.sin(a),status:'observed',space:'world-metric-hip-centred',modelId:'mp-pose-full'});
  }
 }
 return {frameId:i,t,generation,exerciseId,observations:[{role:'primary'}],anatomy:[{frameId:i,t,imageWidth:width,imageHeight:500,modelId:'mp-pose-full',points}]};
}
function change(f:BioFrame,mapper:(p:Point[])=>Point[]):BioFrame{return {...f,anatomy:[{...f.anatomy[0]!,points:mapper(f.anatomy[0]!.points as Point[])}]};}
const seq=(angles:number[])=>angles.map((a,i)=>f(i+1,a));
test('explicit front-or-back, diagonal, side, and abstention bands',()=>{assert.deepEqual([0,25,26,35,45,55,60,65,90,-1,91,NaN].map(classify),['front-or-back','front-or-back','unknown','diagonal','diagonal','diagonal','unknown','side','side','unknown','unknown','unknown']);});
test('front/back sign ambiguity never claimed as frontal identity',()=>{assert.equal(estimate(f(1,0)).view,'front-or-back');assert.equal(estimate(f(1,180)).view,'front-or-back');});
test('diagonal and both side orientations',()=>{assert.equal(estimate(f(1,45)).view,'diagonal');assert.equal(estimate(f(1,90)).view,'side');assert.equal(estimate(f(1,-90)).view,'side');});
test('hip/shoulder disagreement breaks classification',()=>{assert.equal(estimate(f(1,0,80)).reason,'disagreement');assert.equal(estimate(f(1,35,55)).view,'diagonal');});
test('threshold boundary abstains even with one known pair',()=>{assert.equal(estimate(f(1,30,35)).view,'unknown');});
test('invalid primary no result',()=>{for(const x of [{...f(1),observations:[]},{...f(1),observations:[{role:'primary'},{role:'primary'}]},{...f(1),t:102},f(1.5)])assert.equal(estimate(x).reason,'invalid-primary');});
test('image-only or world-only insufficient, no substitute model',()=>{for(const space of ['image-normalized','world-metric-hip-centred'])assert.equal(estimate(change(f(1),p=>p.filter(q=>q.space===space))).reason,'missing-landmarks');});
test('uncertain, duplicate, missing z and off-frame landmarks withheld',()=>{const variants=[(p:Point[])=>[...p,p[0]!],(p:Point[])=>p.map(q=>({...q,status:'uncertain'})),(p:Point[])=>p.map(q=>({...q,z:NaN})),(p:Point[])=>p.map(q=>({...q,x:-1}))];for(const v of variants)assert.equal(estimate(change(f(1),v)).view,'unknown');});
test('degenerate world pair and tiny torso withheld',()=>{assert.equal(estimate(change(f(1),p=>p.map(q=>q.space.startsWith('world')?{...q,x:0,z:0}:q))).reason,'degenerate-geometry');assert.equal(estimate(change(f(1),p=>p.map(q=>({...q,y:.5})))).reason,'degenerate-geometry');});
test('vertical pair does not provide reliable horizontal yaw',()=>{const x=change(f(1),p=>p.map(q=>q.space.startsWith('world')?{...q,y:q.id.includes('left')?-1:1}:q));assert.equal(estimate(x).reason,'degenerate-geometry');});
test('constant view locks after three consecutive frames and never backfills',()=>{const r=summary(seq([0,0,0,0]),'front');assert.equal(r.raw['front-or-back'],4);assert.equal(r.stable['front-or-back'],2);assert.equal(r.stable.unknown,2);assert.equal(r.acquisitions,1);assert.equal(r.stableIntervals,1);});
test('view switch immediately withholds old class and requalifies',()=>{const r=summary(seq([0,0,0,90,90,90]),'front');assert.equal(r.stable['front-or-back'],1);assert.equal(r.stable.side,1);assert.equal(r.conflictedOperator,1);assert.equal(r.matchedOperator,1);assert.equal(r.acquisitions,2);});
test('alternating or ambiguous class never locks',()=>{assert.equal(summary(seq([0,90,0,90,0,30]),'unknown').stable.unknown,6);});
test('missing landmarks break lock without persisting old view',()=>{const fs=[...seq([0,0,0]),change(f(4),()=>[]),f(5),f(6)];assert.equal(summary(fs,'front').stable['front-or-back'],1);});
test('skipped ID, long gap, and tiny delta each reset acquisition',()=>{for(const x of [f(4),f(3,0,0,500),f(3,0,0,201)])assert.equal(summary([f(1),f(2),x],'front').stable.unknown,3);});
test('dimension, exercise and generation changes reset acquisition',()=>{for(const x of [f(3,0,0,300,2),f(3,0,0,300,1,1200),f(3,0,0,300,1,1000,'lunge')])assert.equal(summary([f(1),f(2),x],'front').stable.unknown,3);});
test('duplicate/backward sample withheld, no reinflated streak',()=>{const r=summary([f(1),f(2),f(3),f(3),f(2),f(4),f(5)],'front');assert.equal(r.reasons['out-of-order'],2);assert.equal(r.stable['front-or-back'],1);});
test('unknown operator does not auto-enable or claim agreement',()=>{const r=summary(seq([90,90,90,90]),'unknown');assert.equal(r.stable.side,2);assert.equal(r.matchedOperator,0);assert.equal(r.conflictedOperator,0);assert.equal(r.uncompared,4);});
test('accounting, deterministic no mutation and empty input',()=>{const fs=seq([0,0,0,45,45,45,90,90,90]);const before=JSON.stringify(fs),r=summary(fs,'side');for(const c of [r.raw,r.stable,r.reasons])assert.equal(Object.values(c).reduce<number>((n,v)=>n+(v??0),0),fs.length);assert.equal(r.matchedOperator+r.conflictedOperator+r.uncompared,fs.length);assert.deepEqual(summary(fs,'side'),r);assert.equal(JSON.stringify(fs),before);assert.equal(summary([],'front').delivered,0);});

test('automatic estimated side cannot enable a profile in unknown operator view',()=>{
 const fs=seq([90,90,90,90]);assert.equal(summary(fs,'unknown').stable.side,2);
 const p=summariseExerciseIntelligence(fs,'unknown');assert.equal(p.status,'view-withheld');assert.ok(p.targets.every(t=>t.runs.length===0));
});
