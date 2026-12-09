import { metrics, usable, wrap, type Frame } from './regional-core.ts';

/** Diagnostic-only relative motion. Not a patient ROM measurement, prescription or rep counter. */
export type Reading = { angle:number; compensation:number; label:string; compensationLabel:string; circular:boolean };
const deg=180/Math.PI;
const axis=(f:Frame,l:number,r:number):number|null=>{
  const a=f.image[l],b=f.image[r];if(!usable(a)||!usable(b))return null;
  const x=(a.x-b.x)*f.aspect,y=a.y-b.y;if(Math.abs(x)<.035)return null;
  return Math.atan2(y*Math.sign(x),Math.abs(x))*deg;
};
const line=(f:Frame):number|null=>{
  const a=f.image[11],b=f.image[12],c=f.image[23],d=f.image[24];
  if(!usable(a)||!usable(b)||!usable(c)||!usable(d))return null;
  const dx=(a.x+b.x-c.x-d.x)*f.aspect/2,dy=(c.y+d.y-a.y-b.y)/2;
  return dy>.08?Math.atan2(dx,dy)*deg:null;
};
export function reading(f:Frame,id:string):Reading|null {
  if(!Number.isFinite(f.aspect)||f.aspect<=0)return null;
  const m=metrics(f),s=m.shoulderYawProxy,h=m.headYawProxy;
  if(id==='neck-rotation'&&m.relativeNeckYawProxy!==null&&s!==null)return {angle:m.relativeNeckYawProxy,compensation:s,label:'Neck yaw proxy',compensationLabel:'Shoulder yaw change',circular:true};
  if(id==='trunk-rotation'&&m.trunkYawProxy!==null&&s!==null)return {angle:m.trunkYawProxy,compensation:wrap(s-m.trunkYawProxy),label:'Trunk yaw proxy',compensationLabel:'Pelvis yaw change',circular:true};
  if(s===null||Math.abs(s)>25)return null;
  if(id==='neck-side-bend'){
    if(h===null||Math.abs(h)>25)return null;
    const a=axis(f,7,8),b=axis(f,11,12);return a===null||b===null?null:{angle:a-b,compensation:b,label:'Neck tilt proxy',compensationLabel:'Shoulder tilt change',circular:false};
  }
  if(id==='side-bend'){
    if(m.trunkYawProxy===null||Math.abs(m.trunkYawProxy)>20)return null;
    const a=line(f),b=axis(f,23,24);return a===null||b===null?null:{angle:a,compensation:b,label:'Trunk lean proxy',compensationLabel:'Pelvis tilt change',circular:false};
  }
  return null;
}
export const supportsMovement=(id:string)=>['neck-rotation','neck-side-bend','trunk-rotation','side-bend'].includes(id);
export type MotionPhase='reference'|'away'|'return'|'steady'|'unavailable';
export type MotionSnapshot={phase:MotionPhase;change:number|null;speed:number|null;excursion:number|null;compensation:number|null;compensationFlag:boolean|null;cue:string;label:string;compensationLabel:string};
const empty=(cue:string,phase:MotionPhase='unavailable'):MotionSnapshot=>({phase,change:null,speed:null,excursion:null,compensation:null,compensationFlag:null,cue,label:'',compensationLabel:''});
const diff=(a:number,b:number,circular:boolean)=>circular?wrap(a-b):a-b;
const median=(v:number[])=>{const s=[...v].sort((a,b)=>a-b);return s[Math.floor(s.length/2)]!;};
/** Timestamp-based stable reference capture. Any discontinuity invalidates the reference rather than silently bridging it.
 * First steady pose is an arbitrary reference, not an anatomical neutral pose. No thresholds for clinical correctness. */
export class MovementSession {
  private last:number|null=null;private aspect:number|null=null;private ref:{angle:number;compensation:number}|null=null;
  private samples:{t:number;r:Reading}[]=[];private filtered:number|null=null;private speed=0;private peak=0;
  private compensationStart:number|null=null;private compensationActive=false;
  readonly exercise:string;
  constructor(exercise:string){this.exercise=exercise;}
  reset(){this.last=null;this.aspect=null;this.ref=null;this.samples=[];this.filtered=null;this.speed=0;this.peak=0;this.compensationStart=null;this.compensationActive=false;}
  update(f:Frame|null):MotionSnapshot {
    if(!supportsMovement(this.exercise))return empty('No regional motion profile');
    const r=f?reading(f,this.exercise):null;
    if(!f||!r||!Number.isFinite(f.t)||!Number.isFinite(r.angle)||!Number.isFinite(r.compensation)){this.reset();return empty('Movement estimate unavailable');}
    let dt=this.last===null?0:f.t-this.last;
    if(this.last!==null&&(dt<=0||dt>200||this.aspect===null||Math.abs(f.aspect-this.aspect)>.01)){this.reset();dt=0;}
    this.last=f.t;this.aspect=f.aspect;
    if(!this.ref){
      const first=this.samples[0];
      if(first&&(Math.abs(diff(r.angle,first.r.angle,r.circular))>3||Math.abs(diff(r.compensation,first.r.compensation,r.circular))>3))this.samples=[];
      this.samples.push({t:f.t,r});
      // Bound memory while still supporting high-rate streams; 1 s plus 8 actual observations required.
      if(this.samples.length>240)this.samples.shift();
      const start=this.samples[0]!;
      if(f.t-start.t<1000||this.samples.length<8)return empty('Hold a comfortable reference pose','reference');
      this.ref={angle:start.r.angle+median(this.samples.map(v=>diff(v.r.angle,start.r.angle,r.circular))),compensation:start.r.compensation+median(this.samples.map(v=>diff(v.r.compensation,start.r.compensation,r.circular)))};
      this.samples=[];
    }
    const x=diff(r.angle,this.ref.angle,r.circular),c=diff(r.compensation,this.ref.compensation,r.circular);
    if(this.filtered===null){this.filtered=x;this.speed=0;}else{
      const old=this.filtered,a=1-Math.exp(-dt/65);
      this.filtered=old+diff(x,old,r.circular)*a;
      const v=(Math.abs(this.filtered)-Math.abs(old))/(dt/1000);
      this.speed+=(v-this.speed)*(1-Math.exp(-dt/100));
    }
    this.peak=Math.max(this.peak,Math.abs(this.filtered));
    // Diagnostic flag only. Persistence and hysteresis prevent flicker; 12/8 degrees are arbitrary engineering thresholds.
    if(Math.abs(c)>=12){this.compensationStart??=f.t;if(f.t-this.compensationStart>=350)this.compensationActive=true;}
    else if(Math.abs(c)<8){this.compensationStart=null;this.compensationActive=false;}
    else if(!this.compensationActive)this.compensationStart=null;
    const phase:MotionPhase=this.speed>5?'away':this.speed< -5?'return':'steady';
    return {phase,change:this.filtered,speed:this.speed,excursion:this.peak,compensation:c,compensationFlag:this.compensationActive?true:Math.abs(c)<8?false:null,label:r.label,compensationLabel:r.compensationLabel,cue:this.compensationActive?'Check '+r.compensationLabel.toLowerCase()+' (diagnostic)':'Relative motion available (research)'};
  }
}
