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
 if(d&&observedPoint(d))return {point:d,nativeFallback:false};
 return strong(p)&&strong(q)?{point:q,nativeFallback:true}:null;
}
