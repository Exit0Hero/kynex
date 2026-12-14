import { SubjectContinuity } from "file:///D:/dev/kynex-wt/reacq/artifacts/web/src/lib/subject-continuity.ts";
import { ExerciseTracker, getExercise } from "file:///D:/dev/kynex-wt/reacq/lib/motion-experimental/src/index.ts";
import { makeFrame } from "file:///D:/dev/kynex-wt/reacq/lib/motion-experimental/test/synthetic.ts";
const STEP=66;
function go(label:string, lossAt:number|null, backAt:number, peakAt:number){
  const def=getExercise("shoulder-abduction")!; const tr=new ExerciseTracker(def); const g=new SubjectContinuity({multiple:"continuity"});
  const arm=(t:number)=> t<2000?20: t<peakAt? 20+140*(t-2000)/(peakAt-2000): t<peakAt+700? 160-140*(t-peakAt)/700 : 20;
  const shift=(f:any,dx:number)=>({...f,image:f.image.map((p:any)=>({...p,x:p.x+dx}))});
  let full=0,partial=0,delivered=0;
  for(let t=0;t<9000;t+=STEP){
    let cands:any[];
    if(lossAt===null) cands=[makeFrame(t,{abdL:arm(t)})];
    else cands= t<lossAt?[makeFrame(t,{abdL:arm(t)})]: t<backAt?[]:[shift(makeFrame(t,{abdL:arm(t)}),0.35)];
    const sel=g.select(cands as never); if(sel){delivered++;for(const e of tr.update(sel as never)){if(e.type==="rep"){e.rep.full?full++:partial++;} if(e.type==="partial")partial++;}}
  }
  console.log(label.padEnd(60),{full,partial,delivered,last:g.lastReason});
}
go("test as written: rises to 118@2.7s, lost, back at rest(20)",2700,3300,3000);
go("control: same arm signal, never lost",null,0,3000);
go("full rep (peak 160@3.0 s) never lost",null,0,3000);
go("lost at 2.7 s mid-rise, arm completes in the gap (peak 3.0,rest 3.7)",2700,3300,3000);
go("lost at 2.7 s, return while arm still high (back 3.3, peak 3.6 -> 160 at return)",2700,3300,3600);
go("lost after the peak (3.2), arm descending, back 3.8",3200,3800,3000);
