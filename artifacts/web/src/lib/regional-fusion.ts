import { usable, type Frame, type XY } from './regional-core.ts';
import { currentRefinement, type Refinement } from './regional-refinement.ts';

/** Research-only 2D fusion. Never changes the global PoseFrame or combines crop-local world coordinates.
 * Relative segment checks use the current global estimate, not clinical bone lengths or ground truth. */
export const FUSION_LINKS: readonly (readonly [number,number])[] = [
  [0,7],[0,8],[7,11],[8,12],[11,12],[11,13],[13,15],[12,14],[14,16],
  [11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[29,31],[27,31],
  [24,26],[26,28],[28,30],[30,32],[28,32],
];
export type FusedPoint = { id:number; point:XY; source:'global'|'blended' };
export type FusionFrame = { t:number; points:FusedPoint[]; matched:number; blended:number; rejected:number };
const xy=(p:XY):XY=>({x:p.x,y:p.y});
const dist=(a:XY,b:XY,aspect:number)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const finiteXY=(p:XY)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const ids=[0,7,8,11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32];
const LIMIT=.12;
const CORRECTION=.045;
const WEIGHT=.35;

type Correction = {delta:XY; global:XY};
/** Filter only the crop correction, never the current global motion. Missing/expired samples immediately fall back.
 * No extrapolation and no invented landmarks. The correction bounds are engineering heuristics, not accuracy estimates. */
export class RegionalFusion {
  private prev=new Map<number,Correction>();
  private t:number|null=null;
  private aspect:number|null=null;
  reset(){this.prev.clear();this.t=null;this.aspect=null;}
  update(f:Frame,r:Refinement|null):FusionFrame {
    if(!Number.isFinite(f.t)||!Number.isFinite(f.aspect)||f.aspect<=0){this.reset();return {t:f.t,points:[],matched:0,blended:0,rejected:0};}
    const dt=this.t===null?Infinity:f.t-this.t;
    if(dt<=0||dt>100||this.aspect===null||Math.abs(this.aspect-f.aspect)>.01)this.reset();
    this.t=f.t;this.aspect=f.aspect;
    const base=new Map<number,XY>();
    for(const id of ids){const p=f.image[id];if(usable(p))base.set(id,xy(p));}
    const matched=currentRefinement(r,f);
    const proposal=new Map<number,Correction>();
    if(r&&Number.isFinite(r.scale)&&r.scale>0){
      for(const p of matched){
        const g=base.get(p.id);if(!g||!finiteXY(p.point)||!FUSION_LINKS.some(([a,b])=>(a===p.id&&base.has(b))||(b===p.id&&base.has(a))))continue;
        let d={x:(p.point.x-g.x)*WEIGHT,y:(p.point.y-g.y)*WEIGHT};
        const n=Math.hypot(d.x*f.aspect,d.y),cap=r.scale*CORRECTION;
        if(n>cap){d={x:d.x*cap/n,y:d.y*cap/n};}
        const prev=this.prev.get(p.id);
        // Reset the correction on local motion or a discontinuity; never retain an old absolute point.
        if(prev&&dt>0&&dt<=100&&dist(g,prev.global,f.aspect)<=r.scale*.04){
          const a=1-Math.exp(-dt/60);
          d={x:prev.delta.x+(d.x-prev.delta.x)*a,y:prev.delta.y+(d.y-prev.delta.y)*a};
        }
        const m=Math.hypot(d.x*f.aspect,d.y);
        if(m>cap){d={x:d.x*cap/m,y:d.y*cap/m};}
        if(finiteXY({x:g.x+d.x,y:g.y+d.y}))proposal.set(p.id,{delta:d,global:g});
      }
    }
    const at=(id:number):XY|undefined=>{const g=base.get(id),p=proposal.get(id);return g&&p?{x:g.x+p.delta.x,y:g.y+p.delta.y}:g;};
    // Revert both adjusted endpoints of an inconsistent edge; recheck adjacent edges after each pass.
    // Each pass removes >=1 proposal, so terminates in <= number of points. Unseen edges are not invented.
    while(proposal.size){
      const remove=new Set<number>();
      for(const [a,b] of FUSION_LINKS){
        const ga=base.get(a),gb=base.get(b),pa=at(a),pb=at(b);
        if(!ga||!gb||!pa||!pb||(!proposal.has(a)&&!proposal.has(b)))continue;
        const l=dist(ga,gb,f.aspect),newL=dist(pa,pb,f.aspect);
        if(l<.012||Math.abs(newL-l)>l*LIMIT+1e-10){if(proposal.has(a))remove.add(a);if(proposal.has(b))remove.add(b);}
      }
      if(!remove.size)break;
      for(const id of remove)proposal.delete(id);
    }
    const points=[...base].map(([id,p]):FusedPoint=>({id,point:at(id)??p,source:proposal.has(id)?'blended':'global'}));
    this.prev=proposal;
    return {t:f.t,points,matched:matched.length,blended:proposal.size,rejected:matched.length-proposal.size};
  }
}
/** All three points come from a single fused snapshot; no world/2D mixing. */
export function fusedAngle(f:FusionFrame,aspect:number,a:number,b:number,c:number):number|null {
  if(!Number.isFinite(aspect)||aspect<=0)return null;
  const p=f.points.find(q=>q.id===a)?.point,q=f.points.find(q=>q.id===b)?.point,r=f.points.find(q=>q.id===c)?.point;
  if(!p||!q||!r)return null;
  const ux=(p.x-q.x)*aspect,uy=p.y-q.y,vx=(r.x-q.x)*aspect,vy=r.y-q.y;
  const l=Math.hypot(ux,uy)*Math.hypot(vx,vy);
  if(!Number.isFinite(l)||l<.0009)return null;
  return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/l)))*180/Math.PI;
}
