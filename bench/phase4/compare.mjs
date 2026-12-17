import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=pathToFileURL(resolve(process.argv[2]||'lib/motion-experimental/src')).href;
const {ExerciseTracker}=await import(root+'/tracker.ts');
const {getExercise}=await import(root+'/exercises/index.ts');
const out={};
for(const scenario of ['clean','sustained','suspect','gap','occlusion','wrong-view','brief','reacquired']){
 let cues=0,stale=0,reps=0;
 for(const fps of [10,15,20,30,60]){
  const tr=new ExerciseTracker(getExercise('squat'));
  for(let i=0;i<=4*fps;i++){
   const t=Math.round(1000*i/fps), active=t>=1000&&t<3000;
   if(scenario==='gap'&&t>=1750&&t<2050)continue;
   const f=makeFrame(t,{kneeFlex:active?85:0,turn:scenario==='wrong-view'&&t>=1800&&t<2200?80:0});
   const hit=scenario==='sustained'||scenario==='suspect'||(t>=1500&&t<2200&&(scenario!=='brief'||t<1750));
   if(active&&scenario!=='clean'&&hit)f.image[25].x=f.image[26].x=.5;
   if(scenario==='suspect')f.suspect=[25];
   if(scenario==='occlusion'&&t>=1800&&t<2100)f.image[25].visibility=0;
   if(scenario==='reacquired'&&t===1800)f.reacquired=true;
   const events=tr.update(f);
   cues+=events.filter(e=>e.type==='fault'&&e.fault.id==='knee-valgus').length;
   reps+=events.filter(e=>e.type==='rep').length;
   if(scenario==='occlusion'&&t>=1800&&t<2100&&tr.snapshot().activeFaults.length)stale++;
  }
 }
 out[scenario]={cues,reps,stale};
}
console.log(JSON.stringify(out));
