import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';

function cycle(params,step=50){
  const frames=[];
  for(let t=0;t<=3200;t+=step){
    const v=Math.sin(Math.PI*Math.min(1,t/3000))**2;
    frames.push(makeFrame(t,params(v)));
  }
  return frames;
}
function events(frames){
  const m=new MovementPattern();
  return frames.map(f=>m.update(f)).filter(Boolean);
}
function hide(frames,joint,ms=450){
  for(const f of frames)if(Math.abs(f.t-1500)<=ms/2)f.image[joint].visibility=.2;
  return frames;
}
const squat=v=>({kneeFlex:v*100});
const raise=v=>({abdL:v*100});
test('only label the pattern across a brief loss of the active joints',()=>{
  for(const [params,joint,pattern] of [[squat,27,'squat'],[raise,13,'shoulder-abduction']]){
    const frames=hide(cycle(params),joint);
    for(const f of frames)if(f.image[joint].visibility<.6)f.world[joint].z=12;
    const out=events(frames);
    assert.equal(out.length,1);
    const [e]=out;
    assert.equal(e.pattern,pattern);
    assert.equal(e.visibilityGapMs,500);
    for(const key of ['degrees','outboundMs','returnMs'])assert.equal(e[key],null);
  }
});
test('reject long or repeated loss, contradictions, low presence and identity changes',()=>{
  for(const [params,joint] of [[squat,27],[raise,13]]){
    for(const duration of [650,900])assert.deepEqual(events(hide(cycle(params),joint,duration)),[]);
    for(const mutate of [
      f=>{f.image[11].visibility=.1},f=>{f.reacquired=true},f=>{f.suspect=[joint]},
      f=>{f.image[joint].presence=.1},f=>{f.image[joint].visibility=-1},
      f=>{f.world[joint].x=NaN},f=>{f.image[14].visibility=.1}
    ]){
      const frames=hide(cycle(params),joint);
      mutate(frames[30]);
      assert.deepEqual(events(frames),[]);
    }
    const twice=hide(cycle(params),joint,100);
    twice[36].image[joint].visibility=.1;
    assert.deepEqual(events(twice),[]);
  }
  const switched=hide(cycle(v=>({abdL:100*v})),13);
  const opposite=cycle(v=>({abdR:100*v}));
  assert.deepEqual(events([...switched.slice(0,35),...opposite.slice(35)]),[]);
});
test('estimate visible trunk excursion and phase timing across camera turns',()=>{
  for(const step of [17,33,50,67,100])for(const turn of [0,.7,-1.2]){
    for(const [field,peak,side,pattern] of [['trunkFwd',52,'both','forward-bend'],
      ['trunkSide',34,'left','side-bend'],['trunkSide',-34,'right','side-bend']]){
      const out=events(cycle(v=>({turn,[field]:peak*v}),step));
      assert.equal(out.length,1);
      const [e]=out;
      assert.equal(e.pattern,pattern);
      assert.equal(e.side,side);
      assert.equal(e.degrees,Math.abs(peak));
      assert.equal(e.outboundMs+e.returnMs,e.endMs-e.startMs);
      assert.ok(Math.abs(e.startMs+e.outboundMs-1500)<=step);
    }
  }
});
test('avoid inferring trunk direction from oblique motion, a turn or lost torso',()=>{
  for(const params of [v=>({trunkFwd:38*v,trunkSide:38*v}),v=>({turn:1.5*v}),v=>({trunkFwd:-35*v})])
    assert.deepEqual(events(cycle(params)),[]);
  assert.deepEqual(events(hide(cycle(v=>({trunkSide:38*v})),23)),[]);
});
