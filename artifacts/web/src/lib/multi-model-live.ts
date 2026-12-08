import type { Frame, XY } from "./regional-core.ts";
import { compareModels, type Consensus, type ModelSample } from "./multi-model.ts";
import type { Request, Reply } from "./multi-model.worker.ts";

/** One bounded, optional research worker. Never alters the patient tracker. */
export class MultiModelLive {
  private worker:Worker|null=null;
  private ready=false;
  private pending:{id:number;source:Frame;invalid:boolean}|null=null;
  private sample:ModelSample|null=null;
  private timer:number|null=null;
  private seq=0;
  private next=0;
  private output:Consensus|null=null;
  status="Secondary model loading";
  constructor(){
    try{
      this.worker=new Worker(new URL("./multi-model.worker.ts",import.meta.url),{type:"module"});
      this.worker.onmessage=({data:m}:MessageEvent<Reply>)=>this.receive(m);
      this.worker.onerror=()=>this.stop("Secondary model unavailable");
      this.worker.postMessage({type:"init",base:location.origin} satisfies Request);
      this.arm(20000);
    }catch{this.stop("Secondary model unavailable");}
  }
  private clear(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null;}
  private arm(ms:number){this.clear();this.timer=window.setTimeout(()=>this.stop("Secondary model timeout"),ms);}
  private receive(m:Reply){
    if(!this.worker)return;
    if(m.type==="error"){this.stop("Secondary model unavailable");return;}
    if(m.type==="ready"){this.clear();this.ready=true;this.status="Secondary model ready";return;}
    const p=this.pending;if(!p||p.id!==m.id)return;
    this.clear();this.pending=null;
    this.sample=p.invalid?null:{source:p.source,candidates:m.candidates};
    this.status="Lite "+Math.round(m.inferMs)+" ms";
  }
  due(t:number){return this.ready&&!!this.worker&&!this.pending&&Number.isFinite(t)&&t>=this.next&&typeof OffscreenCanvas!=="undefined";}
  publish(f:Frame|null,source:HTMLCanvasElement|null){
    if(!f){this.sample=null;this.output=null;if(this.pending)this.pending.invalid=true;return;}
    this.output=compareModels(f,this.sample);
    if(!source||!this.due(f.t)||!this.worker)return;
    this.next=f.t+800; // at most 1.25 Hz; never queue or compete for the same specialist capture
    let bitmap:ImageBitmap|null=null;
    try{
      if(source.width<96||source.height<96)return;
      const scale=Math.min(1,512/Math.max(source.width,source.height));
      const c=new OffscreenCanvas(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
      const ctx=c.getContext("2d");if(!ctx)throw Error("No canvas");
      ctx.drawImage(source,0,0,c.width,c.height);
      bitmap=c.transferToImageBitmap();
      const id=++this.seq;this.pending={id,source:f,invalid:false};
      this.worker.postMessage({type:"frame",id,image:bitmap} satisfies Request,[bitmap]);bitmap=null;this.arm(3000);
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
    return this.status+" | consensus "+o.agreed+"/"+o.compared+" | disagree "+o.disagreed+" | "+o.status;
  }
  stop(status="Stopped"){this.clear();this.worker?.terminate();this.worker=null;this.ready=false;this.pending=null;this.sample=null;this.output=null;this.status=status;}
}
