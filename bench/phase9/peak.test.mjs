import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';

function measure(step,spike,difference=0){
  const m=new MovementPattern(),events=[];
  for(let t=0;t<=2400;t+=step){
    const v=Math.sin(Math.PI*t/2400)**2;
    const kneeFlex=spike && t===1200?140:v*90;
    const e=m.update(makeFrame(t,{kneeFlex,kneeFlexR:kneeFlex-difference*v}));
    if(e)events.push(e);
  }
  assert.equal(events.length,1);
  return events[0];
}
test('one implausible sample cannot replace the supported peak',()=>{
  for(const step of [20,40,50,100]){
    assert.equal(measure(step,false).degrees,90);
    const e=measure(step,true);
    assert.ok(Math.abs(e.degrees-90)<=2);
    assert.ok(Math.abs(e.startMs+e.outboundMs-1200)<=step);
  }
});
test('observed left-right differences keep their sign at the supported peak',()=>{
  for(const difference of [-12,0,12]){
    const e=measure(50,false,difference);
    assert.equal(e.leftMinusRightKneeDeg,difference);
  }
});
