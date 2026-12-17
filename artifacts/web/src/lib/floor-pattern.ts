/** Diagnostic only. A side view and both visible chains are required to separate
 * a planted bridge from a unilateral straight-leg raise. No inferred floor points. */
type P={x:number;y:number;z:number;visibility?:number;presence?:number};
type Frame={t:number;aspect:number;image:P[];world:P[];suspect?:number[];reacquired?:boolean};
type Pattern='glute-bridge'|'straight-leg-raise';
type Side='left'|'right'|'both';
function joint(a:P,b:P,c:P){
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z;
  const u=c.x-b.x,v=c.y-b.y,w=c.z-b.z;
  const size=Math.hypot(x,y,z)*Math.hypot(u,v,w);
  if(size<.01)return NaN;
  return Math.acos(Math.min(1,Math.max(-1,(x*u+y*v+z*w)/size)))*180/Math.PI;
}
function read(f:Frame){
  const im=f.image,w=f.world;
  const sh=im[11],hp=im[23];
  if(!sh || !hp || Math.abs(sh.x-hp.x)*f.aspect<.075 ||
    Math.abs(sh.y-hp.y)>Math.abs(sh.x-hp.x)*f.aspect)return null;
  for(const i of [11,12,23,24,25,26,27,28]){
    const p=im[i],q=w[i];
    if(!p || !q || f.suspect?.includes(i) || !(p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1) ||
      ![q.x,q.y,q.z].every(Number.isFinite) ||
      ![p.visibility??0,p.presence??1,q.visibility??1,q.presence??1].every(x=>x>=.6 && x<=1))return null;
  }
  for(const i of [11,23]){
    const a=w[i]!,b=w[i+1]!;
    if(Math.abs(a.z-b.z)<Math.max(.04,Math.abs(a.x-b.x)))return null;
  }
  const legs=[0,1].map(i=>{
    const s=w[11+i]!,h=w[23+i]!,k=w[25+i]!,a=w[27+i]!;
    return {hip:joint(s,h,k),knee:joint(h,k,a),foot:im[27+i]!.y,
      bent:im[25+i]!.y<Math.min(im[23+i]!.y,im[27+i]!.y)-.045};
  });
  if(legs.some(l=>!Number.isFinite(l.hip+l.knee)))return null;
  return {legs,hip:(hp.y+im[24]!.y)/2,shoulder:(sh.y+im[12]!.y)/2,
    scale:Math.abs(sh.x-hp.x)*f.aspect,direction:Math.sign(sh.x-hp.x)};
}
type Sample=NonNullable<ReturnType<typeof read>>;
type Cycle={pattern:Pattern;side:Side;startMs:number;peak:number;peakAt:number;prev:number;
  previousAt:number;first:number;count:number;confirmed:boolean};
export class FloorPattern {
  private base:Sample|null=null;
  private restAt=0;
  private first=0;
  private samples=0;
  private last:number|null=null;
  private aspect=0;
  private cycle:Cycle|null=null;
  reset(){
    this.base=null;this.cycle=null;this.samples=0;this.last=null;
  }
  update(f:Frame|null){
    if(!f || !Number.isFinite(f.t) || !Number.isFinite(f.aspect) || f.aspect<=0 || f.reacquired ||
      (this.last!==null && (f.t<=this.last || f.t-this.last>200 || Math.abs(this.aspect-f.aspect)>.01))){
      this.reset();return null;
    }
    const q=read(f);
    if(!q){this.reset();return null;}
    this.last=f.t;this.aspect=f.aspect;
    const nearFloor=Math.abs(q.hip-q.shoulder)<.23*q.scale;
    const rest=nearFloor && q.legs.every(l=>Math.abs(l.foot-q.hip)<.28*q.scale &&
      ((l.knee>155 && l.hip>155)||(l.bent && l.knee<135 && l.hip<150)));
    if(!this.base){
      if(!rest)return null;
      this.base=q;this.first=this.restAt=f.t;this.samples=1;return null;
    }
    const b=this.base;
    if(b.direction!==q.direction || Math.abs(q.shoulder-b.shoulder)>.15*b.scale ||
      Math.abs(q.scale/b.scale-1)>.33 || f.t-this.restAt>12000){this.reset();return null;}
    if(rest){
      const c=this.cycle;
      this.restAt=f.t;
      this.samples++;
      if(!c)return null;
      this.reset();
      this.base=q;this.first=this.restAt=this.last=f.t;this.samples=1;
      if(!c.confirmed || !c.peak || f.t-c.startMs<600)return null;
      return {pattern:c.pattern,side:c.side,startMs:c.startMs,endMs:f.t,degrees:Math.round(c.peak),
        outboundMs:c.peakAt-c.startMs,returnMs:f.t-c.peakAt};
    }
    if(this.samples<3 || this.restAt-this.first<200){this.reset();return null;}
    const lift=(b.hip-q.hip)/b.scale;
    const foot=(i:number)=>(b.legs[i]!.foot-q.legs[i]!.foot)/b.scale;
    let signal:{pattern:Pattern;side:Side;degrees:number}|null=null;
    if(b.legs.every(l=>l.bent && l.knee<135)){
      if(q.legs.some((l,i)=>Math.abs(foot(i))>.16 || l.knee>150)){this.reset();return null;}
      const [a,d]=[q.legs[0]!.hip,q.legs[1]!.hip];
      if(lift>.26 && Math.min(a,d)>147 && Math.abs(a-d)<16)
        signal={pattern:'glute-bridge',side:'both',degrees:(a+d)/2};
    }else{
      if(Math.abs(lift)>.16 || (foot(0)>.18 && foot(1)>.18)){this.reset();return null;}
      for(const i of [0,1]){
        const l=q.legs[i]!;
        if(b.legs[i]!.knee<155 || foot(i)<.24)continue;
        if(l.knee<155 || Math.abs(foot(1-i))>.15){this.reset();return null;}
        if(l.hip<150)signal={pattern:'straight-leg-raise',side:i?'right':'left',degrees:180-l.hip};
      }
    }
    if(!signal)return null;
    const c=this.cycle;
    if(!c){
      this.cycle={...signal,startMs:this.restAt,peak:0,peakAt:0,prev:signal.degrees,
        previousAt:f.t,first:f.t,count:1,confirmed:false};
      return null;
    }
    if(signal.pattern!==c.pattern || signal.side!==c.side){this.reset();return null;}
    if(f.t-c.previousAt>200){c.first=f.t;c.count=0;}
    else if(Math.abs(c.prev-signal.degrees)<=12 && Math.max(c.prev,signal.degrees)>c.peak){
      c.peak=Math.max(c.prev,signal.degrees);
      c.peakAt=c.prev>signal.degrees?c.previousAt:f.t;
    }
    c.prev=signal.degrees;c.previousAt=f.t;
    if(++c.count>=3 && f.t-c.first>=150)c.confirmed=true;
    return null;
  }
}
