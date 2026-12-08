/** Compare engines on identical primary landmarks. This is tracker behavior, not camera/model accuracy.
 * Usage: node artifacts/web/scripts/camera-benchmark.ts <exercise-slug> <replay.json> [human-full-reps] [left|right]
 * Or: node artifacts/web/scripts/camera-benchmark.ts squat --synthetic
 * Input: kynex-replay-v1, or one local camera diagnostic run with packed pf frames and optional consensus.
 * No video, external requests, patient records or server writes. */
import { readFileSync } from "node:fs";
import { ExerciseTracker as OriginalTracker, framingFor as originalFraming } from "../../../lib/motion/src/tracker.ts";
import { PoseSmoother as OriginalSmoother } from "../../../lib/motion/src/filters.ts";
import { getExercise as originalExercise } from "../../../lib/motion/src/exercises/index.ts";
import { ExerciseTracker as CandidateTracker, framingFor as candidateFraming } from "../../../lib/motion-experimental/src/tracker.ts";
import { PoseSmoother as CandidateSmoother } from "../../../lib/motion-experimental/src/filters.ts";
import { getExercise as candidateExercise } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { framesFromReplayLog, unpackDiagFrame, type ReplayLogV1 } from "../../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
import { makeFrame, wave } from "../../../lib/motion-experimental/test/synthetic.ts";
import { MovementEvidenceSession } from "../src/lib/movement-evidence.ts";
import type { Consensus } from "../src/lib/multi-model.ts";

type Sample={frame:PoseFrame|null;consensus:Consensus|null;inferMs:number|null};
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const q=(a:number[],p:number)=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y);return b[Math.ceil(p*b.length)-1]??null;};
function checkedFrame(f:PoseFrame|null):PoseFrame|null{
  if(!f)return null;
  if(!finite(f.t)||!finite(f.aspect)||f.aspect<=0||f.image.length!==33||f.world.length!==33)throw Error("Malformed pose frame");
  if(![...f.image,...f.world].every(p=>p&&finite(p.x)&&finite(p.y)&&finite(p.z)))throw Error("Nonfinite input coordinates");
  return f;
}
function readSamples(path:string):Sample[]{
  const input=JSON.parse(readFileSync(path,"utf8")) as {format?:string;frames?:unknown[];runs?:unknown[]};
  if(input.format==="kynex-replay-v1")return framesFromReplayLog(input as ReplayLogV1).map(f=>({frame:checkedFrame(f),consensus:null,inferMs:null}));
  if(input.runs)throw Error("Export exactly one diagnostic run, not the entire runs array.");
  if(!Array.isArray(input.frames))throw Error("Expected replay frames");
  return input.frames.map((raw)=>{
    const d=raw as {pf?:number[]|null;consensus?:Consensus|null;inferMs?:number};
    if(d.pf!=null&&(!Array.isArray(d.pf)||d.pf.length!==299||!d.pf.every(finite)))throw Error("Malformed packed pose; expected 299 finite values");
    const frame=checkedFrame(d.pf?unpackDiagFrame(d.pf):null);
    let consensus:Consensus|null=null;
    const c=d.consensus;
    if(frame&&c&&finite(c.t)&&Math.abs(c.t-frame.t)<=.00011&&Array.isArray(c.points)){
      // Diagnostic pf timestamps are rounded to four decimals; align only that known quantization.
      if(c.points.every(p=>Number.isInteger(p.id)&&p.id>=0&&p.id<33&&["primary-only","agreed","disagreed"].includes(p.state)&&finite(p.point?.x)&&finite(p.point?.y)))consensus={...c,t:frame.t};
    }
    return {frame,consensus,inferMs:finite(d.inferMs)&&d.inferMs>=0?d.inferMs:null};
  });
}
function candidateFrame(raw:PoseFrame,smoothed:PoseFrame):PoseFrame{
  return {...smoothed,image:smoothed.image.map((p,i)=>{
    const r=raw.image[i];
    return !r||!finite(r.x)||!finite(r.y)||r.x<0||r.x>1||r.y<0||r.y>1||
      (r.presence!==undefined&&(!finite(r.presence)||r.presence<.5||r.presence>1))?{...p,presence:0}:p;
  })};
}
const [id,path,truthText,sideText]=process.argv.slice(2);
if(!id||!path)throw Error("Usage: camera-benchmark.ts <exercise> <file|--synthetic> [human-full-reps] [left|right]");
if(sideText!==undefined&&sideText!=="left"&&sideText!=="right")throw Error("Side must be left or right");
const side=sideText as "left"|"right"|undefined;
const truth=truthText===undefined?null:Number(truthText);
if(truth!==null&&(!Number.isInteger(truth)||truth<0))throw Error("Ground truth must be a nonnegative integer");
const od=originalExercise(id),ed=candidateExercise(id);
if(!od||!ed)throw Error("Unknown exercise: "+id);
if(path==="--synthetic"&&id!=="squat")throw Error("Synthetic mode currently supports squat only");
const samples:Sample[]=path==="--synthetic"?Array.from({length:481},(_,i)=>{
 const t=i*1000/30;return {frame:makeFrame(t,{kneeFlex:t<2000?0:t>14000?0:wave(t-2000,0,90,3000)}),consensus:null,inferMs:null};
}):readSamples(path);
if(!samples.length)throw Error("No samples");
const original=new OriginalTracker(od,{placement:true,framing:originalFraming(od),side});
const candidate=new CandidateTracker(ed,{placement:true,framing:candidateFraming(ed),side});
const os=new OriginalSmoother(),cs=new CandidateSmoother(),evidence=new MovementEvidenceSession(id);
let projected=evidence.update(null),seen=0,compared=0,independent=0,disputed=0,last=-Infinity;
let originalMs=0,candidateMs=0;
const timings:number[]=[];
for(const sample of samples){
 const f=sample.frame;
 if(sample.inferMs!==null)timings.push(sample.inferMs);
 if(!f){projected=evidence.update(null);continue;}
 if(f.t<=last)throw Error("Replay timestamps must be strictly increasing");last=f.t;seen++;
 let t=performance.now();original.update(os.apply(f));originalMs+=performance.now()-t;
 t=performance.now();candidate.update(candidateFrame(f,cs.apply(f)));candidateMs+=performance.now()-t;
 projected=evidence.update(f,sample.consensus);
 if(sample.consensus?.status==="compared"){compared++;if((sample.consensus.independentAgreed??0)>0)independent++;if(sample.consensus.disagreed>0)disputed++;}
}
const o=original.snapshot(),n=candidate.snapshot();
const count=(s:typeof o)=>od.kind!=="reps"?s.holdsCompleted:od.laterality==="alternating"?Math.min(s.reps.fullLeft,s.reps.fullRight):s.reps.full;
const expected=path==="--synthetic"?4:truth;
console.log(JSON.stringify({
 exercise:id,input:path==="--synthetic"?"synthetic":"recorded",frames:samples.length,poseFrames:seen,groundTruth:expected,groundTruthType:path==="--synthetic"?"synthetic prescribed cycles":truth!==null?"human supplied":"none",
 original:{full:count(o),partial:o.reps.partial,holdCompletions:o.holdsCompleted,trackerMs:Math.round(originalMs),absoluteCountError:expected===null?null:Math.abs(count(o)-expected)},
 candidate:{full:count(n),partial:n.reps.partial,holdCompletions:n.holdsCompleted,trackerMs:Math.round(candidateMs),absoluteCountError:expected===null?null:Math.abs(count(n)-expected)},
 projectedEvidence:{cycles:id==="squat"?projected.cycles:null,clinicalRepCount:false},
 modelVerification:{comparedFrames:compared,independentFrames:independent,disputedFrames:disputed,recordedInferenceP50Ms:q(timings,.5),recordedInferenceP95Ms:q(timings,.95)},
 limitations:["Identical primary pose inputs do not test camera detection accuracy or model execution.","Synthetic cycles and projected displacement are not clinical ground truth.","Timing measures offline tracker processing, not end-to-end phone latency.","One recording cannot establish superiority."]
},null,2));
