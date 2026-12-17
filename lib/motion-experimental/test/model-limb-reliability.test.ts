import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summariseLimbReliability as summary } from '../src/models/limb-reliability.ts';
import type { BioFrame, BioPoint } from '../src/models/biomechanics.ts';

type Side = 'left' | 'right';
function limb(s: Side, scale = 1): BioPoint[] {
  const x = s === 'left' ? .25 : .65;
  return [['hip',x,.35],['knee',x,.35+.10*scale],['ankle',x+.05*scale,.35+.10*scale],
    ['shoulder',x,.35-.10*scale],['elbow',x+.05*scale,.35-.10*scale],['wrist',x+.10*scale,.35-.10*scale]]
    .map(([id,px,py])=>({id:'body.'+s+'_'+id,x:Number(px),y:Number(py),status:'observed',space:'image-normalized',modelId:'mp-pose-full'}));
}
function f(i: number, points = limb('left'), t = i*100, generation = 1, exerciseId = 'squat', width = 1000): BioFrame {
  return { frameId:i,t,generation,exerciseId,observations:[{role:'primary'}],
    anatomy:[{frameId:i,t,imageWidth:width,imageHeight:500,modelId:'mp-pose-full',points}] };
}
const knee = (fs: BioFrame[],view = 'side') => summary(fs,view).rows.find(x=>x.id==='knee flexion')!;
const run = (fs: BioFrame[]) => knee(fs).runs[0]!;
const left = limb('left'), right = limb('right'), equal = [...left,...right];
const prefix = [f(1),f(2),f(3)];
test('requires three consecutive preferences and never backfills',()=>{
 const x=run(prefix);assert.equal(x.side,'left');assert.equal(x.lockFrame,3);assert.equal(x.unlocked,2);assert.equal(x.selectedObserved,1);assert.equal(x.selectedIntervals,0);
});
test('right-only evidence selects right without assuming near/far',()=>assert.equal(run([1,2,3].map(i=>f(i,right))).side,'right'));
test('balanced projected support abstains even over many frames',()=>{
 const x=run([1,2,3,4,5].map(i=>f(i,equal)));assert.equal(x.side,null);assert.equal(x.ambiguous,5);assert.equal(x.selectedObserved,0);
});
test('sustained projected support margin selects either side',()=>{
 assert.equal(run([1,2,3].map(i=>f(i,[...left,...limb('right',.5)]))).side,'left');
 assert.equal(run([1,2,3].map(i=>f(i,[...limb('left',.5),...right]))).side,'right');
});
test('alternating evidence cannot acquire a lock',()=>assert.equal(run([f(1),f(2,right),f(3),f(4,right),f(5)]).side,null));
test('ambiguous sample resets acquiring streak',()=>assert.equal(run([f(1),f(2),f(3,equal),f(4),f(5)]).side,null));
test('no fallback or side switch during occlusion',()=>{
 const x=run([...prefix,f(4,right),f(5,right),f(6,right),f(7),f(8)]);
 assert.equal(x.side,'left');assert.equal(x.selectedMissing,3);assert.equal(x.alternateOnly,3);assert.equal(x.selectedObserved,3);assert.equal(x.selectedIntervals,1);
});
test('skipped IDs and invalid time break acquisition and selected intervals',()=>{
 for(const xs of [[f(1),f(2),f(4)], [f(1),f(2),f(3,left,201)], [f(1),f(2),f(3,left,600)], [f(1),f(2),f(3,left,100)]]) assert.equal(run(xs).side,null);
 assert.equal(run([...prefix,f(5),f(6,left,900)]).selectedIntervals,0);
});
test('invalid primary breaks acquisition and existing intervals without unlocking',()=>{
 const bad={...f(3),observations:[]};
 assert.equal(run([f(1),f(2),bad,f(4),f(5)]).side,null);
 const x=run([...prefix,{...f(4),observations:[]},f(5)]);
 assert.equal(x.side,'left');assert.equal(x.selectedMissing,1);assert.equal(x.selectedIntervals,0);
});
test('stale, multiple, fractional or nonfinite frame metadata excluded',()=>{
 const xs=[{...f(1),t:0},{...f(2),observations:[{role:'primary'},{role:'primary'}]},f(3.5),f(4,left,NaN)];
 assert.equal(summary(xs,'side').invalidPrimary,4);assert.equal(knee(xs).runs.length,0);
});
test('duplicate, uncertain, missing, off-frame and tiny landmarks are not usable',()=>{
 const variants=[[...left,left[0]!],left.filter(p=>!p.id.endsWith('_ankle')),left.map(p=>({...p,status:'uncertain'})),left.map(p=>({...p,x:-1})),limb('left',.01),left.map(p=>({...p,x:NaN}))];
 for(const points of variants) {const x=run([1,2,3].map(i=>f(i,points)));assert.equal(x.leftObserved,0);assert.equal(x.side,null);}
});
test('context boundaries create isolated runs, never cross-context intervals',()=>{
 for(const change of [(i:number)=>f(i,right,i*100,2),(i:number)=>f(i,right,i*100,1,'lunge'),(i:number)=>f(i,right,i*100,1,'squat',1200)]) {
 const x=knee([...prefix,...[4,5,6].map(change)]).runs;assert.equal(x.length,2);assert.equal(x[0]!.side,'left');assert.equal(x[1]!.side,'right');assert.equal(x[1]!.selectedIntervals,0);
 }
});
test('view gating: unknown/diagonal withheld, front shoulder only',()=>{
 for(const v of ['unknown','diagonal','']) assert.equal(summary(prefix,v).rows.length,0);
 assert.deepEqual(summary(prefix,'front').rows.map(x=>x.id),['shoulder abduction proxy']);
});
test('channels are independent and no limb substitution across joints',()=>{
 const pts=[...left.filter(p=>!p.id.endsWith('_wrist')),...right.filter(p=>p.id.endsWith('_elbow')||p.id.endsWith('_wrist')||p.id.endsWith('_shoulder'))];
 const r=summary([1,2,3].map(i=>f(i,pts)),'side').rows;
 assert.equal(r.find(x=>x.id==='knee flexion')!.runs[0]!.side,'left');
 assert.equal(r.find(x=>x.id==='elbow flexion')!.runs[0]!.side,'right');
});
test('accounting invariant and no mutation; empty input safe',()=>{
 const fs=[...prefix,f(4,right),f(5,[]),f(6),{...f(7),observations:[]}];const before=JSON.stringify(fs);
 for(const r of summary(fs,'side').rows)for(const x of r.runs){
 assert.equal(x.frames,x.unlocked+x.selectedObserved+x.selectedMissing);assert.ok(x.alternateOnly<=x.selectedMissing);
 assert.ok(x.selectedIntervals<=x.selectedObserved);assert.ok(x.selectedObserved<=(x.side==='right'?x.rightObserved:x.leftObserved));
 }
 assert.equal(JSON.stringify(fs),before);assert.equal(summary([],'side').delivered,0);
});

test('duplicates and backward samples cannot inflate selected coverage',()=>{
 const fs=[...prefix,f(4),f(4),f(3),f(5)];
 const x=run(fs);assert.equal(x.selectedObserved,3);assert.equal(x.selectedMissing,2);
 assert.equal(x.selectedIntervals,1);assert.equal(summary(fs,'side').invalidOrder,2);
});
test('selected range excludes prelock and alternate-side observations',()=>{
 const x=run([...prefix,f(4,right),f(5,left)]);assert.equal(x.selectedMin,90);assert.equal(x.selectedMax,90);
});
