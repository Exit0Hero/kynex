import type { Frame, XY } from "./regional-core.ts";
import { compareModels, arbitrateModels, type Consensus, type ModelSample } from "./multi-model.ts";
import type { Request, Reply } from "./multi-model.worker.ts";
import { SecondarySchedule, type SecondaryKind } from "./movenet-adapter.ts";

/** One bounded, optional research worker. Never alters the patient tracker. */
export class MultiModelLive {
  private worker:Worker|null=null;
  private ready=false;
  private available:SecondaryKind[]=[];
  private schedule=new SecondarySchedule();
  private pending:{id:number;source:Frame;kind:SecondaryKind;invalid:boolean}|null=null;
  private samples=new Map<SecondaryKind,ModelSample>();
  private timer:number|null=null;
  private seq=0;
  private next=0;
  private nextPair=0;
  private lastLatency=0;
  private output:Consensus|null=null;
  status="Secondary model loading";
  constructor(){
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
    if(m.type==="ready"){this.clear();this.available=m.available;this.ready=this.available.length>0;this.status="Ready: "+this.available.join(", ");return;}
    const p=this.pending;
    if(m.type==="error"){
      if(m.id===undefined){this.stop("Secondary model unavailable");return;}
      if(!p||p.id!==m.id||p.kind!==m.kind)return;
      this.clear();this.pending=null;this.available=this.available.filter(k=>k!==p.kind);
      this.samples.delete(p.kind);this.output=null;
      if(!this.available.length){this.stop("Secondary models unavailable");return;}
      this.status=p.kind+" unavailable; fallback "+this.available.join(", ");return;
    }
    if(!p||p.id!==m.id||p.kind!==m.kind)return;
    this.clear();this.pending=null;
    if(m.companionError){this.available=this.available.filter(k=>k!=="lite");this.samples.delete("lite");}
    if(p.invalid){this.samples.delete(m.kind);if(m.companion)this.samples.delete("lite");}
    else {
      const sample={source:p.source,candidates:m.candidates};this.samples.set(m.kind,sample);
      if(m.companion)this.samples.set(m.companion.kind,{source:p.source,candidates:m.companion.candidates});
      // Evaluate the identical source image even if the result arrived too late for live correction.
      const sourceComparison=compareModels(p.source,sample);
      if(sourceComparison.status==="compared")this.schedule.observe(m.kind,sourceComparison.compared,sourceComparison.disagreed);
    }
    // Long inference is evidence to reduce the secondary workload, not to lower tracking thresholds.
    this.lastLatency=m.inferMs;
    if(m.inferMs>200)this.next=Math.max(this.next,p.source.t+1600);
    this.status=m.kind+(m.companion?"+lite":"")+" "+Math.round(m.inferMs)+" ms";
  }
  busy(){return this.pending!==null;}
  due(t:number){return this.ready&&!!this.worker&&!this.pending&&Number.isFinite(t)&&t>=this.next&&typeof OffscreenCanvas!=="undefined";}
  publish(f:Frame|null,source:HTMLCanvasElement|null){
    if(!f){this.samples.clear();this.output=null;if(this.pending)this.pending.invalid=true;return;}
    for(const [k,v] of this.samples)if(f.t-v.source.t>250||f.t<v.source.t)this.samples.delete(k);
    this.output=arbitrateModels(f,[...this.samples].map(([kind,sample])=>({kind,sample})));
    if(!source||!this.due(f.t)||!this.worker)return;
    const kind=this.schedule.choose(this.available,f.t);if(!kind)return;
    const corroborate=kind!=="lite"&&this.available.includes("lite")&&f.t>=this.nextPair&&this.lastLatency<=200;
    if(corroborate)this.nextPair=f.t+4000;
    this.next=f.t+800; // at most 1.25 Hz; one in-flight capture, no queue
    let bitmap:ImageBitmap|null=null;
    try{
      if(source.width<96||source.height<96)return;
      const scale=Math.min(1,512/Math.max(source.width,source.height));
      const c=new OffscreenCanvas(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
      const ctx=c.getContext("2d");if(!ctx)throw Error("No canvas");
      ctx.drawImage(source,0,0,c.width,c.height);
      bitmap=c.transferToImageBitmap();
      const id=++this.seq;this.pending={id,source:f,kind,invalid:false};
      this.worker.postMessage({type:"frame",id,image:bitmap,kind,corroborate} satisfies Request,[bitmap]);bitmap=null;this.arm(kind==="lite"?3000:15000);
    }catch{bitmap?.close();this.stop("Secondary capture unavailable");}
  }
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
  stop(status="Stopped"){this.clear();this.worker?.terminate();this.worker=null;this.ready=false;this.available=[];this.schedule.reset();this.pending=null;this.samples.clear();this.output=null;this.status=status;}
}
