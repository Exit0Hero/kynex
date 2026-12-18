import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DisplaySmoother} from '../../lib/motion-experimental/src/filters.ts';
import {researchDrawJoint} from '../../artifacts/web/src/lib/research-display.ts';

// The f661d37 research renderer used the smoother output unmodified for valid observations.
// Distance from input is not anatomical accuracy or physical display latency.
test('15 simulated minutes of stationary, slow and rapid reaches at 15 Hz',()=>{
  for(const hz of [0,.25,1.1]){
    const smoother=new DisplaySmoother();
    let old=0,current=0,peak=0;
    const n=15*60*15;
    for(let i=0;i<n;i++){
      const t=i*1000/15;
      const x=.5+.32*Math.sin(2*Math.PI*hz*t/1000)+.002*Math.cos(i);
      const f={t,aspect:4/3,world:[],image:Array(17).fill({x,y:.5,z:0,visibility:.95,presence:1})};
      const display=smoother.apply(f);
      const joint=researchDrawJoint(display,f,f,15).point;
      const error=Math.abs(joint.x-x)*f.aspect;
      old+=((display.image[15].x-x)*f.aspect)**2;
      current+=error**2;
      peak=Math.max(peak,error);
      assert.equal(f.image[15].x,x);
    }
    console.log({hz,before:720*Math.sqrt(old/n),after:720*Math.sqrt(current/n)});
    assert.ok(peak<=.010001);
    assert.ok(current<=old);
    if(!hz)assert.equal(current,old);
    if(hz>1)assert.ok(current<old);
  }
});
