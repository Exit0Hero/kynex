import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyseSelectedContinuity as analyse, summariseAnatomicalContinuity as summary } from '../src/models/anatomical-continuity.ts';
import { summariseLimbReliability, type SelectedLimbSample } from '../src/models/limb-reliability.ts';
import type { BioFrame, BioPoint } from '../src/models/biomechanics.ts';

const s=(i:number,value:number|null,t=i*100,extra:Partial<SelectedLimbSample>={}):SelectedLimbSample=>({
  channel:'knee flexion',runIndex:0,side:'left',frameId:i,t,generation:1,exerciseId:'squat',imageWidth:1000,imageHeight:500,value,...extra,
});
const samples=(values:(number|null)[],dt=100)=>values.map((v,i)=>s(i,v,i*dt));
test('observed low-high-low excursion remains unchanged',()=>{
 const r=analyse(samples([0,20,45,70,45,20,0]),true);assert.equal(r.cycles.length,1);assert.equal(r.accepted,7);assert.equal(r.intervals,6);assert.equal(r.jumpWithheld,0);assert.equal(r.longestSegment,7);
});
test('ordinary motion dynamics and no fabricated samples',()=>{
 const r=analyse(samples([20,30,40,50]));assert.equal(r.peakSpeed,100);assert.equal(r.peakSampledAcceleration,0);assert.equal(r.intervals,3);assert.equal(r.accelerationIntervals,2);
});
test('missing sample breaks intervals and excursion',()=>{
 const r=analyse(samples([0,20,45,70,null,45,20,0]),true);assert.equal(r.cycles.length,0);assert.equal(r.interrupted,1);assert.equal(r.segments,2);assert.equal(r.intervals,5);assert.equal(r.accelerationIntervals,3);
});
test('unlocked prehistory is never filled',()=>{
 const r=analyse([s(1,null,100,{side:null}),s(2,null,200,{side:null}),s(3,40),s(4,50)]);assert.equal(r.accepted,2);assert.equal(r.intervals,1);assert.equal(r.selectedObserved,2);
});
test('large rapid jump quarantined without velocity spike',()=>{
 const r=analyse(samples([10,20,120,125,130]));assert.equal(r.jumpWithheld,1);assert.equal(r.recoveryStarts,1);assert.equal(r.accepted,4);assert.equal(r.intervals,2);assert.equal(r.peakSpeed,100);assert.equal(r.segments,2);
});
test('isolated spike and return both quarantined, no backfill',()=>{
 const r=analyse(samples([10,20,130,20,25,30]));assert.equal(r.jumpWithheld,2);assert.equal(r.recoveryStarts,1);assert.equal(r.accepted,4);assert.equal(r.intervals,2);
});
test('jump cannot complete an excursion across a rejected sample',()=>{
 const r=analyse(samples([0,20,40,70,170,20,0,0]),true);assert.equal(r.jumpWithheld,2);assert.equal(r.cycles.length,0);assert.equal(r.interrupted,1);
});
test('slow large change is not classified as a jump',()=>{
 const r=analyse(samples([10,60,110],200));assert.equal(r.accepted,3);assert.equal(r.jumpWithheld,0);assert.equal(r.peakSpeed,250);
});
test('small fast motion not rejected by dual threshold',()=>{
 const r=analyse(samples([10,20,30],10));assert.equal(r.accepted,3);assert.equal(r.peakSpeed,1000);
});
test('exact speed boundary is allowed',()=>{
 const r=analyse(samples([10,70],100));assert.equal(r.jumpWithheld,0);assert.equal(r.peakSpeed,600);
});
test('skipped ID, long gap and too-small dt never share dynamics',()=>{
 for(const fs of [[s(1,10),s(3,120)],[s(1,10),s(2,120,500)],[s(1,10),s(2,120,101)]]) {
 const r=analyse(fs);assert.equal(r.accepted,2);assert.equal(r.intervals,0);assert.equal(r.jumpWithheld,0);assert.equal(r.segments,2);}
});
test('gap discards quarantine without reporting recovery',()=>{
 const r=analyse([s(1,10),s(2,150),s(4,20),s(5,30)]);assert.equal(r.jumpWithheld,1);assert.equal(r.recoveryStarts,0);assert.equal(r.accepted,3);assert.equal(r.intervals,1);
});
test('side swap and context drift withheld defensively',()=>{
 const r=analyse([s(1,10),s(2,20,200,{side:'right'}),s(3,30,300,{generation:2}),s(4,40,400,{imageWidth:1200}),s(5,50)]);
 assert.equal(r.identityWithheld,3);assert.equal(r.accepted,2);assert.equal(r.intervals,0);
});
test('duplicate and backward observations rejected',()=>{
 const r=analyse([s(1,10),s(2,20),s(2,30),s(1,40),s(3,50)]);assert.equal(r.invalidWithheld,2);assert.equal(r.accepted,3);assert.equal(r.intervals,1);
});
test('nonfinite and out-of-range values withheld',()=>{
 const r=analyse(samples([10,NaN,Infinity,-1,181,20]));assert.equal(r.invalidWithheld,4);assert.equal(r.accepted,2);assert.equal(r.intervals,0);
});
test('no analysis cycle gate unless enabled',()=>assert.equal(analyse(samples([0,20,45,70,45,20,0])).cycles.length,0));
test('empty input and null-only safe',()=>{
 for(const fs of [[],samples([null,null])]){const r=analyse(fs);assert.equal(r.accepted,0);assert.equal(r.peakSpeed,null);assert.equal(r.longestSegment,0);}
});
function f(i:number,side='left',angle=0,generation=1):BioFrame {
 const x=.4,y=.5,a=angle*Math.PI/180;
 const pts=[['hip',x,y-.2],['knee',x,y],['ankle',x+.1*Math.sin(a),y+.2*Math.cos(a)]].map(([id,px,py]):BioPoint=>({
 id:'body.'+side+'_'+id,x:Number(px),y:Number(py),status:'observed',space:'image-normalized',modelId:'mp-pose-full'}));
 return {frameId:i,t:i*100,generation,exerciseId:'squat',observations:[{role:'primary'}],anatomy:[{
 frameId:i,t:i*100,imageWidth:1000,imageHeight:500,modelId:'mp-pose-full',points:pts}]};
}
const knee=(xs:BioFrame[])=>summary(xs,'side').rows.find(r=>r.id==='knee flexion')!;
test('Day 8A observer is identical to original summary and no mutation',()=>{
 const fs=[f(1),f(2),f(3),f(4,'right'),f(5)];const before=JSON.stringify(fs);let events=0;
 assert.deepEqual(summariseLimbReliability(fs,'side',()=>events++),summariseLimbReliability(fs,'side'));assert.equal(events,15);assert.equal(JSON.stringify(fs),before);
 const r=knee(fs).runs[0]!;assert.equal(r.selectedObserved,2);assert.equal(r.accepted,2);assert.equal(r.intervals,0);
});
test('locked selected series retains right side, no alternate fallback',()=>{
 const r=knee([f(1,'right'),f(2,'right'),f(3,'right'),f(4),f(5,'right')]).runs[0]!;
 assert.equal(r.side,'right');assert.equal(r.selectedObserved,2);assert.equal(r.accepted,2);assert.equal(r.intervals,0);
});
test('generation boundaries produce isolated analysis',()=>{
 const r=knee([f(1),f(2),f(3),f(4,'right',0,2),f(5,'right',0,2),f(6,'right',0,2)]).runs;
 assert.equal(r.length,2);assert.equal(r[0]!.side,'left');assert.equal(r[1]!.side,'right');assert.equal(r[1]!.intervals,0);
});
test('invalid metadata after selection is withheld, no bridge',()=>{
 const bad={...f(4),observations:[]};const r=knee([f(1),f(2),f(3),bad,f(5)]).runs[0]!;assert.equal(r.accepted,2);assert.equal(r.intervals,0);
});
test('unsupported view no channels, front shoulder only',()=>{
 assert.equal(summary([f(1)],'unknown').rows.length,0);assert.deepEqual(summary([f(1)],'front').rows.map(r=>r.id),['shoulder abduction proxy']);
});
test('mixed exercise disables excursion gate, no mutation',()=>{
 const fs=[f(1),f(2),f(3),{...f(4),exerciseId:'lunge'}];const before=JSON.stringify(fs);assert.ok(knee(fs).runs.every(r=>!r.cycleEnabled));assert.equal(JSON.stringify(fs),before);
});
