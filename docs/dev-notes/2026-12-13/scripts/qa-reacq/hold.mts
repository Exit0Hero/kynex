import { getExercise } from "file:///D:/dev/kynex-wt/reacq/lib/motion-experimental/src/exercises/index.ts";
import { ExerciseTracker } from "file:///D:/dev/kynex-wt/reacq/lib/motion-experimental/src/tracker.ts";
import { run } from "file:///D:/dev/kynex-wt/reacq/lib/motion-experimental/test/synthetic.ts";
const frames=run(14000,(t:number)=>({liftR:t>1500?.1:0}),30);
for(const placement of [false,true]) for(const flagAt of [null,6000,6350]){
 const tr=new ExerciseTracker(getExercise("single-leg-stance")!,{side:"right",placement,overrides:{hold:{targetSeconds:60}}} as any);
 const ev:string[]=[];let fl=false;
 for(const f0 of frames){ if(flagAt!==null&&f0.t>=5000&&f0.t<flagAt)continue; let f:any=f0; if(flagAt!==null&&!fl&&f0.t>=flagAt){fl=true;f={...f0,reacquired:true};}
  for(const e of tr.update(f)) if(e.type!=="framing")ev.push(Math.round(f.t)+":"+e.type+((e as any).ok!==undefined?":"+(e as any).ok:""));}
 const s=tr.snapshot();console.log("placement",placement,"flagAt",flagAt,"end holdSec",s.holdSeconds,"completed",s.holdsCompleted,"ev",ev.slice(0,8).join(" "));}
