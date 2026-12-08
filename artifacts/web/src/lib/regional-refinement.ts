import { usable, remap, type Frame, type Point, type Crop, type XY } from './regional-core.ts';
export type BodyRegion = 'arms'|'trunk'|'legs';
export const regionOf=(id:string):BodyRegion|null=>{
  if(['shoulder-flexion','shoulder-abduction','elbow-flexion'].includes(id))return 'arms';
  if(['forward-bend','side-bend','trunk-rotation','back-extension','plank','bird-dog'].includes(id))return 'trunk';
  if(['sit-to-stand','squat','hip-abduction','marching','hip-extension','forward-lunge','calf-raise','seated-knee-extension','hamstring-curl','single-leg-stance','glute-bridge','straight-leg-raise'].includes(id))return 'legs';
  return null;
};
const IDS:Record<BodyRegion,readonly number[]>={arms:[11,12,13,14,15,16],trunk:[11,12,23,24],legs:[23,24,25,26,27,28,29,30,31,32]};
const LINKS:Record<BodyRegion,readonly (readonly [number,number])[]>={arms:[[11,12],[11,13],[13,15],[12,14],[14,16]],trunk:[[11,12],[11,23],[12,24],[23,24]],legs:[[23,24],[23,25],[25,27],[27,29],[29,31],[27,31],[24,26],[26,28],[28,30],[30,32],[28,32]]};
export const linksFor=(r:BodyRegion)=>LINKS[r];
const anchors=[11,12,23,24] as const;
const dist=(a:XY,b:XY,aspect:number)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const validAspect=(a:number)=>Number.isFinite(a)&&a>0;
/** Context crop retains torso and visible head; partial-body re-inference may fail. Never fabricate a point. */
export function contextCrop(f:Frame,region:BodyRegion):Crop|null{
  if(!validAspect(f.aspect)||!anchors.every(i=>usable(f.image[i])))return null;
  const targets=IDS[region].map(i=>f.image[i]).filter(usable);
  if(targets.length<4)return null;
  const ps=[...new Set([...anchors,...IDS[region],0,7,8])].map(i=>f.image[i]).filter(usable);
  const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const dx=x1-x0,dy=y1-y0;if(dx*f.aspect<.06||dy<.12)return null;
  const px=Math.max(.07/f.aspect,dx*.25),py=Math.max(.07,dy*.20);
  const x=Math.max(0,x0-px),y=Math.max(0,y0-py),right=Math.min(1,x1+px),bottom=Math.min(1,y1+py);
  if((right-x)*(bottom-y)>.94)return null; // no benefit from near-full-frame rerun
  return {x,y,width:right-x,height:bottom-y};
}
export type RefinedPoint={id:number;point:XY;global:XY;delta:number};
export type Refinement={t:number;aspect:number;region:BodyRegion;points:RefinedPoint[];anchors:XY[];scale:number};
function torsoScale(f:Frame):number|null{
  if(!validAspect(f.aspect)||!anchors.every(i=>usable(f.image[i])))return null;
  const a=f.image[11]!,b=f.image[12]!,c=f.image[23]!,d=f.image[24]!;
  const s=dist({x:(a.x+b.x)/2,y:(a.y+b.y)/2},{x:(c.x+d.x)/2,y:(c.y+d.y)/2},f.aspect);
  return s>=.08?s:null;
}
/** Two estimates from the same frozen image. Agreement is a consistency gate, not ground truth. */
export function associate(f:Frame,crop:Crop,region:BodyRegion,local:Point[]):Refinement|null{
  const scale=torsoScale(f);if(scale===null||!Number.isFinite(f.t))return null;
  const mapped=local.map(p=>usable(p)?remap(crop,p):null);
  if(!anchors.every(i=>{const p=mapped[i];return !!p&&dist(p,f.image[i]!,f.aspect)<=scale*.15;}))return null;
  const points:RefinedPoint[]=[];
  for(const id of IDS[region]){const p=mapped[id],g=f.image[id];if(!p||!usable(g))continue;
    const delta=dist(p,g,f.aspect);if(delta<=scale*.18)points.push({id,point:p,global:{x:g.x,y:g.y},delta});
  }
  if(points.length<4)return null;
  return {t:f.t,aspect:f.aspect,region,points,anchors:anchors.map(i=>({x:f.image[i]!.x,y:f.image[i]!.y})),scale};
}
/** Reject stale and moving joints individually. Do not overwrite measurement points or mix world coordinate systems. */
export function currentRefinement(r:Refinement|null,f:Frame):RefinedPoint[]{
  const scale=torsoScale(f);if(!r||scale===null||!Number.isFinite(f.t)||f.t<r.t||f.t-r.t>180||Math.abs(f.aspect-r.aspect)>.01||Math.abs(scale-r.scale)>r.scale*.1)return [];
  if(!anchors.every((id,i)=>!!r.anchors[i]&&dist(f.image[id]!,r.anchors[i]!,f.aspect)<=r.scale*.07))return [];
  return r.points.filter(p=>usable(f.image[p.id])&&dist(f.image[p.id]!,p.global,f.aspect)<=r.scale*.07);
}
/** Source-aligned projected angle, with no inference when a joint is missing. */
export function refinedAngle(points:RefinedPoint[],aspect:number,a:number,b:number,c:number):number|null{
  if(!validAspect(aspect))return null;
  const p=points.find(q=>q.id===a)?.point,q=points.find(q=>q.id===b)?.point,r=points.find(q=>q.id===c)?.point;
  if(!p||!q||!r)return null;const ux=(p.x-q.x)*aspect,uy=p.y-q.y,vx=(r.x-q.x)*aspect,vy=r.y-q.y;
  const m=Math.hypot(ux,uy)*Math.hypot(vx,vy);if(m<.0009)return null;
  return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/m)))*180/Math.PI;
}
