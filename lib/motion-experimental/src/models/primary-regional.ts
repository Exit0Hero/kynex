/** Native-pose regional proxies, without fabricating regional specialist observations. */
import type { BioFrame } from "./biomechanics.ts";
import {footPitch} from "./regional-reliability.ts";
import {relativeHeadTilt} from "./regional-evidence.ts";
export function summarisePrimaryRegional(frames:readonly BioFrame[],view:string){
 let left=0,right=0,head=0;
 for(const f of frames){
   const indices=f.observations.flatMap((o,i)=>o.role==="primary"?[i]:[]);
   const p=indices.length===1?f.anatomy[indices[0]!]:undefined;
   if(!p||p.frameId!==f.frameId||p.t!==f.t)continue;
   const pose={...p,points:[...p.points]};
   if(footPitch(pose,"left",view).value!==null)left++;
   if(footPitch(pose,"right",view).value!==null)right++;
   if(relativeHeadTilt(pose,view).value!==null)head++;
 }
 return {delivered:frames.length,feet:{left,right},head,handFaceSpecialists:"unavailable" as const};
}
