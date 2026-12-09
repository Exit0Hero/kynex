import type { Frame, XY } from "./regional-core.ts";
import { compareModels, arbitrateModels, type Consensus, type ModelSample } from "./multi-model.ts";
import type { Request, Reply } from "./multi-model.worker.ts";
import {subjectCrop,WHOLEBODY_REGIONS} from "./rtm-adapter.ts";
import {handRelevant,handTarget,handEvidence,wholebodyEvidence,type Side} from "./distal-anatomy.ts";
import {diagEvent} from "./camera-diag.ts";
import type {DistalSample} from "./anatomical-state.ts";
import { SecondarySchedule, isRTM, type SecondaryKind } from "./movenet-adapter.ts";

/** One bounded, optional research worker. Never alters the patient tracker. */
export class MultiModelLive {
  private worker:Worker|null=null;
  private ready=false;
  private available:SecondaryKind[]=[];
  private schedule=new SecondarySchedule();
  private pending:{id:number;source:Frame;kind:SecondaryKind;invalid:boolean;side?:Side}|null=null;
  private samples=new Map<SecondaryKind,ModelSample>();
  private distal:DistalSample[]=[];
  private previous:Frame|null=null;
  private timer:number|null=null;
  private seq=0;
  private next=0;
  private output:Consensus|null=null;
  private started=false;
  private loading=false;
  private exercise:string;
  private nextSide:Side="left";
  constructor(exercise=""){this.exercise=exercise;}
  status="Secondary models standby";
  canStart(){return !this.started;}
  start(){
    if(this.started)return;
    this.started=true;this.loading=true;this.status="Secondary model loading";
    try{
      this.worker=new Worker(new URL("./multi-model.worker.ts",import.meta.url));
      this.worker.onmessage=({data:m}:MessageEvent<Reply>)=>this.receive(m);
      this.worker.onerror=()=>this.stop("Secondary model unavailable");
      this.worker.postMessage({type:"init",base:location.origin} satisfies Request);
      this.arm(30000);
    }catch{this.stop("Secondary model unavailable");}
  }
  private clear(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null;}
  private arm(ms:number){this.clear();this.timer=window.setTimeout(()=>this.stop("Secondary model timeout"),ms);}
  private receive(m:Reply){
    if(!this.worker)return;
    if(m.type==="ready"){this.loading=false;this.clear();this.available=m.available;this.ready=this.available.length>0;this.status="Ready: "+this.available.join(", ");return;}
    const p=this.pending;
    if(m.type==="error"){
      if(m.id===undefined){this.stop("Secondary model unavailable");return;}
      if(!p||p.id!==m.id||p.kind!==m.kind)return;
      this.clear();this.pending=null;this.available=this.available.filter(k=>k!==p.kind);
      this.samples.delete(p.kind);this.output=null;
      this.distal=this.distal.filter(s=>s.evidence.source!==p.kind);
      if(!this.available.length){this.stop("Secondary models unavailable");return;}
      this.status=p.kind+" unavailable; fallback "+this.available.join(", ");return;
    }
    if(!p||p.id!==m.id||p.kind!==m.kind)return;
    this.clear();this.pending=null;
    if(p.invalid){this.samples.delete(m.kind); }
    else {
      const sample={source:p.source,candidates:m.candidates};if(!isRTM(m.kind)&&m.kind!=="hand")this.samples.set(m.kind,sample); // RTM is research-only until response calibration and phone validation
      // Evaluate the identical source image even if the result arrived too late for live correction.
      const sourceComparison=compareModels(p.source,sample);
      if(m.kind!=="hand"&&sourceComparison.status==="compared")this.schedule.observe(m.kind,sourceComparison.compared,sourceComparison.disagreed);
    }
    // Long inference is evidence to reduce the secondary workload, not to lower tracking thresholds.
    if(m.inferMs>200)this.next=Math.max(this.next,p.source.t+1600);
    this.status=m.kind+" "+Math.round(m.inferMs)+" ms";
    if(m.kind==="hand"&&!p.invalid&&p.side){
      const e=m.hand?handEvidence(p.source,p.side,m.hand):null;
      this.status+=e?" | "+p.side+" hand associated":" | hand not reliably observed";
      this.distal=this.distal.filter(s=>s.evidence.source!=="hand"||s.evidence.side!==p.side);
      if(e){this.distal.push({source:p.source,evidence:e});diagEvent("distal-evidence",e);}
    }
    if(m.kind==="rtmw")this.distal=this.distal.filter(s=>s.evidence.source!=="rtmw");
    if(m.wholebody&&!p.invalid){
      const match=compareModels(p.source,{source:p.source,candidates:m.candidates});
      if(match.status==="compared"&&match.compared>=4&&match.disagreed===0){
        const visible=m.wholebody.filter(q=>q&&q.response>=.6).length;
        this.status+=" | research "+visible+"/"+m.wholebody.length+" landmarks";
        if(m.kind==="rtmw"){
          this.status+=" | hands "+m.wholebody.slice(WHOLEBODY_REGIONS.leftHand[0]).filter(q=>q&&q.response>=.6).length+"/42";
          for(const e of wholebodyEvidence(p.source,m.wholebody)){this.distal.push({source:p.source,evidence:e});diagEvent("distal-evidence",e);}
        }
      }else this.status+=" | subject/geometry check rejected";
    }
  }
  busy(){return this.loading||this.pending!==null;}
  due(t:number){return this.ready&&!!this.worker&&!this.pending&&Number.isFinite(t)&&t>=this.next&&typeof OffscreenCanvas!=="undefined";}
  publish(f:Frame|null,source:HTMLCanvasElement|null){
    const discontinuity=!f||!!this.previous&&(f.t<=this.previous.t||f.t-this.previous.t>250||Math.abs(f.aspect-this.previous.aspect)>.01);
    if(discontinuity){this.schedule.clearEvidence();this.samples.clear();this.distal=[];this.output=null;if(this.pending)this.pending.invalid=true;}
    this.previous=f;
    if(!f)return;
    this.distal=this.distal.filter(s=>f.t>=s.source.t&&f.t-s.source.t<=180);
    for(const [k,v] of this.samples)if(f.t-v.source.t>250||f.t<v.source.t)this.samples.delete(k);
    this.output=arbitrateModels(f,[...this.samples].map(([kind,sample])=>({kind,sample})));
    if(!source||!this.due(f.t)||!this.worker)return;
    const target=handRelevant(this.exercise)&&this.available.includes("hand")?
      handTarget(f,this.nextSide)??handTarget(f,this.nextSide==="left"?"right":"left"):null;
    const kind=this.schedule.choose(this.available.filter(k=>k!=="hand"||!!target),f.t);if(!kind)return;
    this.next=f.t+800; // at most 1.25 Hz; one in-flight capture, no queue
    let bitmap:ImageBitmap|null=null;
    try{
      if(source.width<96||source.height<96)return;
      const roi=isRTM(kind)?subjectCrop(f):kind==="hand"?target?.crop:undefined;
      if((isRTM(kind)||kind==="hand")&&!roi)return;
      const scale=Math.min(1,512/Math.max(source.width,source.height));
      const handROI=kind==="hand"?roi:undefined;
      if(handROI&&Math.min(handROI.width*source.width,handROI.height*source.height)<96)return;
      const c=handROI?new OffscreenCanvas(256,256):new OffscreenCanvas(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
      const ctx=c.getContext("2d");if(!ctx)throw Error("No canvas");
      if(handROI)ctx.drawImage(source,handROI.x*source.width,handROI.y*source.height,handROI.width*source.width,handROI.height*source.height,0,0,c.width,c.height);
      else ctx.drawImage(source,0,0,c.width,c.height);
      bitmap=c.transferToImageBitmap();
      const id=++this.seq;this.pending={id,source:f,kind,invalid:false,...(kind==="hand"&&target?{side:target.side}:{})};
      if(kind==="hand"&&target)this.nextSide=target.side==="left"?"right":"left";
      this.worker.postMessage({type:"frame",id,image:bitmap,kind,...(roi?{roi}:{})} satisfies Request,[bitmap]);bitmap=null;this.arm(kind==="lite"?3000:isRTM(kind)?30000:15000);
    }catch{bitmap?.close();this.stop("Secondary capture unavailable");}
  }
  distalSamples():readonly DistalSample[]{return this.distal;}
  consensus(t:number):Consensus|null{return this.output?.t===t?this.output:null;}
  draw(ctx:CanvasRenderingContext2D,f:Frame,at:(p:XY)=>XY,w:number):string{
    const o=this.output;if(!o||o.t!==f.t)return this.status;
    ctx.save();
    try{for(const p of o.points){if(p.state==="primary-only")continue;const q=at(p.point);
      ctx.strokeStyle=p.state==="agreed"?"#76f5bd":"#ff9c53";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(q.x,q.y,Math.max(4,w/180),0,2*Math.PI);ctx.stroke();}}
    finally{ctx.restore();}
    return this.status+" | consensus "+o.agreed+"/"+o.compared+" | independent "+(o.independentAgreed??0)+" | disagree "+o.disagreed+" | "+o.status;
  }
  stop(status="Stopped"){this.started=true;this.loading=false;this.clear();this.worker?.terminate();this.worker=null;this.ready=false;this.available=[];this.schedule.reset();this.pending=null;this.samples.clear();this.distal=[];this.previous=null;this.output=null;this.status=status;}
}
