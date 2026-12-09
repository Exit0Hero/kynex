import type { Consensus } from "./multi-model.ts";
import type { AnatomicalSnapshot } from "./anatomical-state.ts";
/** Patient-facing visual confidence only; not a clinical or measurement confidence score. */
export type VisualPoint={x:number;y:number;visibility?:number;presence?:number};
export function visibleJoint(p:VisualPoint|undefined):p is VisualPoint{
  return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&
    typeof p.visibility==="number"&&Number.isFinite(p.visibility)&&p.visibility>=.6&&p.visibility<=1&&
    (p.presence===undefined||(Number.isFinite(p.presence)&&p.presence>=.6&&p.presence<=1));
}
export const COACH_JOINTS=[0,7,8,11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32] as const;
export const COACH_LINKS:readonly (readonly [number,number])[]=[[7,11],[8,12],[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[27,31],[24,26],[26,28],[28,32]];
export function drawCoachJoints(ctx:CanvasRenderingContext2D,points:readonly VisualPoint[],current:readonly VisualPoint[],at:(p:VisualPoint)=>{x:number;y:number},width:number,state:"good"|"fault"|"idle",focus:readonly number[],consensus?:Consensus|null,anatomy?:AnatomicalSnapshot|null){
  const agreement=new Map(consensus?.status==="compared"?consensus.points.map(p=>[p.id,p] as const):[]);
  const unified=new Map(anatomy?.points.map(p=>[p.id,p] as const)??[]);
  const map=(id:number)=>{
    const p=points[id],raw=current[id],c=agreement.get(id);
    if(!visibleJoint(p)||!visibleJoint(raw))return null;
    // Apply only the bounded correction from a frame-matched observation to the smoothed screen pose.
    // A disagreement is recorded in diagnostics, not a missing limb. Only an independent
    // model may refine the visual joint; never substitute 2D into world coordinates.
    if(anatomy){
      const u=unified.get(id);
      // Crop-only changes remain diagnostic until real-device validation.
      if(u?.source==="independent-pose"&&!u.disputed){
        const corrected={...p,x:p.x+u.point.x-u.primary.x,y:p.y+u.point.y-u.primary.y};
        if(visibleJoint(corrected))return at(corrected);
      }
      return at(p);
    }
    if(c?.state==="agreed"&&c.independent===true){
      const corrected={...p,x:p.x+c.point.x-raw.x,y:p.y+c.point.y-raw.y};
      if(visibleJoint(corrected))return at(corrected);
    }
    return at(p);
  };
  const r=Math.max(3,Math.min(8,width/95)); const relevant=new Set(focus);
  ctx.save();
  try{
    ctx.lineCap="round";ctx.lineWidth=Math.max(1,width/400);ctx.strokeStyle="rgba(255,255,255,.8)";ctx.setLineDash([1,Math.max(4,width/85)]);
    for(const [a,b] of COACH_LINKS){const p=map(a),q=map(b);if(!p||!q)continue;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();}
    ctx.setLineDash([]);
    for(const id of COACH_JOINTS){const p=map(id);if(!p)continue;
      ctx.beginPath();ctx.arc(p.x,p.y,relevant.has(id)?r:r*.72,0,2*Math.PI);
      ctx.fillStyle=state==="fault"&&relevant.has(id)?"#ffb65c":state==="good"?"#42efa8":"#e8fff5";
      ctx.fill();ctx.strokeStyle="rgba(10,55,38,.9)";ctx.lineWidth=Math.max(1.5,r*.3);ctx.stroke();
    }
  }finally{ctx.restore();}
}
