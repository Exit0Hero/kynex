import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HeadPattern} from '../../artifacts/web/src/lib/head-pattern.ts';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {rng,gauss} from '../src/stats.ts';
function frames(kind,sign=1,dt=50,turn=0,aspect=1,noise=false){
  const out=[],rand=rng(1200+dt+sign);
  for(let t=0;t<=4000;t+=dt){
    const v=sign*Math.sin(Math.PI*Math.min(1,Math.max(0,(t-800)/2800)))**2;
    const yaw=4+(['rotate','mixed'].includes(kind)?v*46:0);
    const roll=2+(['bend','mixed'].includes(kind)?v*31:0);
    const f=makeFrame(t,{headYaw:yaw,turn:turn+(kind==='body'?v*28:0)});
    f.aspect=aspect;
    for(let i=0;i<33;i++){
      const p=f.image[i];
      p.x=.5+(p.x-.5)/aspect;
      if(![0,7,8,11,12].includes(i))p.visibility=0;
      if(i===7||i===8){
        const a=roll*Math.PI/180,x=(p.x-.5)*aspect;
        p.x=.5+x*Math.cos(a)/aspect;
        p.y+=x*Math.sin(a);
        if(noise){p.y+=gauss(rand)*.0007;f.world[i].z+=gauss(rand)*.002;}
      }
    }
    out.push(f);
  }
  return out;
}
function detect(frames){
  const m=new HeadPattern();
  return frames.map(f=>m.update(f)).filter(Boolean);
}
for(const kind of ['rotate','bend'])for(const noise of [false,true]){
  test(kind+' from seated crop with calibrated offset, noise='+noise,()=>{
    for(const dt of [33,50,100])for(const sign of [-1,1])for(const [turn,aspect] of [[0,1],[10,16/9],[-10,9/16]]){
      const out=detect(frames(kind,sign,dt,turn,aspect,noise));
      assert.equal(out.length,1,[kind,sign,dt,turn].join());
      const [e]=out;
      assert.equal(e.pattern,kind==='rotate'?'neck-rotation':'neck-side-bend');
      assert.equal(e.side,sign===1?'left':'right');
      assert.ok(Math.abs(e.degrees-(kind==='rotate'?46:31))<7);
      assert.equal(e.outboundMs+e.returnMs,e.endMs-e.startMs);
    }
  });
}
test('abstain for a whole-body turn, mixed motion, no neutral or missing evidence',()=>{
  for(const kind of ['still','body','mixed'])assert.deepEqual(detect(frames(kind)),[]);
  for(const kind of ['rotate','bend']){
    assert.deepEqual(detect(frames(kind).slice(40)),[]);
    for(const disrupt of [f=>f.reacquired=true,f=>f.suspect=[7],f=>f.image[8].visibility=.1,
      f=>f.image[11].presence=.1,f=>f.world[8].x=NaN,f=>f.t=0,f=>f.aspect=2]){
      const a=frames(kind);
      disrupt(a[44]);
      assert.deepEqual(detect(a),[]);
    }
  }
});
