import {squatView} from '../../artifacts/web/src/lib/squat-view.ts';
import assert from 'node:assert/strict';
import {squat} from './compare.mjs';
import {ExerciseTracker} from '../../lib/motion-experimental/src/tracker.ts';
import {getExercise} from '../../lib/motion-experimental/src/exercises/index.ts';
import {PoseSmoother} from '../../lib/motion-experimental/src/filters.ts';

const results={};
for(const [name,yaw] of [['front',0],['side',1.4],['profile',1.4],['profileFront',0]]){
  const stats=results[name]={cycles:0,correctCount:0,extras:0,controlReps:0};
  for(const fps of [10,15,20,30,60])for(const style of ['held','straight','clasped'])for(const bend of [0,90]){
    const m=new ExerciseTracker(squatView(getExercise('squat'),true,()=>name.startsWith('profile')?'side':null)),filter=new PoseSmoother();
    let count=0;
    for(let i=0;i<=6*fps;i++){
      const t=i*1000/fps,v=Math.sin(Math.PI*Math.min(1,Math.max(0,(t-1500)/3000)))**2;
      const f=filter.apply(squat(t,v,yaw,style,.36,bend));
      for(const event of m.update(f)){
        if(name==='profile')assert.notEqual(event.type,'fault');
        if(event.type!=='rep')continue;
        count++;
        if(name==='profile')assert.deepEqual(event.rep.unassessed?.slice().sort(),
          getExercise('squat').faults.map(r=>r.id).sort());
      }
    }
    if(!bend)stats.controlReps+=count;
    else{
      stats.cycles++;
      if(count===1)stats.correctCount++;
      stats.extras+=Math.max(0,count-1);
    }
  }
}
for(const [name,stats] of Object.entries(results)){
  assert.equal(stats.correctCount,['front','profile'].includes(name)?15:0);
  assert.equal(stats.extras+stats.controlReps,0);
}
console.log(JSON.stringify(results));
