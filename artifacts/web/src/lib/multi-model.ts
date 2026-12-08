import { usable, type Frame, type Point, type XY } from "./regional-core.ts";
import {isIndependentPose,type SecondaryKind} from "./movenet-adapter.ts";

/** Research-only, image-plane consensus. Scores are model agreement, not clinical confidence. */
export type ModelSample = { source: Frame; candidates: Point[][] };
export type ConsensusPoint = { id: number; point: XY; state: "agreed" | "primary-only" | "disagreed"; independent?: boolean };
export type Consensus = { t: number; points: ConsensusPoint[]; agreed: number; compared: number; disagreed: number; status: "unavailable" | "ambiguous" | "stale" | "compared"; models?: SecondaryKind[]; independentAgreed?: number };
const anchors = [11, 12, 23, 24];
const ids = [0,7,8,11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32];
const distance = (a: XY, b: XY, aspect: number) => Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const torso = (f: Frame): number | null => {
  if (!Number.isFinite(f.aspect) || f.aspect <= 0 || !anchors.every(i => usable(f.image[i]))) return null;
  const [a,b,c,d] = anchors.map(i=>f.image[i]!);
  const scale = distance({x:(a!.x+b!.x)/2,y:(a!.y+b!.y)/2},{x:(c!.x+d!.x)/2,y:(c!.y+d!.y)/2},f.aspect);
  return scale >= .06 ? scale : null;
};
export function compareModels(f: Frame, sample: ModelSample | null): Consensus {
  const primary: ConsensusPoint[] = ids.flatMap(id => {
    const p=f.image[id]; return usable(p) ? [{id,point:{x:p.x,y:p.y},state:"primary-only" as const}] : [];
  });
  const fallback = (status: Consensus["status"]): Consensus => ({t:f.t,points:primary,agreed:0,compared:0,disagreed:0,status});
  const scale=torso(f);
  if (!sample || scale===null || !Number.isFinite(f.t)) return fallback("unavailable");
  const s=sample.source, ss=torso(s);
  if (ss===null || !Number.isFinite(s.t) || f.t<s.t || f.t-s.t>250 || Math.abs(f.aspect-s.aspect)>.01 ||
      Math.abs(scale-ss)>ss*.12 || !anchors.every(i=>distance(f.image[i]!,s.image[i]!,f.aspect)<=ss*.08)) return fallback("stale");
  // A separate model may see multiple people. Never pick an arbitrary first result.
  const matches=sample.candidates.filter(c=>anchors.every(i=>usable(c[i]) && distance(c[i]!,s.image[i]!,s.aspect)<=ss*.18));
  if(matches.length!==1) return fallback(matches.length>1?"ambiguous":"unavailable");
  const candidate=matches[0]!;
  let agreed=0, compared=0, disagreed=0;
  const points=primary.map(p=>{
    const old=s.image[p.id], q=candidate[p.id], g=f.image[p.id]!;
    // Do not extrapolate the specialist's old absolute point when a joint is moving.
    if(!usable(old)||!usable(q)||distance(old,g,f.aspect)>ss*.06) return p;
    compared++;
    const error=distance(old,q,f.aspect);
    if(error>ss*.12){disagreed++;return {...p,state:"disagreed" as const};}
    agreed++;
    const w=.25, dx=(q.x-old.x)*w,dy=(q.y-old.y)*w;
    const n=Math.hypot(dx*f.aspect,dy), cap=ss*.025, k=n>cap?cap/n:1;
    const point={x:g.x+dx*k,y:g.y+dy*k};
    if(point.x<0||point.x>1||point.y<0||point.y>1) return {...p,state:"agreed" as const};
    return {...p,point,state:"agreed" as const};
  });
  return {t:f.t,points,agreed,compared,disagreed,status:"compared"};
}

/** Combine only source-aligned observations. Related model variants never count as independent votes.
 * An explicit disagreement is not overwritten by a majority. No hidden point is reconstructed. */
export function arbitrateModels(f:Frame,samples:ReadonlyArray<{kind:SecondaryKind;sample:ModelSample}>):Consensus{
  const primary=compareModels(f,null);
  const evaluated=samples.map(({kind,sample})=>({kind,result:compareModels(f,sample)}));
  const active=evaluated.filter(e=>e.result.status==="compared"&&e.result.compared>0);
  if(!active.length){
    const status=evaluated.some(e=>e.result.status==="ambiguous")?"ambiguous":evaluated.some(e=>e.result.status==="stale")?"stale":"unavailable";
    return {...primary,status,models:[],independentAgreed:0};
  }
  const maps=active.map(e=>({kind:e.kind,points:new Map(e.result.points.map(p=>[p.id,p] as const))}));
  let agreed=0,disagreed=0,compared=0,independentAgreed=0;
  const points=primary.points.map(p=>{
    const observations=maps.flatMap(e=>{const q=e.points.get(p.id);return q&&q.state!=="primary-only"?[{kind:e.kind,q}]:[];});
    if(!observations.length)return p;
    compared++;
    if(observations.some(e=>e.q.state==="disagreed")){disagreed++;return {...p,state:"disagreed" as const};}
    agreed++;
    const independent=observations.some(e=>isIndependentPose(e.kind));
    if(independent)independentAgreed++;
    // Average within model family first, so no variants of one architecture gain extra votes.
    const groups=[observations.filter(e=>!isIndependentPose(e.kind)),observations.filter(e=>isIndependentPose(e.kind))].filter(g=>g.length);
    const means=groups.map(g=>({x:g.reduce((v,e)=>v+e.q.point.x,0)/g.length,y:g.reduce((v,e)=>v+e.q.point.y,0)/g.length}));
    return {...p,state:"agreed" as const,independent,point:{x:means.reduce((v,q)=>v+q.x,0)/means.length,y:means.reduce((v,q)=>v+q.y,0)/means.length}};
  });
  return {t:f.t,points,agreed,compared,disagreed,status:"compared",models:active.map(e=>e.kind),independentAgreed};
}
