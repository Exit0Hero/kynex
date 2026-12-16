/** Day 10B: selected primary pose, diagnostic only. No camera, worker, counting or clinical output. */
import type { PoseFrame } from "@kynex/motion";
import type { orchestration } from "@kynex/motion-experimental";
type EvidenceFrame = Parameters<typeof orchestration.summariseMeasurementConfidence>[0][number];
export type ResearchView = "front" | "side" | "unknown";
export const SESSION_WINDOW = 60;
const JOINTS = [
  [11,"left_shoulder"], [12,"right_shoulder"], [13,"left_elbow"], [14,"right_elbow"],
  [15,"left_wrist"], [16,"right_wrist"], [23,"left_hip"], [24,"right_hip"],
  [25,"left_knee"], [26,"right_knee"], [27,"left_ankle"], [28,"right_ankle"],
] as const;
function observed(p: PoseFrame["image"][number] | undefined) {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1 &&
    typeof p.visibility === "number" && Number.isFinite(p.visibility) && p.visibility>=0.5 &&
    (!("presence" in p) || p.presence === undefined || (typeof p.presence==="number" && p.presence>=0.5));
}
export function sessionEvidence(frameId: number, generation: number, exerciseId: string, t: number, width: number, height: number,
  native: PoseFrame | null | undefined, checked: PoseFrame | null | undefined): EvidenceFrame {
  const base = {frameId,generation,exerciseId,t,anatomy:[],observations:[]};
  if (!native || !checked || native.t !== checked.t || !Number.isFinite(t) ||
    !Number.isSafeInteger(width) || width<=0 || !Number.isSafeInteger(height) || height<=0 ||
    !Number.isFinite(native.aspect) || Math.abs(native.aspect-width/height)>0.01 ||
    native.image.length!==33 || checked.image.length!==33) return base;
  const modelId = "mp-pose-full";
  const points=JOINTS.flatMap(([i,id])=>{
    const p=native.image[i], q=checked.image[i];
    if (!p || !q) return [];
    // No substituted coordinate, interpolated point, inferred visibility or hidden joint.
    const ok=observed(p)&&observed(q)&&p.x===q.x&&p.y===q.y;
    return [{id:"body."+id,x:p.x,y:p.y,modelId,space:"image-normalized",status:ok?"observed":"uncertain"}];
  });
  return {...base,anatomy:[{frameId,t,modelId,imageWidth:width,imageHeight:height,points}],observations:[{role:"primary"}]};
}
export class SessionEvidenceWindow {
  private frames: EvidenceFrame[] = [];
  private generation=0;
  private frameId=0;
  private context="";
  private lastT=-Infinity;
  private lastReport=-Infinity;
  reset() { this.frames=[];this.generation++;this.frameId=0;this.context="";this.lastT=-Infinity;this.lastReport=-Infinity; }
  add(context:string,exerciseId:string,t:number,width:number,height:number,native:PoseFrame|null|undefined,checked:PoseFrame|null|undefined): readonly EvidenceFrame[] | null {
    if (!Number.isFinite(t)) {this.reset();return null;}
    const key=context+"|"+exerciseId+"|"+width+"x"+height;
    if (key!==this.context || t-this.lastT>250 || t<=this.lastT) {this.reset();this.context=key;}
    this.lastT=t;
    this.frames.push(sessionEvidence(this.frameId++,this.generation,exerciseId,t,width,height,native,checked));
    if(this.frames.length>SESSION_WINDOW)this.frames.shift();
    if(t-this.lastReport<1000)return null;
    this.lastReport=t;
    return this.frames.slice();
  }
}
