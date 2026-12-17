import assert from 'node:assert/strict';
import {test} from 'node:test';
import {summariseMeasurementConfidence as summary} from '../src/models/measurement-confidence.ts';
import {summariseAdaptiveAnatomy} from '../src/models/adaptive-anatomy.ts';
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

const knee=(fs:BioFrame[],view='side')=>summary(fs,view).rows.find(x=>x.channel==='knee flexion')!;
const left=(f:BioFrame,fn:(p:P[])=>P[]):BioFrame=>({...f,anatomy:[{...f.anatomy[0]!,points:fn(f.anatomy[0]!.points as P[])}]});
const isKnee=(p:P)=>p.id==='body.left_knee'&&p.space==='image-normalized';
test('fully observed continuous orientation-compatible epoch supported',()=>{
 const r=knee(run(Array(8).fill('left')));assert.equal(r.grade,'supported');assert.equal(r.epochs[0]!.orientationCompatible,6);assert.equal(r.epochs[0]!.orientationUnknown,0);assert.deepEqual(r.epochs[0]!.reasons,[]);
});
test('unknown orientation limits but never claims confirmed evidence',()=>{
 const r=knee(run(Array(8).fill('left'),'squat',30));assert.equal(r.grade,'limited');assert.equal(r.epochs[0]!.orientationUnknown,6);assert.ok(r.epochs[0]!.reasons.includes('orientation-not-confirmed'));
});
test('known conflicting view never selects unsupported angles',()=>{
 const r=knee(run(Array(8).fill('left'),'squat',0));assert.equal(r.grade,'withheld');assert.equal(r.conflict,8);assert.equal(r.reason,'no-qualified-limb-epoch');
});
test('low accepted coverage and insufficient consecutive evidence withheld',()=>{
 const r=knee(run(['left','left','left','none','none','none','none']));assert.equal(r.grade,'withheld');assert.ok(r.epochs[0]!.reasons.includes('low-accepted-coverage'));assert.ok(r.epochs[0]!.reasons.includes('insufficient-consecutive-evidence'));
});
test('discontinuous or incomplete evidence only limited if minimum met',()=>{
 const fs=[...run(Array(6).fill('left')),frame(8),frame(9,'none'),frame(10)];const r=knee(fs);assert.equal(r.grade,'limited');assert.ok(r.epochs[0]!.reasons.includes('discontinuous-evidence'));assert.ok(r.epochs[0]!.reasons.includes('incomplete-selected-coverage'));
});
test('new opposite limb epoch stays separate, no pooled coverage',()=>{
 const fs=run(['left','left','left','right','right','right','right','right','right','right']);const r=knee(fs);assert.equal(r.epochs.length,2);assert.deepEqual(r.epochs.map(e=>e.grade),['withheld','withheld']);assert.ok(r.epochs[0]!.reasons.includes('occlusion-ended-epoch'));assert.equal(r.grade,'withheld');
});
test('each geometry failure has mutually exclusive reason',()=>{
 const base=frame(1);
 const variants:[string,(p:P[])=>P[]][]=[
 ['missing-landmark',p=>p.filter(q=>!isKnee(q))],
 ['duplicate-landmark',p=>[...p,p.find(isKnee)!]],
 ['uncertain-landmark',p=>p.map(q=>isKnee(q)?{...q,status:'uncertain'}:q)],
 ['nonfinite-landmark',p=>p.map(q=>isKnee(q)?{...q,x:NaN}:q)],
 ['off-frame-landmark',p=>p.map(q=>isKnee(q)?{...q,x:1.5}:q)],
 ['short-projected-segment',p=>p.map(q=>isKnee(q)?{...q,x:.5,y:.6}:q)],
 ];
 for(const [reason,fn] of variants){const r=knee([left(base,fn)]);assert.equal(r.availability.left[reason as keyof typeof r.availability.left],1);assert.equal(Object.values(r.availability.left).reduce((n,v)=>n+v,0),1);}
});
test('invalid primary and out-of-order do not produce availability',()=>{
 const f=frame(2),r=knee([f,f,frame(1),{...frame(3),observations:[]}]);assert.equal(r.availability.left.observed,1);assert.equal(r.availability.left['out-of-order'],2);assert.equal(r.availability.left['invalid-primary'],1);
});
test('front shoulder and elbow have distinct triplet blockers',()=>{
 const fs=run(Array(8).fill('left'),'elbow-flexion');const e=summary(fs,'side');assert.equal(e.rows[0]!.channel,'elbow flexion');assert.equal(e.rows[0]!.availability.left.observed,8);
 const s=summary(run(Array(8).fill('left'),'shoulder-abduction',0),'front');assert.equal(s.rows[0]!.channel,'shoulder abduction proxy');
});
test('unsupported and wrong view withhold even complete primary evidence',()=>{
 for(const view of ['front','unknown','diagonal'])assert.equal(summary(run(Array(8).fill('left')),view).rows.length,0);
 assert.equal(summary(run(Array(8).fill('left'),'calf-raise'),'side').status,'unsupported');
 assert.equal(summary([frame(1),frame(2,'left',90,'elbow-flexion')],'side').status,'mixed-exercise');
 assert.equal(summary([],'side').status,'no-frames');
});
test('adaptive selected provenance and confidence agree; no mutation',()=>{
 const fs=run(['left','left','left','right','right','right','right','right','right','right']);const before=JSON.stringify(fs);
 const a=summariseAdaptiveAnatomy(fs,'side'),c=summary(fs,'side');for(const r of c.rows){const q=a.rows.find(x=>x.channel===r.channel)!;assert.equal(r.selected,q.selected);assert.equal(r.accepted,q.accepted);for(const e of r.epochs)assert.equal(e.orientationCompatible+e.orientationUnknown,e.selected);for(const o of Object.values(r.availability))assert.equal(Object.values(o).reduce((n,v)=>n+v,0),fs.length);}
 assert.deepEqual(summary(fs,'side'),c);assert.equal(JSON.stringify(fs),before);
});
