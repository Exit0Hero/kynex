/** Research-only movement estimates. No clinical scoring or change to the rep counter. */
export type Point = { x: number; y: number; z: number; visibility?: number; presence?: number };
export type Frame = { t: number; aspect: number; image: Point[]; world: Point[] };
export type Region = 'head' | 'arms' | 'trunk' | 'legs';
export type Crop = { x: number; y: number; width: number; height: number };
export type XY = { x: number; y: number };
export const groups: Record<Region, readonly number[]> = { head: [0,2,5,7,8], arms: [11,12,13,14,15,16], trunk: [11,12,23,24], legs: [23,24,25,26,27,28,29,30,31,32] };
const finite = (...n: number[]) => n.every(Number.isFinite);
export function usable(p: Point | undefined): p is Point {
  return !!p && finite(p.x,p.y) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1 && typeof p.visibility==='number' && p.visibility>=.6 && p.visibility<=1 && (p.presence===undefined || (p.presence>=.6 && p.presence<=1));
}
const aspectOK=(f:Frame)=>Number.isFinite(f.aspect)&&f.aspect>0;
export function cropFor(f: Frame, region: Region): Crop | null {
  if(!aspectOK(f)) return null;
  const required=region==='head'?[0,2,5]:region==='arms'?[11,12]:region==='trunk'?[11,12,23,24]:[23,24,25,26];
  if(!required.every(i=>usable(f.image[i]))) return null;
  const points=groups[region].map(i=>f.image[i]).filter(usable);
  const xs=points.map(p=>p.x*f.aspect),ys=points.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const span=Math.max(maxX-minX,maxY-minY);
  if(span<.025) return null;
  const side=span*(region==='head'?2.2:1.2);
  const x=(minX+maxX-side)/2/f.aspect,y=(minY+maxY-side)/2;
  const width=side/f.aspect,height=side;
  // No partial head crops: inference cannot establish whether missing points are off-screen.
  if(x<0||y<0||x+width>1||y+height>1) return null;
  return {x,y,width,height};
}
export function remap(c:Crop,p:XY):XY|null {
  if(!finite(c.x,c.y,c.width,c.height,p.x,p.y)||c.x<0||c.y<0||c.width<=0||c.height<=0||c.x+c.width>1+1e-8||c.y+c.height>1+1e-8||p.x<0||p.x>1||p.y<0||p.y>1) return null;
  return {x:c.x+p.x*c.width,y:c.y+p.y*c.height};
}
const degrees=180/Math.PI;
export const wrap=(v:number)=>((v+180)%360+360)%360-180;
function yaw(f:Frame,l:number,r:number):number|null {
  if(!usable(f.image[l])||!usable(f.image[r]))return null;
  const a=f.world[l],b=f.world[r]; if(!a||!b||!finite(a.x,a.z,b.x,b.z))return null;
  const dx=a.x-b.x,dz=a.z-b.z; if(Math.hypot(dx,dz)<.03)return null;
  return Math.atan2(dz,dx)*degrees;
}
export function imageAngle(f:Frame,a:number,b:number,c:number):number|null {
  const p=f.image[a],q=f.image[b],r=f.image[c]; if(!aspectOK(f)||!usable(p)||!usable(q)||!usable(r))return null;
  const ux=(p.x-q.x)*f.aspect,uy=p.y-q.y,vx=(r.x-q.x)*f.aspect,vy=r.y-q.y;
  const d=Math.hypot(ux,uy)*Math.hypot(vx,vy);if(d<.0009)return null;
  return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/d)))*degrees;
}
export function metrics(f:Frame){
  const head=yaw(f,7,8),shoulder=yaw(f,11,12),hip=yaw(f,23,24);
  const relativeYaw=head===null||shoulder===null?null:wrap(head-shoulder);
  const trunkYaw=shoulder===null||hip===null?null:wrap(shoulder-hip);
  const lk=imageAngle(f,23,25,27),rk=imageAngle(f,24,26,28);
  // Difference is only a projected angle difference; do not call it clinical symmetry.
  return {headYawProxy:head,shoulderYawProxy:shoulder,relativeNeckYawProxy:relativeYaw,trunkYawProxy:trunkYaw,leftKneeProjected:lk,rightKneeProjected:rk,kneeProjectedDifference:lk===null||rk===null?null:Math.abs(lk-rk),leftElbowProjected:imageAngle(f,11,13,15),rightElbowProjected:imageAngle(f,12,14,16),clinicalValidated:false as const};
}
export type FaceSample={t:number;aspect:number;crop:Crop;anchors:XY[];points:XY[]};
export function anchors(f:Frame):XY[]|null {
  const p=[f.image[0],f.image[2],f.image[5]];
  return p.every(usable)?p.map(q=>({x:q.x,y:q.y})):null;
}
/** Reject stale results, changed orientation, or large anchor displacement. No identity guarantee. */
export function matchedFace(s:FaceSample|null,f:Frame,maxAge=250):XY[]|null {
  const a=anchors(f);if(!s||!a||!aspectOK(f)||!finite(s.t,f.t,s.aspect)||f.t<s.t||f.t-s.t>maxAge||Math.abs(f.aspect-s.aspect)>.01||s.anchors.length!==a.length)return null;
  const limit=Math.min(s.crop.width,s.crop.height)*.10;
  if(!a.every((p,i)=>{const q=s.anchors[i];return !!q&&finite(q.x,q.y)&&Math.hypot((p.x-q.x)*f.aspect,p.y-q.y)<=limit;}))return null;
  return s.points;
}
/** Timing/quality gate; never bridges dropped or non-monotonic samples. */
export class TemporalGate {
  private last:number|null=null; private count=0;
  update(t:number,good:boolean):boolean {
    if(!Number.isFinite(t)||!good){this.reset();return false;}
    if(this.last===null||t<=this.last||t-this.last>250)this.count=0;
    this.last=t;return ++this.count>=3;
  }
  reset(){this.last=null;this.count=0;}
}
/** Research coaching readiness only: no exercise prescription or clinical correction. */
export function diagnosticCue(exercise:string,stable:boolean,m:ReturnType<typeof metrics>):string {
  if(!stable)return 'Tracking not ready';
  if(exercise.startsWith('neck-')||exercise==='chin-tuck')return m.relativeNeckYawProxy===null?'Head or shoulders not measurable':'Neck geometry available (proxy)';
  if(['squat','lunge','sit-to-stand','knee-extension'].includes(exercise))return m.leftKneeProjected===null&&m.rightKneeProjected===null?'Knee landmarks not measurable':'Projected knee geometry available';
  return 'Regional geometry available';
}

/** Face-model eye line relative to global shoulder line, in the image plane only. */
export function faceRollProxy(f:Frame,face:XY[]|null):number|null {
  const l=face?.[1],r=face?.[2],a=f.image[11],b=f.image[12];
  if(!aspectOK(f)||!l||!r||!usable(a)||!usable(b)||!finite(l.x,l.y,r.x,r.y))return null;
  const eyeX=(l.x-r.x)*f.aspect,eyeY=l.y-r.y,shoulderX=(a.x-b.x)*f.aspect,shoulderY=a.y-b.y;
  if(Math.abs(eyeX)<.015||Math.abs(shoulderX)<.06)return null;
  const m=metrics(f);if(m.headYawProxy===null||m.shoulderYawProxy===null||Math.abs(m.headYawProxy)>30||Math.abs(m.shoulderYawProxy)>30)return null;
  const delta=(Math.atan2(eyeY,eyeX)-Math.atan2(shoulderY,shoulderX))*degrees;
  return ((delta+90)%180+180)%180-90;
}
