/** Reject isolated, extreme limb distortions. Never reconstruct or move a joint.
 * Thresholds are conservative experimental heuristics, not clinical anatomy limits. */
type Point = { x: number; y: number; z: number; visibility?: number; presence?: number };
type Frame = { t: number; aspect: number; image: Point[]; world: Point[] };
type Link = { length: number; n: number; t: number; x: number; y: number; wx: number; wy: number; wz: number };
const LINKS = [[11,13],[12,14],[13,15],[14,16],[23,25],[24,26],[25,27],[26,28]] as const;
const good = (p: Point | undefined): p is Point => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) &&
  Number.isFinite(p.visibility ?? 1) && (p.visibility ?? 1) >= .65 && Number.isFinite(p.presence ?? 1) && (p.presence ?? 1) >= .5;

export class PoseIntegrity {
  private links = new Map<number, Link>();
  private lastT: number | null = null;
  private aspect = 0;
  reset() { this.links.clear(); this.lastT = null; this.aspect = 0; }
  apply<T extends Frame>(frame: T): T {
    if (!Number.isFinite(frame.t) || !Number.isFinite(frame.aspect) || frame.aspect <= 0) { this.reset(); return frame; }
    if (this.lastT !== null && (frame.t <= this.lastT || frame.t-this.lastT >= 500 || Math.abs(frame.aspect-this.aspect) > .01)) this.reset();
    this.lastT = frame.t; this.aspect = frame.aspect;
    const {image,world,aspect,t} = frame;
    const torso = [[11,23],[12,24]].flatMap(([a,b]) => {
      const p=image[a!],q=image[b!];return good(p)&&good(q)?[Math.hypot((p.x-q.x)*aspect,p.y-q.y)]:[];
    }).filter(v=>v>=.025);
    if (!torso.length) return frame;
    const scale=torso.reduce((s,v)=>s+v,0)/torso.length;
    const rejected=new Set<number>();
    for (const [parent,child] of LINKS) {
      const p=image[parent],q=image[child],a=world[parent],b=world[child];
      if (rejected.has(parent) || !good(p)||!good(q)||!good(a)||!good(b)) continue;
      const x=(q.x-p.x)*aspect,y=q.y-p.y,wx=b.x-a.x,wy=b.y-a.y,wz=b.z-a.z;
      const len=Math.hypot(wx,wy,wz);
      if (len < .015) continue;
      const prev=this.links.get(child);
      if (!prev || t-prev.t>=500) { this.links.set(child,{length:len,n:1,t,x,y,wx,wy,wz});continue; }
      const ratio=len/prev.length;
      const imageJump=Math.hypot(x-prev.x,y-prev.y)/scale;
      const worldJump=Math.hypot(wx-prev.wx,wy-prev.wy,wz-prev.wz)/prev.length;
      // A fast rotation can move a limb substantially while preserving length. Do not reject that.
      const extreme = (ratio>2.2 || ratio<.35) && worldJump>1.2 && (imageJump>.65 || ratio>3.5);
      if (prev.n>=6 && extreme) { rejected.add(child); continue; }
      // Avoid adapting the baseline rapidly to aberrant length estimates.
      const length = ratio>=.65 && ratio<=1.55 ? .95*prev.length+.05*len : prev.length;
      this.links.set(child,{length,n:Math.min(prev.n+1,60),t,x,y,wx,wy,wz});
    }
    if (!rejected.size) return frame;
    return {...frame,image:image.map((p,i)=>rejected.has(i)?{...p,visibility:0}:p),world:world.map((p,i)=>rejected.has(i)?{...p,visibility:0}:p)};
  }
}
