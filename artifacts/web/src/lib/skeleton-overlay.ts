import { DISPLAY_GAP_MS, observedPoint } from "./camera-continuity.ts";

type Landmark={x:number;y:number;visibility?:number;presence?:number};
type Frame={aspect?:number;image:readonly Landmark[];suspect?:readonly number[]};
type Node={x:number;y:number;strong:boolean;dim:boolean;red:boolean};
export type OverlayState="good"|"fault"|"idle";
const accents={good:"#36efac",fault:"#ffad52",idle:"#f5fffe"};
/** Approved coaching (24 Dec 2026): joints of a confirmed form fault. Never on a low-confidence (dim) joint. */
const FAULT_RED="#ff5757";
const major=[11,12,13,14,15,16,23,24,25,26,27,28];
const feet=[29,30,31,32];
const head=[0,7,8];
type Options={
  mirror:boolean;focus:readonly number[];state:OverlayState;
  raw?:Frame|null;observedOnly?:boolean;fit?:"contain"|"cover";fill?:boolean;
  /** Joints of the confirmed fault to paint red (only the affected segment). */
  faultJoints?:readonly number[];
};

/** All coordinates in backing pixels. Projection mirrors the centred video element. */
export function paintSkeleton(
  ctx:CanvasRenderingContext2D, frame:Frame, edges:ReadonlyArray<readonly [number,number]>,
  o:Options,w:number,h:number,vw:number,vh:number,dpr:number,
): boolean {
  if(![w,h,vw,vh,dpr].every(x=>Number.isFinite(x)&&x>0))return false;
  if(frame.aspect!==undefined && (!Number.isFinite(frame.aspect)||Math.abs(frame.aspect-vw/vh)>.01))return false;
  const scale=o.fit==="cover"||o.fill?Math.max(w/vw,h/vh):Math.min(w/vw,h/vh);
  const dw=vw*scale,dh=vh*scale,ox=(w-dw)/2,oy=(h-dh)/2;
  const focus=new Set(o.focus);
  const fault=new Set(o.faultJoints??[]);
  // Size using the visible preview, so cropping a landscape feed cannot inflate dots.
  const unit=dpr*Math.max(.82,Math.min(1.35,Math.min(w,h,dw,dh)/(390*dpr)));
  const nodes:(Node|null)[]=Array(33).fill(null);
  function project(i:number){
    const p=frame.image[i],raw=o.raw?.image[i];
    if(!p || !observedPoint(p) || frame.suspect?.includes(i) || o.raw?.suspect?.includes(i))return;
    if((o.observedOnly||o.raw) && !observedPoint(raw))return;
    const confidence=Math.min(p.visibility??1,raw?.visibility??1);
    const x=ox+(o.mirror?1-p.x:p.x)*dw,y=oy+p.y*dh;
    if(x<0||y<0||x>w||y>h)return;
    const dim=confidence<.55;
    nodes[i]={x,y,strong:focus.has(i)||(fault.has(i)&&!dim),dim,red:fault.has(i)&&!dim};
  }
  for(const i of major)project(i);
  for(const i of feet)project(i);
  for(const i of head)if(focus.has(i)||fault.has(i))project(i);

  let painted = false;
  ctx.save();
  ctx.lineCap="round";
  ctx.lineJoin="round";
  // A contrast edge keeps the same pose legible against both light and dark clothing.
  // Batch the segments by emphasis instead of issuing two strokes per bone.
  const groups:[Node,Node][][]=[[],[],[],[]];
  for(const [i,j] of edges){
    const a=nodes[i],b=nodes[j];
    if(!a||!b)continue;
    // Skip overlapping endpoints in profile, and keep the ankle-to-toe line uncluttered.
    if((i===27&&j===29)||(i===28&&j===30))continue;
    if((i===29||i===30)&&!a.strong)continue;
    if(Math.hypot(a.x-b.x,a.y-b.y)<unit*3)continue;
    groups[a.dim||b.dim?0:a.red&&b.red?3:a.strong&&b.strong?2:1]!.push([a,b]);
  }
  for(const [level,segments] of groups.entries()){
    if(!segments.length)continue;
    painted = true;
    ctx.beginPath();
    for(const [a,b] of segments){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}
    ctx.globalAlpha=level===0 ? .38 : level===1 ? .76 : 1;
    const width=unit*(level>=2?3.3:1.9);
    ctx.strokeStyle="rgba(6,26,35,.65)";
    ctx.lineWidth=width+unit*1.6;ctx.stroke();
    ctx.strokeStyle=level===3?FAULT_RED:level===2?accents[o.state]:"#e8fbff";
    ctx.lineWidth=width;ctx.stroke();
  }
  // A side view can put the left and right joints in the same place.
  // Paint the strongest observed marker last. Never invent an endpoint.
  const dots=nodes.flatMap((p,i)=>p?[{p,i}]:[]);
  dots.sort((a,b)=>Number(b.p.dim)-Number(a.p.dim)||Number(a.p.strong)-Number(b.p.strong));
  for(const {p,i} of dots){
    if(!p.strong && (i===29||i===30))continue;
    const ankle=i>=29?nodes[i%2?27:28]:null;
    if(ankle&&!p.strong&&Math.hypot(ankle.x-p.x,ankle.y-p.y)<unit*7)continue;
    painted = true;
    const r=unit*(p.strong?5:3.1)*(i<11||i>=29 ? .78 : 1);
    ctx.globalAlpha=p.dim ? .43 : 1;
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
    ctx.fillStyle=p.red?FAULT_RED:p.strong?accents[o.state]:"#f4fcff";ctx.fill();
    ctx.strokeStyle="rgba(4,25,33,.92)";ctx.lineWidth=unit*(p.strong?1.65:1.15);ctx.stroke();
    if(p.strong&&!p.dim){
      ctx.beginPath();ctx.arc(p.x,p.y,r*.36,0,Math.PI*2);
      ctx.fillStyle="#103339";ctx.fill();
    }
  }
  ctx.restore();
  return painted;
}

// Test-engine overlay freshness is deliberately independent of rep/hold timing.
export const MAX_OVERLAY_AGE_MS = 200;
export type OverlayTiming = { t0: number; presentation?: number | null; inferMs: number };

/** Prefer the analysed frame's own presentation time, never metadata from a newer frame.
 * This measures relative preview age, not camera-to-screen or physical motion latency. */
export function overlaySourceTime(timing: OverlayTiming, now: number): number {
  const start = timing.t0;
  if (!Number.isFinite(start) || start < 0 || start > now) return NaN;
  const p = timing.presentation;
  return typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= now
    ? Math.min(start, p) : start;
}
export function overlayFresh(source: number, now: number): boolean {
  return Number.isFinite(source) && Number.isFinite(now) && now >= source && now - source < MAX_OVERLAY_AGE_MS;
}

/** Keep the drawing input separate from the scoring input. Missing or stale results clear the preview. */
export function previewPose<T>(
  measured: T | null, display: T | null | undefined, timing: OverlayTiming | undefined,
  now: number, routed: boolean,
): { frame: T | null; source: number; fresh: boolean } {
  // A routed caller without a frame timestamp may not pretend an old result was captured now.
  const source = routed ? (timing ? overlaySourceTime(timing, now) : NaN) : now;
  const fresh = !routed || overlayFresh(source, now);
  return { frame: fresh && measured !== null ? display ?? measured : null, source, fresh };
}

/** A bounded one-second sample of processing age (not measured sensor/display latency). */
export class OverlayPerformance {
  private since: number | null = null;
  private ages: number[] = [];
  private costs: number[] = [];
  private stale = 0;
  sample(source: number, now: number, inference: number) {
    if (!Number.isFinite(source) || !Number.isFinite(now) || now < source) return null;
    this.since ??= now;
    if (this.ages.length < 240) {
      this.ages.push(now - source);
      this.costs.push(Number.isFinite(inference) && inference >= 0 ? inference : 0);
      if (!overlayFresh(source, now)) this.stale++;
    }
    if (now - this.since < 1000) return null;
    const p95 = (a: number[]) => Math.round(a.sort((x,y) => x-y)[Math.max(0, Math.ceil(a.length*.95)-1)] ?? 0);
    const result = { age: p95(this.ages), inference: p95(this.costs), stale: this.stale, samples: this.ages.length };
    this.ages = []; this.costs = []; this.stale = 0; this.since = now;
    return result;
  }
}

/** A missing camera callback cannot clear a canvas itself. Expire the drawing once. */
export class OverlayLifetime {
  private last:number|null=null;
  private readonly maxAge: number;
  constructor(maxAge = DISPLAY_GAP_MS) { this.maxAge = maxAge; }
  mark(now:number,visible:boolean){this.last=visible && Number.isFinite(now)?now:null;}
  expire(now:number,force=false){
    if(this.last===null || (!force && now-this.last<this.maxAge))return false;
    this.last=null;
    return true;
  }
}
