/** Research-only phase tracking over continuous, primary-derived relative signals.
 * Specialist evidence annotates a cycle; it never drives or vetoes its count. */
export type Verification="primary"|"corroborated"|"disputed";
export type CyclePhase="unavailable"|"reference"|"ready"|"initiating"|"outbound"|"turnaround"|"returning"|"settling";
export type CycleSample={t:number;aspect:number;value:number|null;verification:Verification;compensation:boolean|null};
export type CycleConfig={enter:number;peak:number;exit:number;direction:"positive"|"both"};
export type CompletedCycle={direction:1|-1;start:number;end:number;peak:number;observations:number;corroborated:number;disputed:number;compensationObserved:boolean;clinicalValidated:false};
export type CycleSnapshot={phase:CyclePhase;total:number;positive:number;negative:number;direction:1|-1|null;excursion:number|null;peak:number|null;lastCycle:CompletedCycle|null;clinicalValidated:false};
export const SQUAT_CYCLE:CycleConfig={enter:.055,peak:.12,exit:.025,direction:"positive"};
export const ANGLE_CYCLE:CycleConfig={enter:5,peak:12,exit:3,direction:"both"};
const ONSET_MS=100,PEAK_MS=60,NEUTRAL_MS=120,MIN_MS=650,MAX_MS=12000,MAX_GAP=250;
type Active={start:number;direction:1|-1;peak:number;peakStart:number|null;peakConfirmed:boolean;confirmed:boolean;settle:number|null;observations:number;corroborated:number;disputed:number;compensationObserved:boolean};
export class MotionCycle {
 private last:{t:number;aspect:number;magnitude:number}|null=null;
 private neutral:number|null=null;
 private armed=false;
 private active:Active|null=null;
 private positive=0;private negative=0;
 private completed:CompletedCycle|null=null;
 private readonly cfg:CycleConfig;
 constructor(cfg:CycleConfig){
  if(![cfg.exit,cfg.enter,cfg.peak].every(Number.isFinite)||cfg.exit<0||cfg.exit>=cfg.enter||cfg.enter>=cfg.peak)throw Error("Invalid cycle thresholds");
  this.cfg=cfg;
 }
 private interrupt(){this.last=null;this.neutral=null;this.armed=false;this.active=null;}
 reset(){this.interrupt();this.positive=0;this.negative=0;this.completed=null;}
 private snapshot(phase:CyclePhase,value:number|null):CycleSnapshot{
  return {phase,total:this.positive+this.negative,positive:this.positive,negative:this.negative,direction:this.active?.direction??null,excursion:value,peak:this.active?.peak??null,lastCycle:this.completed,clinicalValidated:false};
 }
 update(s:CycleSample|null):CycleSnapshot{
  if(!s||s.value===null||![s.t,s.aspect,s.value].every(Number.isFinite)||s.aspect<=0){this.interrupt();return this.snapshot("unavailable",null);}
  if(this.last&&(s.t<=this.last.t||s.t-this.last.t>MAX_GAP||Math.abs(s.aspect-this.last.aspect)>.01))this.interrupt();
  const magnitude=Math.abs(s.value),prev=this.last?.magnitude??magnitude;
  this.last={t:s.t,aspect:s.aspect,magnitude};
  const neutral=magnitude<=this.cfg.exit;
  if(!this.active){
   if(neutral){this.neutral??=s.t;if(s.t-this.neutral>=NEUTRAL_MS)this.armed=true;return this.snapshot(this.armed?"ready":"reference",s.value);}
   this.neutral=null;
   if(!this.armed)return this.snapshot("reference",s.value);
   if(magnitude<this.cfg.enter)return this.snapshot("ready",s.value);
   if(this.cfg.direction==="positive"&&s.value<0){this.armed=false;return this.snapshot("reference",s.value);}
   this.armed=false;
   this.active={start:s.t,direction:s.value>0?1:-1,peak:magnitude,peakStart:null,peakConfirmed:false,confirmed:false,settle:null,observations:0,corroborated:0,disputed:0,compensationObserved:false};
  }
  const a=this.active;
  const elapsed=s.t-a.start;
  // Never bridge a missed neutral position or count a timed-out excursion.
  if(elapsed>MAX_MS||(!neutral&&s.value*a.direction<0)){this.interrupt();return this.snapshot("reference",s.value);}
  a.observations++;
  if(s.verification==="corroborated")a.corroborated++;
  if(s.verification==="disputed")a.disputed++;
  if(s.compensation===true)a.compensationObserved=true;
  a.peak=Math.max(a.peak,magnitude);
  if(magnitude>=this.cfg.peak){a.peakStart??=s.t;if(s.t-a.peakStart>=PEAK_MS)a.peakConfirmed=true;}
  else a.peakStart=null;
  if(!a.confirmed){
   if(magnitude<this.cfg.enter){this.active=null;this.neutral=neutral?s.t:null;return this.snapshot("reference",s.value);}
   if(elapsed<ONSET_MS)return this.snapshot("initiating",s.value);
   a.confirmed=true;
  }
  if(neutral){
   a.settle??=s.t;
   if(s.t-a.settle<NEUTRAL_MS)return this.snapshot("settling",s.value);
   if(a.peakConfirmed&&elapsed>=MIN_MS){
    this.completed={direction:a.direction,start:a.start,end:s.t,peak:a.peak,observations:a.observations,corroborated:a.corroborated,disputed:a.disputed,compensationObserved:a.compensationObserved,clinicalValidated:false};
    if(a.direction===1)this.positive++;else this.negative++;
   }
   this.active=null;this.neutral=s.t;this.armed=true;return this.snapshot("ready",s.value);
  }
  a.settle=null;
  const tolerance=(this.cfg.enter-this.cfg.exit)*.12;
  const phase=magnitude<prev-tolerance?"returning":magnitude>prev+tolerance?"outbound":magnitude>=a.peak-tolerance?"turnaround":"outbound";
  return this.snapshot(phase,s.value);
 }
}
