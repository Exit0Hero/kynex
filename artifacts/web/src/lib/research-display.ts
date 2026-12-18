/** Day 10C. Display-only fallback for current, confirmed-by-guards native landmarks. */
import type { PoseFrame } from "@kynex/motion";
import { observedPoint } from "./camera-continuity.ts";
type P=PoseFrame["image"][number];
export type DrawJoint={point:P; nativeFallback:boolean};
const same=(a:PoseFrame,b:PoseFrame)=>Number.isFinite(a.t)&&a.t===b.t&&Number.isFinite(a.aspect)&&a.aspect>0&&a.aspect===b.aspect;
function strong(p:P|undefined):p is P {
 return !!p && observedPoint(p) && typeof p.visibility==="number" && p.visibility>=.5;
}
export function researchDrawJoint(display:PoseFrame|null,checked:PoseFrame|null|undefined,native:PoseFrame|null|undefined,i:number):DrawJoint|null {
 if(!checked||!native||!same(checked,native)||!Number.isSafeInteger(i)||i<0||i>=33)return null;
 const p=native.image[i],q=checked.image[i];
 // Respect the existing guards. Never display unchecked, replaced, off-frame or hidden coordinates.
 if(!p||!q||!observedPoint(p)||!observedPoint(q)||p.x!==q.x||p.y!==q.y)return null;
 const d=display&&same(display,checked)?display.image[i]:undefined;
 if(d&&observedPoint(d)){
   // During fast reaches cap visual trailing against the same checked observation.
   // A smooth blend avoids snapping at the threshold. Never extrapolate.
   const distance=Math.hypot((p.x-d.x)*checked.aspect,p.y-d.y);
   const limit = [15,16,27,28].includes(i) ? .01 : .03;
   if(distance>limit && (p.visibility??0)>=.8 && (q.visibility??0)>=.8){
     const blend=1-limit/distance;
     return {point:{...d,x:d.x+blend*(q.x-d.x),y:d.y+blend*(q.y-d.y)},nativeFallback:false};
   }
   return {point:d,nativeFallback:false};
 }
 return strong(p)&&strong(q)?{point:q,nativeFallback:true}:null;
}
