/** Unified exercise-camera evidence, separate from clinical decisions and rep counting. */
import type { PoseFrame } from "@kynex/motion";
import type { orchestration } from "@kynex/motion-experimental";
type EvidenceFrame = Parameters<typeof orchestration.summariseMeasurementConfidence>[0][number];
export type ResearchView = "front" | "side" | "unknown";
export const SESSION_WINDOW = 60;
/** Exact schema IDs for the 33 MediaPipe pose outputs. Finger points are approximate, not hand-model output. */
export const POSE_IDS = [
 "face.nose","face.left_eye_inner","face.left_eye","face.left_eye_outer","face.right_eye_inner","face.right_eye","face.right_eye_outer","body.left_ear","body.right_ear","face.left_mouth_corner","face.right_mouth_corner",
 "body.left_shoulder","body.right_shoulder","body.left_elbow","body.right_elbow","body.left_wrist","body.right_wrist",
 "hand.left_pinky_mcp","hand.right_pinky_mcp","hand.left_index_mcp","hand.right_index_mcp","hand.left_thumb_ip","hand.right_thumb_ip",
 "body.left_hip","body.right_hip","body.left_knee","body.right_knee","body.left_ankle","body.right_ankle","body.left_heel","body.right_heel","body.left_foot_index","body.right_foot_index"
] as const;
function worldObserved(p:PoseFrame["image"][number]|undefined) {
 return !!p&&[p.x,p.y,p.z].every(Number.isFinite)&&typeof p.visibility==="number"&&Number.isFinite(p.visibility)&&p.visibility>=.5;
}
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
    !Number.isFinite(native.aspect) || checked.aspect!==native.aspect || Math.abs(native.aspect-width/height)>0.01 ||
    native.image.length!==33 || checked.image.length!==33) return base;
  const modelId = "mp-pose-full";
  const suspect = new Set([...(native as PoseFrame & {suspect?:number[]}).suspect??[], ...(checked as PoseFrame & {suspect?:number[]}).suspect??[]]);
  const points=POSE_IDS.flatMap((id,i)=>{
    const p=native.image[i], q=checked.image[i];
    if (!p || !q) return [];
    const ok=!suspect.has(i)&&observed(p)&&observed(q)&&p.x===q.x&&p.y===q.y;
    const image={id,x:p.x,y:p.y,z:p.z,modelId,space:"image-normalized",status:ok?"observed":"uncertain"};
    const w=native.world[i],v=checked.world[i];
    if(!w||!v)return [image];
    // Model-estimated world coordinates are kept separate, only when the image anchor is also observed.
    const worldOk=ok&&worldObserved(w)&&worldObserved(v)&&w.x===v.x&&w.y===v.y&&w.z===v.z;
    return [image,{id,x:w.x,y:w.y,z:w.z,modelId,space:"world-metric-hip-centred",status:worldOk?"observed":"uncertain"}];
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
  private readonly reportPeriodMs:number;
  constructor(reportPeriodMs=1000) {this.reportPeriodMs=reportPeriodMs;}
  reset() { this.frames=[];this.generation++;this.frameId=0;this.context="";this.lastT=-Infinity;this.lastReport=-Infinity; }
  add(context:string,exerciseId:string,t:number,width:number,height:number,native:PoseFrame|null|undefined,checked:PoseFrame|null|undefined): readonly EvidenceFrame[] | null {
    if (!Number.isFinite(t)) {this.reset();return null;}
    const key=context+"|"+exerciseId+"|"+width+"x"+height;
    if (key!==this.context || t-this.lastT>250 || t<=this.lastT) {this.reset();this.context=key;}
    this.lastT=t;
    this.frames.push(sessionEvidence(this.frameId++,this.generation,exerciseId,t,width,height,native,checked));
    if(this.frames.length>SESSION_WINDOW)this.frames.shift();
    if(t-this.lastReport<this.reportPeriodMs)return null;
    this.lastReport=t;
    return this.frames.slice();
  }
}
