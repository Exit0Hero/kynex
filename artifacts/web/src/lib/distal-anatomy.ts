import {usable,type Frame,type Crop,type XY} from "./regional-core.ts";
import type {RTMPoint} from "./rtm-adapter.ts";

export type Side="left"|"right";
export type HandTarget={side:Side;crop:Crop};
export type DistalEvidence={source:"hand"|"rtmw";t:number;side:Side;wristAngle:number|null;fingerBend:number|null;pinchRatio:number|null;footAxis:number|null;ankleAngle:number|null;clinicalValidated:false};
const ids={left:{elbow:13,wrist:15,fingers:[17,19,21],knee:25,ankle:27,hand:91,foot:17},right:{elbow:14,wrist:16,fingers:[18,20,22],knee:26,ankle:28,hand:112,foot:20}} as const;
const valid=(p:XY|null|undefined):p is XY=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const dist=(a:XY,b:XY,aspect:number)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const midpoint=(a:XY,b:XY):XY=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
function angle(a:XY|null,b:XY|null,c:XY|null,aspect:number):number|null{
 if(!valid(a)||!valid(b)||!valid(c))return null;
 const u={x:(a.x-b.x)*aspect,y:a.y-b.y},v={x:(c.x-b.x)*aspect,y:c.y-b.y};
 const n=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);
 return n>1e-6?Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/n)))*180/Math.PI:null;
}
const primary=(f:Frame,i:number):XY|null=>usable(f.image[i])?f.image[i]!:null;
const frameOK=(f:Frame)=>Number.isFinite(f.t)&&Number.isFinite(f.aspect)&&f.aspect>0;
export const handRelevant=(exercise:string)=>["shoulder-flexion","shoulder-abduction","elbow-flexion","plank","bird-dog","wrist-flexion","wrist-extension","hand-open-close"].includes(exercise);
/** Square, fully visible ROI; do not infer a hand when its identity is ambiguous. */
export function handTarget(f:Frame,side:Side):HandTarget|null{
 if(!frameOK(f))return null;
 const i=ids[side],w=primary(f,i.wrist),e=primary(f,i.elbow);
 const fingers=i.fingers.map(k=>primary(f,k)).filter(valid);
 if(!w||!e||fingers.length<2)return null;
 const forearm=dist(w,e,f.aspect);
 if(forearm<.04)return null;
 const points=[w,...fingers],xs=points.map(p=>p.x*f.aspect),ys=points.map(p=>p.y);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const size=Math.max(maxX-minX,maxY-minY,forearm*.45)*1.9;
 const crop={x:(minX+maxX-size)/2/f.aspect,y:(minY+maxY-size)/2,width:size/f.aspect,height:size};
 if(size<.045||size>.65||crop.x<0||crop.y<0||crop.x+crop.width>1||crop.y+crop.height>1)return null;
 const other=primary(f,ids[side==="left"?"right":"left"].wrist);
 if(other&&other.x>=crop.x&&other.x<=crop.x+crop.width&&other.y>=crop.y&&other.y<=crop.y+crop.height)return null;
 return {side,crop};
}
/** Hand root must match the source-frame wrist; never trust handedness alone. */
export function handEvidence(f:Frame,side:Side,points:readonly (XY|null)[],source:"hand"|"rtmw"="hand"):DistalEvidence|null{
 if(!frameOK(f)||points.length!==21)return null;
 const i=ids[side],w=primary(f,i.wrist),e=primary(f,i.elbow),root=points[0];
 if(!w||!e||!valid(root))return null;
 const scale=dist(w,e,f.aspect);
 if(scale<.04||dist(root,w,f.aspect)>scale*.18)return null;
 const other=primary(f,ids[side==="left"?"right":"left"].wrist);
 if(other&&dist(root,other,f.aspect)<=dist(root,w,f.aspect)+scale*.06)return null;
 const p=(k:number):XY|null=>valid(points[k])?points[k]!:null;
 const middle=p(9),pinky=p(17),index=p(5);
 if(!middle||!pinky||!index)return null;
 const palm=dist(index,pinky,f.aspect);
 if(palm<.012||palm>scale*.9||dist(root,middle,f.aspect)>scale*1.1)return null;
 const bends=[5,9,13,17].map(k=>angle(p(k),p(k+1),p(k+2),f.aspect));
 const all=bends.every((v):v is number=>v!==null);
 const thumb=p(4),tip=p(8);
 return {source,t:f.t,side,wristAngle:angle(e,root,middle,f.aspect),fingerBend:all?180-bends.reduce((a,b)=>a+b,0)/4:null,pinchRatio:thumb&&tip?dist(thumb,tip,f.aspect)/palm:null,footAxis:null,ankleAngle:null,clinicalValidated:false};
}
const responsePoint=(p:RTMPoint|null|undefined):XY|null=>valid(p)&&Number.isFinite(p.response)&&p.response>=.6?p:null;
/** RTMW source-frame evidence only. Raw SimCC responses are not probabilities.
 * Compare feet to the selected primary ankle and reject implausible geometry. */
export function wholebodyEvidence(f:Frame,points:readonly (RTMPoint|null)[]):DistalEvidence[]{
 if(!frameOK(f)||points.length!==133)return [];
 const out:DistalEvidence[]=[];
 for(const side of ["left","right"] as const){
  const i=ids[side],hand=handEvidence(f,side,points.slice(i.hand,i.hand+21).map(responsePoint),"rtmw");
  if(hand)out.push(hand);
  const ankle=primary(f,i.ankle),knee=primary(f,i.knee);
  const big=responsePoint(points[i.foot]),small=responsePoint(points[i.foot+1]),heel=responsePoint(points[i.foot+2]);
  if(!ankle||!knee||!big||!small||!heel)continue;
  const shin=dist(knee,ankle,f.aspect),toe=midpoint(big,small),length=dist(heel,toe,f.aspect);
  if(shin<.05||length<.015||length>shin*.85||dist(heel,ankle,f.aspect)>shin*.45||dist(big,small,f.aspect)>length*.8)continue;
  const opposite=primary(f,ids[side==="left"?"right":"left"].ankle);
  if(opposite&&dist(heel,opposite,f.aspect)<=dist(heel,ankle,f.aspect)+shin*.06)continue;
  out.push({source:"rtmw",t:f.t,side,wristAngle:null,fingerBend:null,pinchRatio:null,footAxis:Math.atan2((toe.x-heel.x)*f.aspect,-(toe.y-heel.y))*180/Math.PI,ankleAngle:angle(knee,ankle,toe,f.aspect),clinicalValidated:false});
 }
 return out;
}
