import assert from 'node:assert/strict';
import {test} from 'node:test';
import {summariseAdaptiveAnatomy as summary} from '../src/models/adaptive-anatomy.ts';
import {summariseLimbReliability} from '../src/models/limb-reliability.ts';
import type {BioFrame,BioPoint} from '../src/models/biomechanics.ts';
type P=BioPoint&{z?:number};
function frame(i:number,side='left',angle=90,exerciseId='squat',generation=1,t=i*100):BioFrame{
 const points:P[]=[];
 for(const [name,y] of [['hip',.6],['shoulder',.2]] as const)for(const [s,sign] of [['left',-1],['right',1]] as const){
 const a=angle*Math.PI/180,id='body.'+s+'_'+name;
 points.push({id,x:.5+sign*.1*Math.cos(a),y,status:'observed',space:'image-normalized',modelId:'mp-pose-full'});
 points.push({id,x:sign*.15*Math.cos(a),y:y-.6,z:sign*.15*Math.sin(a),status:'observed',space:'world-metric-hip-centred',modelId:'mp-pose-full'});
 }
 for(const s of ['left','right'])if(side===s||side==='both'){
 const x=.5+(s==='left'?-1:1)*.1*Math.cos(angle*Math.PI/180);
 for(const [name,px,py] of [['knee',x,.76],['ankle',x,.94],['elbow',x+.15,.25],['wrist',x+.27,.25]] as const)points.push({id:'body.'+s+'_'+name,x:px,y:py,status:'observed',space:'image-normalized',modelId:'mp-pose-full'});
 }
 return {frameId:i,t,generation,exerciseId,observations:[{role:'primary'}],anatomy:[{frameId:i,t,imageWidth:1000,imageHeight:500,modelId:'mp-pose-full',points}]};
}
const run=(sides:string[],exercise='squat',angle=90)=>sides.map((s,i)=>frame(i+1,s,angle,exercise));
const knee=(fs:BioFrame[])=>summary(fs,'side').rows.find(r=>r.channel==='knee flexion')!;
function accounting(fs:BioFrame[],view='side'){
 for(const r of summary(fs,view).rows){
  assert.equal(r.selected+r.unassigned+r.missing+r.invalid+r.conflict,r.delivered);
  assert.equal(r.epochs.reduce((n,e)=>n+e.selected,0),r.selected);
  assert.equal(r.epochs.reduce((n,e)=>n+e.accepted,0),r.accepted);
  assert.ok(r.epochs.every(e=>e.selected===e.accepted+e.jumpWithheld+e.identityWithheld+e.invalidWithheld&&e.intervals+e.segments===e.accepted));
 }
}
test('three forward observations acquire; no prehistory backfill',()=>{const r=knee(run(['left','left','left','left']));assert.equal(r.selected,2);assert.equal(r.unassigned,2);assert.equal(r.epochs[0]!.startFrame,3);assert.equal(r.intervals,1);});
test('right-only selection is symmetric',()=>{const r=knee(run(['right','right','right','right']));assert.equal(r.epochs[0]!.side,'right');assert.equal(r.accepted,2);});
test('brief alternate visibility cannot replace locked side',()=>{const r=knee(run(['left','left','left','right','right','left']));assert.equal(r.epochs.length,1);assert.equal(r.releases,0);assert.equal(r.alternateOnly,2);assert.equal(r.intervals,0);});
test('three consecutive alternate-only observations release, then three fresh samples qualify new epoch',()=>{
 const fs=run(['left','left','left','right','right','right','right','right','right','right']);const r=knee(fs);
 assert.deepEqual(r.epochs.map(e=>[e.side,e.startFrame,e.endFrame,e.endReason]),[['left',3,6,'occlusion-release'],['right',9,10,'end-of-input']]);
 assert.equal(r.handoffs,1);assert.equal(r.releases,1);assert.equal(r.accepted,3);assert.equal(r.intervals,1);
 assert.equal(summariseLimbReliability(fs,'side').rows[0]!.runs[0]!.selectedObserved,1);
 accounting(fs);
});
test('opposite side not acquired on release frame',()=>{const r=knee(run(['left','left','left','right','right','right','right','right']));assert.equal(r.epochs.length,1);assert.equal(r.releases,1);assert.equal(r.handoffs,0);});
test('both absent cannot trigger release or fabricate geometry',()=>{const r=knee(run(['left','left','left','none','none','none','none']));assert.equal(r.releases,0);assert.equal(r.accepted,1);});
test('ambiguous bilateral support cannot acquire',()=>{const r=knee(run(['both','both','both','both']));assert.equal(r.selected,0);});
test('explicit conflicting orientation withholds even usable geometry',()=>{const r=knee(run(['left','left','left','left'],'squat',0));assert.equal(r.conflict,4);assert.equal(r.selected,0);});
test('unknown automatic orientation not considered corroboration; operator view still applies',()=>{const fs=run(['left','left','left','left'],'squat',30);const r=knee(fs);assert.equal(r.unknownOrientation,4);assert.equal(r.accepted,2);assert.equal(summary(fs,'unknown').rows.length,0);});
test('conflict interrupts release and accepted intervals',()=>{const fs=run(['left','left','left','right','right','right','right','right']);fs[5]=frame(6,'right',0);const r=knee(fs);assert.equal(r.releases,0);assert.equal(r.conflict,1);});
test('skipped IDs and timestamps reset acquisition and release streak',()=>{const fs=[frame(1),frame(2),frame(4),frame(5),frame(6),frame(7,'right'),frame(8,'right'),frame(10,'right'),frame(11,'right')];const r=knee(fs);assert.equal(r.epochs[0]!.startFrame,6);assert.equal(r.releases,0);accounting(fs);});
test('context changes close old epoch without counting handoff',()=>{const fs=[...run(['left','left','left']),frame(1,'right',90,'squat',2),frame(2,'right',90,'squat',2),frame(3,'right',90,'squat',2)];const r=knee(fs);assert.equal(r.epochs.length,2);assert.equal(r.epochs[0]!.endReason,'context-change');assert.equal(r.handoffs,0);assert.equal(r.intervals,0);});
test('invalid primary, duplicate and backward frames break series',()=>{const f=frame(3),fs=[frame(1),frame(2),f,f,frame(2),{...frame(4),observations:[]},frame(5)];const r=knee(fs);assert.equal(r.invalid,3);assert.equal(r.intervals,0);accounting(fs);});
test('unsupported, mixed and wrong view do not create channels',()=>{assert.equal(summary(run(['left','left','left'],'calf-raise'),'side').status,'unsupported');assert.equal(summary(run(['left','left','left']),'front').status,'view-withheld');assert.equal(summary([frame(1),frame(2,'left',90,'elbow-flexion')],'side').status,'mixed-exercise');assert.equal(summary([],'side').status,'no-frames');});
test('elbow and front shoulder targets independent of knee',()=>{const e=summary(run(['left','left','left','left'],'elbow-flexion'),'side');assert.deepEqual(e.rows.map(r=>r.channel),['elbow flexion']);assert.equal(e.rows[0]!.accepted,2);const s=summary(run(['right','right','right','right'],'shoulder-abduction',0),'front');assert.deepEqual(s.rows.map(r=>r.channel),['shoulder abduction proxy']);assert.equal(s.rows[0]!.accepted,2);});
test('accounting deterministic and immutable input',()=>{const fs=run(['left','left','left','right','right','right','right','right','right','left','none']);const before=JSON.stringify(fs);accounting(fs);assert.deepEqual(summary(fs,'side'),summary(fs,'side'));assert.equal(JSON.stringify(fs),before);});
