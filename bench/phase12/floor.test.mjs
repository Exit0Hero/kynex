import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FloorPattern} from '../../artifacts/web/src/lib/floor-pattern.ts';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {ExerciseTracker} from '../../lib/motion-experimental/src/tracker.ts';
import {getExercise} from '../../lib/motion-experimental/src/exercises/index.ts';
import {PoseSmoother} from '../../lib/motion-experimental/src/filters.ts';

function sequence(kind,side=0,dir=1,step=50,aspect=4/3){
  const out=[];
  for(let t=0;t<=7000;t+=step){
    const f=makeFrame(t),w=f.world;
    const v=Math.max(0,Math.min(1,(t-1600)/1200,(6100-t)/1200));
    const bridge=kind==='glute-bridge';
    for(let i=0;i<2;i++){
      const z=i?.10:-.10;
      const put=(id,x,y)=>w[id+i]={x:x*dir,y,z:z*dir,visibility:.99};
      put(11,-.5,0);put(23,0,bridge?-.235*v:0);
      if(bridge || (kind==='straight-leg-raise' && i!==side)){
        put(25,.29-.025*v*(bridge?1:0),-.36);put(27,.54,0);
      }else{
        const a=kind==='still'?0:v;
        put(25,.43*Math.cos(a),-.43*Math.sin(a));
        put(27,.86*Math.cos(a),-.86*Math.sin(a));
      }
    }
    w[0]={x:-.69*dir,y:-.04,z:0,visibility:.99};
    f.aspect=aspect;
    w.forEach((p,i)=>{f.image[i]={...p,x:.5+p.x/(2.2*aspect),y:.65+p.y/2.2};});
    out.push(f);
  }
  return out;
}
const detect=frames=>{
  const m=new FloorPattern();
  return frames.map(f=>m.update(f)).filter(Boolean);
};
for(const kind of ['glute-bridge','straight-leg-raise']){
  test(kind+' from either side across rates and framing',()=>{
    for(const side of kind==='glute-bridge'?[0]:[0,1])for(const dir of [-1,1])
      for(const step of [33,50,100])for(const aspect of [1,4/3,16/9]){
        const out=detect(sequence(kind,side,dir,step,aspect));
        assert.equal(out.length,1,[kind,side,dir,step,aspect].join());
        assert.equal(out[0].pattern,kind);
        assert.equal(out[0].side,kind==='glute-bridge'?'both':side?'right':'left');
        assert.ok(Math.abs(out[0].degrees-(kind==='glute-bridge'?180:57))<=3);
      }
  });
  test(kind+' passes the separate placement, smoothing and rep path',()=>{
    for(const dir of [-1,1])for(const step of [33,50,100]){
      const m=new ExerciseTracker(getExercise(kind),{placement:true,side:'left'});
      const filter=new PoseSmoother();
      const events=sequence(kind,0,dir,step).flatMap(f=>m.update(filter.apply(f)));
      assert.equal(events.filter(e=>e.type==='rep').length,1);
    }
  });
  test(kind+' rejects missing landmarks, partial cycles and camera changes',()=>{
    for(const change of [f=>f.image[27].visibility=.1,f=>f.suspect=[24],f=>f.reacquired=true,
      f=>f.world[12].x=NaN,f=>f.t=0,f=>f.image[11].y+=.22]){
      const frames=sequence(kind);change(frames[70]);
      assert.deepEqual(detect(frames),[]);
    }
    assert.deepEqual(detect(sequence(kind).slice(60)),[]);
  });
}
test('no label for both legs raised together, lying still or standing squats',()=>{
  for(const kind of ['both','still'])assert.deepEqual(detect(sequence(kind)),[]);
  assert.deepEqual(detect(Array.from({length:100},(_,i)=>makeFrame(i*50,{kneeFlex:i>20&&i<80?90:0}))),[]);
});
test('replay detects a bridge independently of prescribed motion and drops broken evidence',async()=>{
  const {replay}=await import('../phase1/replay.mjs');
  const row={sha256:'b'.repeat(64),subject:'generated',sourceGroup:'test',split:'dev',permission:'approved',
    permissionRef:'synthetic fixture',reviewedLiveAction:true,exercise:'squat'};
  const frames=sequence('glute-bridge').map(f=>({t:f.t,poses:[{
    i:f.image.map(p=>[p.x,p.y,p.z,p.visibility]),w:f.world.map(p=>[p.x,p.y,p.z])}]}));
  const log={format:'kynex-replay-v1',sha256:row.sha256,aspect:4/3,frames};
  const result=replay(row,log);
  assert.deepEqual(result.floorPatterns.map(p=>p.pattern),['glute-bridge']);
  assert.equal(result.verified,false);
  frames[70].poses=[];
  assert.deepEqual(replay(row,log).floorPatterns,[]);
});

import {rng,gauss} from '../src/stats.ts';
test('independent floor labels and sides with noise and dropped frames',()=>{
  const random=rng(12819);
  let matched=0,controls=0,interrupted=0;
  for(const kind of ['glute-bridge','straight-leg-raise','still','both']){
    for(const side of kind==='straight-leg-raise'?[0,1]:[0])for(const dir of [-1,1])
      for(const step of [33,50,67])for(const aspect of [1,4/3,16/9]){
        const sample=sequence(kind,side,dir,step,aspect).filter(()=>random()>.035);
        for(const f of sample)for(let i=0;i<33;i++){
          const q=f.world[i],p=f.image[i];
          q.x+=.004*gauss(random);q.y+=.004*gauss(random);q.z+=.008*gauss(random);
          p.x+=.002*gauss(random);p.y+=.002*gauss(random);
        }
        const out=detect(sample);
        if(['still','both'].includes(kind)){
          controls++;
          assert.deepEqual(out,[]);
        }else if(sample.some((f,i)=>i>0 && f.t>1800 && f.t<5800 && f.t-sample[i-1].t>200)){
          // Preserve the evidence limit. A sequence interrupted mid-motion must abstain.
          interrupted++;
          assert.deepEqual(out,[]);
        }else{
          assert.deepEqual(out.map(e=>[e.pattern,e.side]),[[kind,kind==='glute-bridge'?'both':side?'right':'left']]);
          matched++;
        }
      }
  }
  assert.deepEqual({matched,controls,interrupted},{matched:53,controls:36,interrupted:1});
});
