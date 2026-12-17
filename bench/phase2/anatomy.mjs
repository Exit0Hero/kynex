import {angle3} from '../../lib/motion-experimental/src/geometry.ts';
import {reliable} from '../../lib/motion-experimental/src/movement.ts';

// Independent side availability for replay QA. Never substitute an opposite limb.
export function jointEvidence(f,exercise,side) {
  const base = exercise==='squat' ? [23,25,27] : exercise==='shoulder-abduction' ? [23,11,13] : null;
  if(!base || !f || !['left','right'].includes(side)) return null;
  const ids=base.map(k=>k+(side==='right'?1:0));
  if(!reliable(f,ids) || ids.some(k=>f.suspect?.includes(k))) return null;
  const points=ids.map(k=>f.world[k]);
  if(points.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite))) return null;
  const [a,b,c]=points;
  const len=p=>Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z);
  if(Math.min(len(a),len(c))<1e-5) return null;
  const degrees=angle3(a,b,c);
  return Number.isFinite(degrees)?degrees:null;
}
export function anatomy(frames,exercise) {
  if(!['squat','shoulder-abduction'].includes(exercise)) return null;
  return Object.fromEntries(['left','right'].map(side=>{
    const values=frames.map(f=>jointEvidence(f,exercise,side)).filter(Number.isFinite).sort((a,b)=>a-b);
    return [side,{observed:values.length,total:frames.length,
      p05Deg:values[Math.floor(values.length*.05)]??null,p95Deg:values[Math.floor(values.length*.95)]??null}];
  }));
}
