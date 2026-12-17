/** Independent diagnostic. Requires only a frontal nose, ears and shoulders.
 * Angles are relative estimates, never dosing targets or clinical ROM. */
type P = {x:number;y:number;z:number;visibility?:number;presence?:number};
type Frame = {t:number;aspect:number;image:P[];world:P[];suspect?:number[];reacquired?:boolean};
type Reading = {yaw:number;tilt:number;turn:number;slope:number};
const rad=180/Math.PI;
const ids=[0,7,8,11,12];
function read(f:Frame):Reading|null{
  for(const i of ids){
    const p=f.image[i],q=f.world[i];
    if(!p || !q || f.suspect?.includes(i) || !(p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1) ||
      ![q.x,q.y,q.z].every(Number.isFinite) ||
      ![p.visibility??0,q.visibility??1,p.presence??1,q.presence??1].every(n=>n>=.6 && n<=1))return null;
  }
  const yaw=(i:number)=>{
    const a=f.world[i]!,b=f.world[i+1]!;
    return Math.hypot(a.x-b.x,a.z-b.z)<.04?NaN:Math.atan2(a.z-b.z,a.x-b.x)*rad;
  };
  const tilt=(i:number)=>{
    const a=f.image[i]!,b=f.image[i+1]!;
    const width=(a.x-b.x)*f.aspect;
    return width<.02?NaN:Math.atan2(a.y-b.y,width)*rad;
  };
  const turn=yaw(11),slope=tilt(11);
  const out={yaw:yaw(7)-turn,tilt:tilt(7)-slope,turn,slope};
  if(!Object.values(out).every(Number.isFinite) || Math.abs(turn)>30 || Math.abs(slope)>15 ||
      Math.abs(out.yaw)>80 || Math.abs(out.tilt)>55)return null;
  return out;
}
type Kind='neck-rotation'|'neck-side-bend';
type Motion={pattern:Kind;side:'left'|'right';startMs:number;peak:number;peakAt:number;
  samples:number;first:number;last:number;prev:number;prevAt:number;confirmed:boolean};
export class HeadPattern {
  private base:Reading|null=null;
  private start=0;
  private n=0;
  private last:number|null=null;
  private neutral:number|null=null;
  private active:Motion|null=null;
  private aspect=0;
  reset(){
    this.base=this.active=this.last=this.neutral=null;
    this.n=0;
  }
  update(f:Frame|null){
    if(!f || f.reacquired || !Number.isFinite(f.t) || !Number.isFinite(f.aspect) || f.aspect<=0 ||
      (this.last!==null && (f.t<=this.last || f.t-this.last>200 || Math.abs(f.aspect-this.aspect)>.01))){
      this.reset();return null;
    }
    const r=read(f);
    if(!r){this.reset();return null;}
    this.last=f.t;this.aspect=f.aspect;
    if(!this.base){
      if(Math.abs(r.yaw)>14 || Math.abs(r.tilt)>10)return null;
      this.start=f.t;this.base=r;this.n=1;
      return null;
    }
    const b=this.base;
    const yaw=r.yaw-b.yaw,tilt=r.tilt-b.tilt;
    if(this.neutral===null){
      if(Math.max(Math.abs(yaw),Math.abs(tilt),Math.abs(r.turn-b.turn),Math.abs(r.slope-b.slope))>5){
        this.reset();return null;
      }
      this.n++;
      for(const key of ['yaw','tilt','turn','slope'] as const)b[key]+=(r[key]-b[key])/this.n;
      if(this.n>=5 && f.t-this.start>=400)this.neutral=f.t;
      return null;
    }
    if(Math.abs(r.turn-b.turn)>12 || Math.abs(r.slope-b.slope)>8 || f.t-this.neutral>10000){
      this.reset();return null;
    }
    const m=this.active;
    if(Math.abs(yaw)<8 && Math.abs(tilt)<6){
      this.active=null;this.neutral=f.t;
      if(!m || !m.confirmed || !m.peak || f.t-m.startMs<550)return null;
      return {pattern:m.pattern,side:m.side,startMs:m.startMs,endMs:f.t,degrees:Math.round(m.peak),
        outboundMs:m.peakAt-m.startMs,returnMs:f.t-m.peakAt,visibilityGapMs:0};
    }
    const rotating=Math.abs(yaw)>=20,bending=Math.abs(tilt)>=15;
    if((rotating && Math.abs(tilt)>12)||(bending && Math.abs(yaw)>15)){
      this.reset();return null;
    }
    if(!rotating && !bending)return null;
    const pattern=rotating?'neck-rotation':'neck-side-bend';
    const signed=rotating?yaw:tilt,side=signed>0?'left':'right',v=Math.abs(signed);
    if(!m){
      this.active={pattern,side,startMs:this.neutral,peak:0,peakAt:0,first:f.t,last:f.t,
        prev:v,prevAt:f.t,samples:1,confirmed:false};
      return null;
    }
    if(m.pattern!==pattern || m.side!==side){this.reset();return null;}
    if(f.t-m.last>200){m.first=f.t;m.samples=0;}
    else if(Math.abs(v-m.prev)<=10 && Math.max(v,m.prev)>m.peak){
      m.peak=Math.max(v,m.prev);m.peakAt=v>m.prev?f.t:m.prevAt;
    }
    m.prev=v;m.prevAt=m.last=f.t;
    if(++m.samples>=3 && f.t-m.first>=150)m.confirmed=true;
    return null;
  }
}
