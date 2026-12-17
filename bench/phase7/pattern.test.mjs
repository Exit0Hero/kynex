import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';

function cycle(kind,step=50,turn=0,side=0){
  const frames=[];
  for(let t=0;t<=2400;t+=step){
    const deg=95*Math.sin(Math.PI*Math.min(1,t/2200))**2;
    const f=makeFrame(t,{kneeFlex:kind==='squat'?deg:0,
      [side?'abdR':'abdL']:kind==='shoulder-abduction'?deg:0});
    const a=deg*Math.PI/180;
    const el=f.world[13+side],wr=f.world[15+side];
    if(kind==='shoulder-flexion'||kind==='diagonal'){
      const dir=kind==='diagonal'?Math.PI/4:0;
      for(const [p,len] of [[el,.3],[wr,.57]]){
        p.y=-.5+len*Math.cos(a);
        p.z=-len*Math.sin(a)*Math.cos(dir);
        p.x+=(side?-1:1)*len*Math.sin(a)*Math.sin(dir);
      }
    }
    if(kind==='elbow-flexion'){
      wr.y=el.y+.27*Math.cos(a);wr.z=-.27*Math.sin(a);
    }
    for(const [i,p] of f.world.entries()){
      const c=Math.cos(turn),s=Math.sin(turn);
      [p.x,p.z]=[p.x*c-p.z*s,p.x*s+p.z*c];
      f.image[i]={...p,x:.5+p.x/2.4,y:.55+p.y/2.4};
    }
    frames.push(f);
  }
  return frames;
}
function detect(frames){
  const model=new MovementPattern();
  return frames.map(f=>model.update(f)).filter(Boolean);
}
for(const kind of ['squat','shoulder-abduction','shoulder-flexion','elbow-flexion']){
  test(kind+' complete cycles across camera turns and sample rates',()=>{
    for(const step of [17,33,50,67,100])for(const yaw of [0,.7,-1.2])for(const side of kind==='squat'?[0]:[0,1]){
      const out=detect(cycle(kind,step,yaw,side));
      assert.equal(out.length,1);
      assert.equal(out[0].pattern,kind);
      assert.equal(out[0].side,kind==='squat'?'both':side?'right':'left');
      assert.ok(Math.abs(out[0].degrees-95)<=2);
    }
  });
  test(kind+' drops interrupted evidence',()=>{
    for(const disrupt of [f=>{f.image[11].visibility=.2},f=>{f.suspect=[26]},f=>{f.reacquired=true},
      f=>{f.world[13].z=NaN},f=>{f.t=0},f=>{f.image[16].presence=.1}]){
      const frames=cycle(kind);
      disrupt(frames[22]);
      assert.deepEqual(detect(frames),[]);
    }
    const frames=cycle(kind);
    assert.deepEqual(detect(frames.slice(0,28)),[]);
    frames.splice(20,6);
    assert.deepEqual(detect(frames),[]);
  });
}
test('abstain for stillness, oblique raises, mixed arms and isolated spikes',()=>{
  for(const k of ['still','diagonal'])assert.deepEqual(detect(cycle(k)),[]);
  const mixed=cycle('shoulder-abduction'),curl=cycle('elbow-flexion',50,0,1);
  mixed.forEach((f,i)=>{f.world[16]=curl[i].world[16]});
  assert.deepEqual(detect(mixed),[]);
  const spike=cycle('still');
  spike[22]=cycle('squat')[22];
  assert.deepEqual(detect(spike),[]);
});
test('retain overhead elevation and reject staggered feet',()=>{
  const times=Array.from({length:61},(_,i)=>i*40);
  const raised=times.map(t=>makeFrame(t,{abdL:170*Math.sin(Math.PI*t/2400)**2}));
  assert.equal(detect(raised)[0]?.degrees,170);
  const staggered=cycle('squat');
  for(const f of staggered)f.world[27].z+=.4;
  assert.deepEqual(detect(staggered),[]);
});
test('replay diagnostics are independent of the selected exercise',async()=>{
  const {replay}=await import('../phase1/replay.mjs');
  const row={sha256:'a'.repeat(64),subject:'fixture',sourceGroup:'fixture',split:'dev',permission:'approved',
    permissionRef:'generated test',reviewedLiveAction:true,exercise:'squat'};
  const frames=cycle('elbow-flexion').map(f=>({t:f.t,poses:[{
    i:f.image.map(p=>[p.x,p.y,p.z,p.visibility]),w:f.world.map(p=>[p.x,p.y,p.z])}]}));
  const log={format:'kynex-replay-v1',sha256:row.sha256,aspect:1,frames};
  const result=replay(row,log);
  assert.deepEqual(result.movementPatterns.map(p=>p.pattern),['elbow-flexion']);
  assert.equal(result.verified,false);
  frames[22].poses=[];
  assert.deepEqual(replay(row,log).movementPatterns,[]);
});
