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
type Pattern = 'squat'|'shoulder-abduction'|'shoulder-flexion'|'elbow-flexion';
type Signal = { pattern:Pattern; side:'left'|'right'|'both'; degrees:number };
function evidence(f:Frame) {
  const w=f.world;
  for(const i of joints){
    const p=f.image[i],q=w[i];
    if(!p || !q || f.suspect?.includes(i) ||
      !(p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1) ||
      ![q.x,q.y,q.z].every(Number.isFinite) ||
      !((p.visibility??0)>=.6 && (p.presence??1)>=.6 && (q.visibility??1)>=.6 && (q.presence??1)>=.6)) return null;
  }
  const across=delta(w[11]!,w[12]!);
  const lateral=unit([across[0],0,across[2]]);
  const forward:Vec=[lateral[2],0,-lateral[0]];
  if(!Number.isFinite(lateral[0])) return null;
  const limbs=[0,1].map(i=>{
    const upper=unit(delta(w[13+i]!,w[11+i]!));
    const lower=unit(delta(w[15+i]!,w[13+i]!));
    return {
      raise:angle(upper,[0,1,0]), curl:angle(upper,lower),
      outward:dot(upper,lateral)*(i===0?1:-1), forward:dot(upper,forward),
      knee:angle(unit(delta(w[25+i]!,w[23+i]!)),unit(delta(w[27+i]!,w[25+i]!))),
      trunk:angle(unit(delta(w[23+i]!,w[11+i]!)),[0,1,0])
    };
  });
  if(limbs.some(a=>!Object.values(a).every(Number.isFinite) || a.trunk>45))return null;
  const a=limbs[0]!,b=limbs[1]!;
  const quietArms=limbs.every(v=>v.raise<25 && v.curl<35);
  const straight=limbs.every(v=>v.knee<25);
  const signals:Signal[]=[];
  if(quietArms && Math.min(a.knee,b.knee)>50 && Math.abs(a.knee-b.knee)<20 &&
    Math.abs(w[27]!.y-w[28]!.y)<.09 &&
    Math.abs(dot(delta(w[27]!,w[28]!),forward))<.18)
    signals.push({pattern:'squat',side:'both',degrees:(a.knee+b.knee)/2});
  if(straight && limbs.every(v=>v.trunk<25))limbs.forEach((v,i)=>{
    const side=i===0?'left':'right';
    if(v.raise<25 && v.curl>65)signals.push({pattern:'elbow-flexion',side,degrees:v.curl});
    if(v.raise>50 && v.curl<35){
      if(v.outward>.55 && Math.abs(v.forward)<.35)
        signals.push({pattern:'shoulder-abduction',side,degrees:v.raise});
      if(v.forward>.55 && Math.abs(v.outward)<.35)
        signals.push({pattern:'shoulder-flexion',side,degrees:v.raise});
    }
  });
  return {rest:quietArms && straight,signals,limbs};
}

export class MovementPattern {
  private last:number|null=null;
  private restAt:number|null=null;
  private start:number|null=null;
  private peak:Signal|null=null;
  private firstSignal=0;
  private lastSignal=0;
  private confirmed=false;
  reset(){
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
    if(e.rest){
      const event=this.peak && this.confirmed && this.start!==null && f.t-this.start>=400 ?
        {...this.peak,degrees:Math.round(this.peak.degrees),startMs:this.start,endMs:f.t}:null;
      this.peak=null;
      this.confirmed=false;
      this.restAt=f.t;
      this.start=null;
      return event;
    }
    if(this.restAt===null)return null;
    this.start??=this.restAt;
    const s=e.signals[0];
    if(!s){
      // Near vertical, the arm direction is ambiguous. Retain elevation for an
      // already established raise without using it as directional evidence.
      if(this.peak?.pattern==='shoulder-abduction' || this.peak?.pattern==='shoulder-flexion'){
        const arm=e.limbs[this.peak.side==='left'?0:1]!;
        if(arm.raise>140 && arm.curl<35 && arm.raise>this.peak.degrees)this.peak.degrees=arm.raise;
      }
      return null;
    }
    if(e.signals.length>1 || (this.peak && (s.pattern!==this.peak.pattern || s.side!==this.peak.side))){
      this.reset();return null;
    }
    if(!this.peak || f.t-this.lastSignal>200)this.firstSignal=f.t;
    this.lastSignal=f.t;
    if(f.t-this.firstSignal>=120)this.confirmed=true;
    if(!this.peak || s.degrees>this.peak.degrees)this.peak=s;
    return null;
  }
}
