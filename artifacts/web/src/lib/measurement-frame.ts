import type { Frame, Point } from "./regional-core.ts";
import type { Consensus } from "./multi-model.ts";

/** Preserve the original world geometry; no cross-model 3D inference.
 * Only explicit missing/cropped/disputed observations are invalidated.
 * This is an experimental measurement gate, not a calibrated confidence score. */
export function observationValid(p:Point|undefined):boolean{
  return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&
    typeof p.visibility==="number"&&Number.isFinite(p.visibility)&&p.visibility>=.2&&p.visibility<=1&&
    (p.presence===undefined||(Number.isFinite(p.presence)&&p.presence>=.5&&p.presence<=1));
}
export function measurementFrame(raw:Frame,filtered:Frame,consensus?:Consensus|null):Frame{
  const disputed=new Set(consensus?.t===raw.t&&consensus.status==="compared"?consensus.points.filter(p=>p.state==="disagreed").map(p=>p.id):[]);
  const invalid=(i:number)=>!observationValid(raw.image[i])||disputed.has(i);
  return {...filtered,image:filtered.image.map((p,i)=>invalid(i)?{...p,visibility:0,presence:0}:p),
    world:filtered.world.map((p,i)=>invalid(i)?{...p,visibility:0}:p)};
}
