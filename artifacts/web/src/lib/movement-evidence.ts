import { usable, type Frame, type XY } from "./regional-core.ts";
import type { Consensus } from "./multi-model.ts";

/** A deliberately independent image-plane movement signal. Research only: not ROM, clinical
 * technique classification, or the patient rep counter. All thresholds are engineering hypotheses. */
export type EvidencePhase="unsupported"|"unavailable"|"reference"|"ready"|"descending"|"returning";
export type MovementEvidence={phase:EvidencePhase;cycles:number;depth:number|null;peak:number|null;footDrift:number|null;kneeWidthRatio:number|null;trunkLean:number|null;verification:"primary"|"corroborated"|"disputed";reason:string};
const IDS=[11,12,23,24,25,26,27,28];
const mean=(a:XY,b:XY):XY=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const dist=(a:XY,b:XY,aspect:number)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const med=(v:number[])=>{const a=[...v].sort((x,y)=>x-y);return a[Math.floor(a.length/2)]!;};
type Observation={t:number;aspect:number;hip:XY;shoulder:XY;leftFoot:XY;rightFoot:XY;height:number;kneeWidthRatio:number;trunkLean:number};
function observe(f:Frame):Observation|null{
  if(!Number.isFinite(f.t)||!Number.isFinite(f.aspect)||f.aspect<=0||!IDS.every(i=>usable(f.image[i])))return null;
  const p=(i:number)=>f.image[i]!;
  const shoulder=mean(p(11),p(12)),hip=mean(p(23),p(24)),feet=mean(p(27),p(28));
  const height=feet.y-shoulder.y;
  const ankleWidth=Math.abs(p(27).x-p(28).x)*f.aspect;
  const shoulderWidth=Math.abs(p(11).x-p(12).x)*f.aspect;
  if(height<.20||ankleWidth<.025||shoulderWidth<.045||hip.y<=shoulder.y||feet.y<=hip.y)return null;
  return {t:f.t,aspect:f.aspect,hip,shoulder,leftFoot:p(27),rightFoot:p(28),height,kneeWidthRatio:Math.abs(p(25).x-p(26).x)*f.aspect/ankleWidth,trunkLean:Math.atan2((shoulder.x-hip.x)*f.aspect,hip.y-shoulder.y)*180/Math.PI};
}
type Ref={hipY:number;height:number;leftFoot:XY;rightFoot:XY};
export class MovementEvidenceSession{
  private ref:Ref|null=null;
  private samples:Observation[]=[];
  private last:Observation|null=null;
  private cycleStart:number|null=null;
  private peak=0;
  private cycles=0;
  private prevDepth:number|null=null;
  readonly exercise:string;
  constructor(exercise:string){this.exercise=exercise;}
  private discontinuity(){this.ref=null;this.samples=[];this.last=null;this.cycleStart=null;this.prevDepth=null;this.peak=0;}
  reset(){this.discontinuity();this.cycles=0;}
  update(f:Frame|null,c:Consensus|null=null):MovementEvidence{
    const blank=(phase:EvidencePhase,reason:string,verification:MovementEvidence["verification"]="primary"):MovementEvidence=>({phase,reason,cycles:this.cycles,depth:null,peak:null,footDrift:null,kneeWidthRatio:null,trunkLean:null,verification});
    if(this.exercise!=="squat")return blank("unsupported","No independent projected profile for this exercise");
    const o=f?observe(f):null;
    if(!f||!o){this.discontinuity();return blank("unavailable","Required joints not observable");}
    const matched=c?.t===f.t&&c.status==="compared"?c:null;
    // Disagreement is research metadata, never a discontinuity of valid primary motion.
    const disputed=matched?.points.some(p=>IDS.includes(p.id)&&p.state==="disagreed");
    const verification=disputed?"disputed":matched&&IDS.every(id=>matched.points.some(p=>p.id===id&&p.state==="agreed"&&p.independent===true))?"corroborated":"primary";
    if(this.last&&(o.t<=this.last.t||o.t-this.last.t>300||Math.abs(o.aspect-this.last.aspect)>.01))this.discontinuity();
    this.last=o;
    if(!this.ref){
      const first=this.samples[0];
      // Reference must be steady; use a full second of actual observations, not a wall-clock timer.
      if(first&&(dist(o.hip,first.hip,o.aspect)>first.height*.025||dist(o.leftFoot,first.leftFoot,o.aspect)>first.height*.02||dist(o.rightFoot,first.rightFoot,o.aspect)>first.height*.02||Math.abs(o.height-first.height)>first.height*.025))this.samples=[];
      this.samples.push(o);if(this.samples.length>120)this.samples.shift();
      if(this.samples.length<8||o.t-this.samples[0]!.t<1000)return blank("reference","Hold a comfortable starting position",verification);
      this.ref={hipY:med(this.samples.map(x=>x.hip.y)),height:med(this.samples.map(x=>x.height)),leftFoot:mean(this.samples[0]!.leftFoot,o.leftFoot),rightFoot:mean(this.samples[0]!.rightFoot,o.rightFoot)};
      this.samples=[];
    }
    const r=this.ref;
    const drift=Math.max(dist(o.leftFoot,r.leftFoot,o.aspect),dist(o.rightFoot,r.rightFoot,o.aspect))/r.height;
    if(drift>.07){this.discontinuity();return blank("reference","Foot position changed; reacquire reference",verification);}
    const depth=(o.hip.y-r.hipY)/r.height;
    // A projected displacement cycle is not a validated full squat. Never label it as one.
    let phase:EvidencePhase="ready";
    if(this.cycleStart===null&&depth>=.055&&this.prevDepth!==null&&this.prevDepth<.055){this.cycleStart=o.t;this.peak=depth;}
    if(this.cycleStart!==null){
      this.peak=Math.max(this.peak,depth);
      phase=depth<(this.prevDepth??depth)-.002?"returning":"descending";
      const elapsed=o.t-this.cycleStart;
      if(depth<=.025){
        if(this.peak>=.12&&elapsed>=650&&elapsed<=12000)this.cycles++;
        this.cycleStart=null;phase="ready";
      }else if(elapsed>12000){this.discontinuity();return blank("reference","Incomplete projected cycle",verification);}
    }
    this.prevDepth=depth;
    return {phase,cycles:this.cycles,depth,peak:this.peak,footDrift:drift,kneeWidthRatio:o.kneeWidthRatio,trunkLean:o.trunkLean,verification,reason:"Projected movement evidence; not clinical scoring"};
  }
}
