import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ReplayBuffer} from '../../artifacts/web/src/lib/replay-buffer.ts';

const frame=(t,extra={})=>({t,aspect:1,image:[],world:[],...extra});
test('no correction pictures recorded during setup, pauses or rest',()=>{
  const b=new ReplayBuffer();
  let staged=0;
  for(let i=0;i<1800;i++){
    const active=i>=300 && i<1200;
    if(b.stage(frame(i*1000/30),active))staged++;
  }
  assert.equal(staged,900);
  assert.equal(b.length,0);
});
test('a review never mixes locks, geometry, missing poses or long gaps',()=>{
  for(const f of [frame(70,{reacquired:true}),frame(70,{aspect:1.4}),frame(600),frame(0),null]){
    const b=new ReplayBuffer();
    let closed=0;
    const old=b.stage(frame(0),true);old.pic={close:()=>closed++};
    b.stage(frame(33),true);
    b.stage(f,true);
    assert.equal(closed,1);
    assert.equal(b.length,f?1:0);
    assert.ok(!b.retainReview().includes(old));
  }
});
test('an open review survives interruption and releases its images exactly once',()=>{
  const b=new ReplayBuffer();
  let closed=0;
  const entry=b.stage(frame(0),true);entry.pic={close:()=>closed++};
  b.retainReview();b.interrupt();
  assert.equal(closed,0);
  b.releaseReview();b.clear();
  assert.equal(closed,1);
});
