import {associate,contextCrop,currentRefinement,linksFor,refinedAngle,type BodyRegion,type Refinement} from './regional-refinement.ts';
import type {Frame,Crop} from './regional-core.ts';
import type {BodyRequest,BodyReply} from './regional-body.worker.ts';
/** Research-only, bounded extra inference, no camera or database ownership. */
export class RegionalBody {
  private worker:Worker|null=null;private ready=false;private dead=false;private next=0;private seq=0;
  private timer:number|null=null;private pending:{id:number;f:Frame;crop:Crop}|null=null;private result:Refinement|null=null;
  status='Regional body loading';
  constructor(readonly region:BodyRegion){try{this.worker=new Worker(new URL('./regional-body.worker.ts',import.meta.url));
    this.worker.onmessage=({data:m}:MessageEvent<BodyReply>)=>this.receive(m);this.worker.onerror=()=>this.stop('Regional worker unavailable');
    this.worker.postMessage({type:'init',base:location.origin} satisfies BodyRequest);this.arm(20000);
  }catch{this.stop('Regional worker unavailable');}}
  private clear(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null;}
  private arm(ms:number){this.clear();this.timer=window.setTimeout(()=>this.stop('Regional worker timed out'),ms);}
  private receive(m:BodyReply){if(this.dead)return;if(m.type==='error'){this.stop('Regional worker unavailable');return;}
    if(m.type==='ready'){this.clear();this.ready=true;this.status='Regional body ready';return;}
    const p=this.pending;if(!p||p.id!==m.id)return;this.clear();this.pending=null;
    this.result=m.points?associate(p.f,p.crop,this.region,m.points):null;
    this.status=this.result?`Crop inference ${Math.round(m.inferMs)} ms`:'Crop estimate rejected';
  }
  due(t:number){return this.ready&&!this.dead&&!this.pending&&t>=this.next&&typeof OffscreenCanvas!=='undefined';}
  publish(f:Frame|null,source:HTMLCanvasElement|null){
    if(!f){this.invalidate();return;}
    if(!source||!this.due(f.t)||!this.worker)return;
    this.next=f.t+400; // max 2.5 Hz, no queue
    const crop=contextCrop(f,this.region);if(!crop){this.status='No useful context crop';return;}
    let bitmap:ImageBitmap|null=null;try{
      const sw=crop.width*source.width,sh=crop.height*source.height;if(Math.min(sw,sh)<96){this.status='Crop resolution too low';return;}
      const scale=Math.min(1,512/Math.max(sw,sh));const c=new OffscreenCanvas(Math.max(1,Math.round(sw*scale)),Math.max(1,Math.round(sh*scale)));
      const ctx=c.getContext('2d');if(!ctx)throw Error('No canvas');ctx.drawImage(source,crop.x*source.width,crop.y*source.height,sw,sh,0,0,c.width,c.height);
      bitmap=c.transferToImageBitmap();const id=++this.seq;
      this.pending={id,f,crop};this.worker.postMessage({type:'frame',id,image:bitmap} satisfies BodyRequest,[bitmap]);bitmap=null;this.arm(3000);
    }catch{bitmap?.close();this.stop('Regional capture failed');}
  }
  invalidate(){this.result=null;/* Keep an in-flight request owned until reply or timeout; invalidate its source. */if(this.pending)this.pending.f={...this.pending.f,t:NaN};}
  stop(status='Stopped'){this.clear();this.worker?.terminate();this.worker=null;this.dead=true;this.ready=false;this.pending=null;this.result=null;this.status=status;}
  draw(ctx:CanvasRenderingContext2D,f:Frame,at:(p:{x:number;y:number})=>{x:number;y:number},w:number){
    const pts=currentRefinement(this.result,f);ctx.save();try{ctx.strokeStyle='#ff81da';ctx.fillStyle='#ff81da';ctx.lineWidth=Math.max(2,w/250);
      for(const [a,b] of linksFor(this.region)){const p=pts.find(q=>q.id===a),q=pts.find(q=>q.id===b);if(!p||!q)continue;const u=at(p.point),v=at(q.point);ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.stroke();}
      for(const p of pts){const q=at(p.point);ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2,w/260),0,2*Math.PI);ctx.fill();}
    }finally{ctx.restore();}
    const angle=this.region==='legs'?refinedAngle(pts,f.aspect,23,25,27):this.region==='arms'?refinedAngle(pts,f.aspect,11,13,15):null;
    return `${this.status} | matched ${pts.length}${angle===null?'':` | projected L ${Math.round(angle)} deg`}`;
  }
}
