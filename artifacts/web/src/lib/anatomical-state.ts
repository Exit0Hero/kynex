import {usable,faceRollProxy,type Frame,type XY} from "./regional-core.ts";
import type {Consensus} from "./multi-model.ts";
import {FUSION_LINKS,type FusionFrame} from "./regional-fusion.ts";
import type {DistalEvidence} from "./distal-anatomy.ts";

export type AnatomicalPoint={id:number;point:XY;primary:XY;source:"primary"|"independent-pose"|"regional-crop";disputed:boolean};
export type DistalSample={source:Frame;evidence:DistalEvidence};
export type AnatomicalSnapshot={t:number;aspect:number;points:AnatomicalPoint[];faceRoll:number|null;distal:DistalEvidence[];clinicalValidated:false};
const valid=(p:XY|undefined):p is XY=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const dist=(a:XY,b:XY,aspect:number)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const xy=(p:XY):XY=>({x:p.x,y:p.y});
const anchorIds=[11,12,23,24];
function scale(f:Frame):number|null{
 if(!Number.isFinite(f.t)||!Number.isFinite(f.aspect)||f.aspect<=0||!anchorIds.every(i=>usable(f.image[i])))return null;
 const [a,b,c,d]=anchorIds.map(i=>f.image[i]!);
 const n=dist({x:(a!.x+b!.x)/2,y:(a!.y+b!.y)/2},{x:(c!.x+d!.x)/2,y:(c!.y+d!.y)/2},f.aspect);
 return n>=.06?n:null;
}
/** Distal angles describe a historical source image. Never forward-fill them as
 * live measurements. Reject motion, identity loss, changed scale, and stale data. */
export function alignedDistal(f:Frame,s:DistalSample):boolean{
 const a=scale(f),b=scale(s.source);
 if(a===null||b===null||s.evidence.t!==s.source.t||f.t<s.source.t||f.t-s.source.t>180||Math.abs(f.aspect-s.source.aspect)>.01||Math.abs(a-b)>b*.1)return false;
 const left=s.evidence.side==="left";
 const hand=s.evidence.wristAngle!==null||s.evidence.fingerBend!==null||s.evidence.pinchRatio!==null;
 const ids=[...anchorIds,...(hand?(left?[13,15,17,19,21]:[14,16,18,20,22]):(left?[25,27,29,31]:[26,28,30,32]))];
 return ids.every(i=>usable(f.image[i])&&usable(s.source.image[i])&&dist(f.image[i]!,s.source.image[i]!,f.aspect)<=b*.035);
}
/** One 2D representation. Never stack corrections from overlapping models:
 * independent agreement takes precedence; related-model crop refinement is
 * lower priority. Disagreement rejects corrections, not primary anatomy.
 * World geometry and the patient exercise tracker remain untouched. */
export function anatomicalSnapshot(f:Frame,consensus:Consensus|null,crop:FusionFrame|null,face:XY[]|null,distal:readonly DistalSample[]=[]):AnatomicalSnapshot{
 const base=new Map<number,AnatomicalPoint>();
 const size=scale(f);
 const verified=consensus?.t===f.t&&consensus.status==="compared"?new Map(consensus.points.map(p=>[p.id,p])):new Map();
 const refined=crop?.t===f.t?new Map(crop.points.filter(p=>p.source==="blended").map(p=>[p.id,p])):new Map();
 for(let id=0;id<f.image.length;id++){
  const raw=f.image[id];if(!usable(raw))continue;
  const p=verified.get(id),r=refined.get(id),primary=xy(raw);
  const disputed=p?.state==="disagreed";
  let point=primary,source:AnatomicalPoint["source"]="primary";
  if(size!==null&&!disputed){
   const independent=p?.state==="agreed"&&p.independent===true;
   const proposed=independent?p.point:r?.point;
   if(valid(proposed)){
    const n=dist(primary,proposed,f.aspect),cap=size*(independent ? .025 : .018);
    const k=n>cap?cap/n:1;
    point={x:primary.x+(proposed.x-primary.x)*k,y:primary.y+(proposed.y-primary.y)*k};
    if(n>1e-9)source=independent?"independent-pose":"regional-crop";
   }
  }
  base.set(id,{id,point,primary,source,disputed});
 }
 // Check the combined proposal, not just each model's local corrections.
 // Revert endpoints that would distort a visible segment by more than 8%.
 while(true){
  const remove=new Set<number>();
  for(const [i,j] of FUSION_LINKS){
   const a=base.get(i),b=base.get(j);if(!a||!b||(a.source==="primary"&&b.source==="primary"))continue;
   const l=dist(a.primary,b.primary,f.aspect);
   if(l<.012||Math.abs(dist(a.point,b.point,f.aspect)-l)>l*.08+1e-10){
    if(a.source!=="primary")remove.add(i);if(b.source!=="primary")remove.add(j);
   }
  }
  if(!remove.size)break;
  for(const id of remove){const p=base.get(id)!;base.set(id,{...p,point:p.primary,source:"primary"});}
 }
 // Keep source timestamps even for aligned observations; no clinical or 3D fusion.
 const current=distal.filter(s=>alignedDistal(f,s)).map(s=>s.evidence);
 return {t:f.t,aspect:f.aspect,points:[...base.values()],faceRoll:faceRollProxy(f,face),distal:current,clinicalValidated:false};
}
