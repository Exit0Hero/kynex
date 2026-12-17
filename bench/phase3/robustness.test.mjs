import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {SubjectContinuity} from '../../artifacts/web/src/lib/subject-continuity.ts';
import {TrackingGuide,currentLossLine,lossLine,lossCause} from '../../artifacts/web/src/lib/guidance.ts';
import {assessQuality} from '../../artifacts/web/src/lib/image-quality.ts';

test('recovery matrix across cadence, scale and candidate order',()=>{
  const result=JSON.parse(execFileSync(process.execPath,['bench/phase3/stress.mjs'],{encoding:'utf8'}));
  assert.deepEqual(result,{cases:30,earlyAfterRepeatedGaps:0,staleMultiResumes:0,
    acceptedMixedTimes:0,acceptedSizeMismatch:0,cleanDrops:0,validResumes:30,overlapAccepted:0});
});
function pose(t,x=.5,scale=1) {
  const image=Array.from({length:33},(_,i)=>({x:x+(i%2?.05:-.05),y:i<20?.3:.6,z:0,visibility:.95,presence:.96}));
  return {t,aspect:4/3,image,world:image.map(p=>({...p,x:p.x*scale,y:p.y*scale}))};
}
test('size mismatch after two occluded frames cannot start counting, valid return requires readiness',()=>{
  const g=new SubjectContinuity();
  for(let t=0;t<1000;t+=50)g.select([pose(t)]);
  g.select([]);g.select([]);
  for(let t=1050;t<1450;t+=50) assert.equal(g.select([pose(t,.5,1.7)]),null);
  assert.equal(g.select([pose(1450)]),null);
  assert.ok(g.select([pose(1500)]));assert.ok(g.needsReadiness);
});
test('15 simulated minutes, single missing frames and a distant person changing order',()=>{
  const g=new SubjectContinuity({multiple:'continuity'});
  let accepted=0;
  for(let i=0;i<27000;i++){
    if(i%300===100){g.select([]);continue}
    const person=pose(i*1000/30,.5+.02*Math.sin(i/12)), other=pose(person.t,.9);
    const selected=g.select(i%300<150?[person]:i%2?[person,other]:[other,person]);
    assert.equal(selected,person);accepted++;
  }
  assert.equal(accepted,26910);
});
test('dark to bright recovery refreshes text without triggering extra speech',()=>{
  const g=new TrackingGuide();
  const reason=v=>lossCause({framesArriving:true,person:false,outOfFrame:false,
    dark:assessQuality(new Uint8Array(19200).fill(v),160,120).dark,lowConfidence:false});
  g.update({ok:false,cause:reason(20)},0);
  const dark=g.update({ok:false,cause:reason(20)},3000);
  assert.deepEqual(dark.say,lossLine('low-light'));
  const bright=g.update({ok:false,cause:reason(130)},4000);
  assert.equal(bright.say,null);
  const next=currentLossLine(bright.state,bright.cause,[],dark.say);
  assert.deepEqual(next,lossLine('absent'));
  assert.equal(currentLossLine('persistent','absent',[],next),next);
  assert.equal(currentLossLine('recovering',null,[],next),null);
});
