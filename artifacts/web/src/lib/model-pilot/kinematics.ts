import type {Person,Sample} from './observations.ts';
/** Image-plane angle only. Not an estimate of true anatomical 3D ROM. */
export function projectedAngle(person:Person,indices:readonly [number,number,number],aspect:number,scoreFloor:number):number|null {
  if(!Number.isFinite(aspect)||aspect<=0||!Number.isFinite(scoreFloor)||new Set(indices).size!==3)throw new Error('invalid angle policy');
  const pts=indices.map(i=>person.points.find(p=>p.index===i));
  if(pts.some(p=>!p||!Number.isFinite(p.score)||p.score<scoreFloor||p.image.some(x=>!Number.isFinite(x)||x<0||x>1)))return null;
  const [a,b,c]=pts.map(p=>p!.image);
  const ux=(a![0]-b![0])*aspect,uy=a![1]-b![1],vx=(c![0]-b![0])*aspect,vy=c![1]-b![1];
  const denom=Math.hypot(ux,uy)*Math.hypot(vx,vy);
  if(denom<=1e-12)return null;
  return Math.atan2(Math.abs(ux*vy-uy*vx),ux*vx+uy*vy)*180/Math.PI;
}
/** A frame reference must be an independent label in the same 2D convention. */
export type AngleReference={clip:string;frame:number;captureMs:number;angleDeg:number};
export function compareReference(samples:readonly Sample[],refs:readonly AngleReference[],measure:(s:Sample)=>number|null){
  const key=(r:Pick<AngleReference,'clip'|'frame'|'captureMs'>)=>JSON.stringify([r.clip,r.frame,r.captureMs]);
  const byKey=new Map<string,Sample>();for(const s of samples){const k=key(s);if(byKey.has(k))throw new Error('duplicate sample');byKey.set(k,s);}
  const seen=new Set<string>();const errors:number[]=[];let signed=0;
  for(const ref of refs){const k=key(ref);if(seen.has(k)||!Number.isFinite(ref.angleDeg)||ref.angleDeg<0||ref.angleDeg>180)throw new Error('invalid reference');seen.add(k);
    const s=byKey.get(k);if(!s||s.status!=='ok'||s.persons.length!==1)continue;
    const m=measure(s);if(m===null||!Number.isFinite(m)||m<0||m>180)continue;
    signed+=m-ref.angleDeg;errors.push(Math.abs(m-ref.angleDeg));
  }
  return {references:refs.length,compared:errors.length,coverage:refs.length?errors.length/refs.length:null,maeDeg:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,biasDeg:errors.length?signed/errors.length:null};
}
