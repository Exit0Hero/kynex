/** Diagnostic only. Closed set of gross movement patterns, independent of the prescribed exercise.
 * Thresholds are provisional signal gates, not movement targets. Stores no images or pose history. */
type Point = { x:number; y:number; z:number; visibility?:number; presence?:number };
type Frame = { t:number; world:Point[]; image:Point[]; suspect?:number[]; reacquired?:boolean };
type Vec = [number,number,number];
const delta = (a:Point,b:Point):Vec => [a.x-b.x,a.y-b.y,a.z-b.z];
const dot = (a:Vec,b:Vec) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function unit(v:Vec):Vec {
  const n=Math.hypot(...v);
  return n<.04 ? [NaN,NaN,NaN] : [v[0]/n,v[1]/n,v[2]/n];
}
const angle = (a:Vec,b:Vec) => Math.acos(Math.max(-1,Math.min(1,dot(a,b))))*180/Math.PI;
const joints=[11,12,13,14,15,16,23,24,25,26,27,28];
export const legPatterns = ['hip-abduction','hip-extension','hamstring-curl','marching','forward-lunge'] as const;
type Pattern = typeof legPatterns[number]|'forward-bend'|'side-bend'|'squat'|'shoulder-abduction'|'shoulder-flexion'|'elbow-flexion';
type Signal = { pattern:Pattern; side:'left'|'right'|'both'; degrees:number };
function evidence(f:Frame) {
  const w=f.world;
  let hidden=0;
  for(const i of joints){
    const p=f.image[i],q=w[i];
    if(!p || !q || f.suspect?.includes(i) ||
      !(p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1) ||
      ![q.x,q.y,q.z].every(Number.isFinite) ||
      !((p.presence??1)>=.6 && (q.presence??1)>=.6) ||
      p.visibility===undefined || ![p.visibility,q.visibility??1,p.presence??1,q.presence??1].every(v=>v>=0 && v<=1)) return null;
    if(p.visibility<.6 || (q.visibility??1)<.6)hidden|=1<<i;
  }
  // No measurement during lost visibility. Only distal losses can be considered later.
  if(hidden)return {hidden};
  const across=delta(w[11]!,w[12]!);
  const lateral=unit([across[0],0,across[2]]);
  const forward:Vec=[lateral[2],0,-lateral[0]];
  if(!Number.isFinite(lateral[0])) return null;
  const hips=delta(w[23]!,w[24]!);
  const left=unit([hips[0],0,hips[2]]);
  const front:Vec=[left[2],0,-left[0]];
  const limbs=[0,1].map(i=>{
    const upper=unit(delta(w[13+i]!,w[11+i]!));
    const lower=unit(delta(w[15+i]!,w[13+i]!));
    const thigh=delta(w[25+i]!,w[23+i]!);
    const shin=delta(w[27+i]!,w[25+i]!);
    const u=unit(thigh),v=unit(shin);
    return {
      reach:dot(u,front), spread:dot(u,left)*(i===0?1:-1),
      incline:angle(u,[0,1,0]), shinBack:-dot(v,front),
      length:Math.hypot(...thigh)+Math.hypot(...shin),
      raise:angle(upper,[0,1,0]), curl:angle(upper,lower),
      outward:dot(upper,lateral)*(i===0?1:-1), forward:dot(upper,forward),
      knee:angle(u,v),
      trunk:angle(unit(delta(w[23+i]!,w[11+i]!)),[0,1,0])
    };
  });
  if(limbs.some(a=>!Object.values(a).every(Number.isFinite)))return null;
  // Project trunk lean onto the pelvis axes so a camera yaw is not a side bend.
  const l=delta(w[11]!,w[23]!),r=delta(w[12]!,w[24]!);
  const up=unit([l[0]+r[0],l[1]+r[1],l[2]+r[2]]);
  const tilt=angle(up,[0,-1,0]);
  if(!Number.isFinite(tilt) || !Number.isFinite(left[0]) || tilt>85)return null;
  const a=limbs[0]!,b=limbs[1]!;
  const quietArms=limbs.every(v=>v.raise<25 && v.curl<35);
  // Both arms may move forward together for balance during a squat.
  const balancedArms=limbs.every(v=>v.forward>.28 && Math.abs(v.outward)<.55 &&
    v.raise<115 && v.curl<120) && Math.abs(a.raise-b.raise)<25;
  const straight=limbs.every(v=>v.knee<25);
  const signals:Signal[]=[];
  // Use the pelvis axes and a fraction of observed leg length, not camera pixels.
  const length=(a.length+b.length)/2;
  const feet=delta(w[27]!,w[28]!);
  const step=dot(feet,front)/length;
  const lift=-feet[1]/length;
  const planted=Math.abs(step)<.23 && Math.abs(lift)<.1;
  const neutralLegs=straight && planted && limbs.every(v=>v.incline<18);
  if(quietArms && tilt<18 && dot(left,lateral)>.85 && Math.min(a.length,b.length)>.75*Math.max(a.length,b.length)){
    for(const i of [0,1]){
      const leg=limbs[i]!,support=limbs[1-i]!;
      const side=i===0?'left':'right';
      const sign=i===0?1:-1;
      if(step*sign>.42 && Math.abs(lift)<.12 && leg.reach>.42 && support.reach<.23 &&
        leg.knee>45 && support.knee>35 && Math.abs(leg.spread)<.35){
        signals.push({pattern:'forward-lunge',side,degrees:leg.knee});
      }
      if(support.knee>22 || support.incline>20 || lift*sign<.045)continue;
      if(leg.knee<21 && leg.spread>.38 && Math.abs(leg.reach)<.20)
        signals.push({pattern:'hip-abduction',side,degrees:leg.incline});
      if(leg.knee<21 && leg.reach<-.36 && Math.abs(leg.spread)<.2)
        signals.push({pattern:'hip-extension',side,degrees:leg.incline});
      if(leg.knee>45 && leg.incline<18 && leg.shinBack>.55)
        signals.push({pattern:'hamstring-curl',side,degrees:leg.knee});
      if(leg.knee>42 && leg.reach>.55 && Math.abs(leg.spread)<.3 && lift*sign>.16)
        signals.push({pattern:'marching',side,degrees:leg.incline});
    }
  }
  if(neutralLegs && tilt>22 && dot(lateral,left)>.9 && limbs.every(v=>v.curl<35 && v.raise<=tilt+20)){
    const x=dot(up,left),z=dot(up,front);
    if(z>.38 && Math.abs(x)<.16)signals.push({pattern:'forward-bend',side:'both',degrees:tilt});
    if(Math.abs(x)>.38 && Math.abs(z)<.16)signals.push({pattern:'side-bend',side:x>0?'left':'right',degrees:tilt});
  }
  if((quietArms || balancedArms) && limbs.every(v=>v.trunk<=45) && Math.min(a.knee,b.knee)>50 && Math.abs(a.knee-b.knee)<20 &&
    Math.abs(w[27]!.y-w[28]!.y)<.09 &&
    Math.abs(dot(delta(w[27]!,w[28]!),forward))<.18)
    signals.push({pattern:'squat',side:'both',degrees:(a.knee+b.knee)/2});
  if(neutralLegs && !balancedArms && limbs.every(v=>v.trunk<25))limbs.forEach((v,i)=>{
    const side=i===0?'left':'right';
    if(v.raise<25 && v.curl>65)signals.push({pattern:'elbow-flexion',side,degrees:v.curl});
    if(v.raise>50 && v.curl<35){
      if(v.outward>.55 && Math.abs(v.forward)<.35)
        signals.push({pattern:'shoulder-abduction',side,degrees:v.raise});
      if(v.forward>.55 && Math.abs(v.outward)<.35)
        signals.push({pattern:'shoulder-flexion',side,degrees:v.raise});
    }
  });
  // Dimensionless projected width only in front view. No ideal stance is assumed.
  const shoulders=Math.abs(f.image[11]!.x-f.image[12]!.x);
  const stance=Math.abs(left[0])>.9 && Math.abs(lateral[0])>.9 && shoulders>.04 &&
    Math.abs(step)<.15 && Math.abs(lift)<.09 ?
    Math.abs(f.image[27]!.x-f.image[28]!.x)/shoulders:null;
  return {rest:(quietArms || balancedArms) && neutralLegs && tilt<14,signals,limbs,stance,quietArms};
}

export class MovementPattern {
  private last:number|null=null;
  private restAt:number|null=null;
  private start:number|null=null;
  private peak:Signal|null=null;
  private firstSignal=0;
  private lastSignal=0;
  private confirmed=false;
  private interrupted=false;
  private gapMs=0;
  private widths:number[]=[];
  private stanceRatio(){
    if(this.gapMs || this.widths.length<3)return null;
    const sorted=this.widths.slice().sort((a,b)=>a-b);
    const mid=sorted[sorted.length>>1]!;
    if(mid<=0 || sorted[sorted.length-1]!-sorted[0]!>mid*.15)return null;
    return Math.round(mid*100)/100;
  }
  private prior: {t:number; degrees:number; kneeDelta:number|null}|null=null;
  private supported: {t:number; degrees:number; kneeDelta:number|null}|null=null;
  // A single large depth spike must not determine the reported angle or phase split.
  // Keep the actual higher sample of a nearby pair. Never interpolate a hidden peak.
  private observe(t:number,degrees:number,kneeDelta:number|null=null){
    const sample={t,degrees,kneeDelta};
    const prev=this.prior;
    if(prev && t-prev.t<=200 && Math.abs(prev.degrees-degrees)<=12){
      const top=prev.degrees>=degrees?prev:sample;
      if(!this.supported || top.degrees>this.supported.degrees)this.supported=top;
    }
    this.prior=sample;
  }
  reset(){
    this.widths.length=0;
    this.prior=this.supported=null;
    this.interrupted=false;
    this.gapMs=0;
    this.last=this.start=this.restAt=null;
    this.peak=null;
    this.confirmed=false;
  }
  update(f:Frame|null){
    if(!f || f.reacquired || !Number.isFinite(f.t) || (this.last!==null && (f.t<=this.last || f.t-this.last>200))){
      this.reset();return null;
    }
    const e=evidence(f);
    if(!e || (this.start!==null && f.t-this.start>10000)){this.reset();return null;}
    this.last=f.t;
    if(e.hidden){
      const active=this.peak;
      const allowed=active?.pattern==='squat' ? (1<<27)|(1<<28) :
        active?.side==='left' ? (1<<13)|(1<<15) : (1<<14)|(1<<16);
      if(!active || !['squat','shoulder-abduction','shoulder-flexion','elbow-flexion'].includes(active.pattern) ||
        (e.hidden & ~allowed)!==0 || !this.confirmed || this.gapMs || f.t-this.lastSignal>600){
        this.reset();return null;
      }
      this.interrupted=true;
      return null;
    }
    if(!e.signals){this.reset();return null;}
    if(this.interrupted){
      const next=e.signals[0];
      // Require matching direction and side on both sides of one short visibility loss.
      if(!next || !this.peak || e.signals.length!==1 || next.pattern!==this.peak.pattern ||
        next.side!==this.peak.side || f.t-this.lastSignal>600){this.reset();return null;}
      this.gapMs=f.t-this.lastSignal;
      this.interrupted=false;
      this.confirmed=false;
      this.firstSignal=f.t;
    }
    // A second arm joining a unilateral raise is not a return to rest.
    if(e.rest && !e.quietArms && this.peak && this.peak.pattern!=='squat'){
      this.reset();return null;
    }
    if(e.rest){
      const measured=this.gapMs?null:this.supported;
      const event=this.peak && this.confirmed && this.start!==null && f.t-this.start>=400 ?
        {...this.peak,degrees:measured?Math.round(measured.degrees):null,
          stanceToShoulderRatio:this.peak.pattern==='squat'?this.stanceRatio():null,
          leftMinusRightKneeDeg:measured?.kneeDelta!=null?Math.round(measured.kneeDelta):null,
          startMs:this.start,endMs:f.t,visibilityGapMs:this.gapMs,
          outboundMs:measured?measured.t-this.start:null,
          returnMs:measured?f.t-measured.t:null}:null;
      this.reset();
      this.last=f.t;
      this.restAt=f.t;
      return event;
    }
    if(this.restAt===null)return null;
    this.start??=this.restAt;
    const s=e.signals[0];
    if(!s){
      if(this.gapMs>0 && !this.confirmed){this.reset();return null;}
      // Near vertical, the arm direction is ambiguous. Retain elevation for an
      // already established raise without using it as directional evidence.
      if(this.peak?.pattern==='shoulder-abduction' || this.peak?.pattern==='shoulder-flexion'){
        const arm=e.limbs[this.peak.side==='left'?0:1]!;
        if(arm.raise>140 && arm.curl<35)this.observe(f.t,arm.raise);
      }
      return null;
    }
    if(e.signals.length>1 || (this.peak && (s.pattern!==this.peak.pattern || s.side!==this.peak.side))){
      this.reset();return null;
    }
    if(!this.peak || f.t-this.lastSignal>200)this.firstSignal=f.t;
    this.lastSignal=f.t;
    if(f.t-this.firstSignal>=120)this.confirmed=true;
    if(s.pattern==='squat'){
      if(e.stance===null)this.widths.length=0;
      else {
        this.widths.push(e.stance);
        if(this.widths.length>15)this.widths.shift();
      }
    }
    this.peak=s;
    this.observe(f.t,s.degrees,s.pattern==='squat'?e.limbs[0]!.knee-e.limbs[1]!.knee:null);
    return null;
  }
}
