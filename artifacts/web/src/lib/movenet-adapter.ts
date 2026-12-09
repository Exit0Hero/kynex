import type { Point } from "./regional-core.ts";
export type SecondaryKind="lite"|"heavy"|"lightning"|"thunder"|"rtmpose"|"rtmw"|"hand";
export const isRTM=(kind:SecondaryKind):kind is "rtmpose"|"rtmw"=>kind==="rtmpose"||kind==="rtmw";
export const isIndependentPose=(kind:SecondaryKind)=>kind==="lightning"||kind==="thunder";
// COCO 17 -> MediaPipe 33. Unsupported landmarks remain explicitly unavailable.
export const COCO_TO_MEDIAPIPE=[0,2,5,7,8,11,12,13,14,15,16,23,24,25,26,27,28] as const;
export type Letterbox={size:number;x:number;y:number;width:number;height:number};
export function letterbox(width:number,height:number,size:number):Letterbox{
  if(![width,height,size].every(n=>Number.isFinite(n)&&n>0))throw Error("Invalid MoveNet image geometry");
  const scale=Math.min(size/width,size/height);
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  return {size,x:Math.floor((size-w)/2),y:Math.floor((size-h)/2),width:w,height:h};
}
/** Output is 17 triples (y,x,score) normalized to the padded square.
 * No 3D inference: z is NaN and this adapter is diagnostic only. */
export function decodeMoveNet(values:ArrayLike<number>,box:Letterbox):Point[]{
  if(values.length!==51)throw Error("Unexpected MoveNet output");
  const empty=():Point=>({x:NaN,y:NaN,z:NaN,visibility:0});
  const out=Array.from({length:33},empty);
  for(let i=0;i<17;i++){
    const y=(Number(values[i*3])*box.size-box.y)/box.height;
    const x=(Number(values[i*3+1])*box.size-box.x)/box.width;
    const score=Number(values[i*3+2]);
    if(![x,y,score].every(Number.isFinite)||x<0||x>1||y<0||y>1||score<0||score>1)continue;
    out[COCO_TO_MEDIAPIPE[i]!]={x,y,z:NaN,visibility:score};
  }
  return out;
}
/** Alternate verification models; escalate only after a comparable Lightning observation.
 * At most one secondary inference is dispatched per capture; a failed model is removed by caller. */
export class SecondarySchedule{
  private last:SecondaryKind|null=null;
  private thunderDue=false;
  private lastThunder=-Infinity;
  private heavyDue=false;
  private lastHeavy=-Infinity;
  private lastRTM=-Infinity;
  private lastWhole=-Infinity;
  private wholeDue=false;
  private lastHand=-Infinity;
  choose(available:readonly SecondaryKind[],t:number):SecondaryKind|null{
    let kind:SecondaryKind|null=null;
    const whole=this.wholeDue;this.wholeDue=false;
    const heavy=this.heavyDue;this.heavyDue=false; // escalation is consumed, never queued across a cooldown
    if(heavy&&available.includes("heavy")&&t-this.lastHeavy>=30000){kind="heavy";this.lastHeavy=t;}
    else if(this.thunderDue&&available.includes("thunder")&&t-this.lastThunder>=10000){kind="thunder";this.thunderDue=false;this.lastThunder=t;}
    else if(whole&&available.includes("rtmw")&&t-this.lastWhole>=30000){kind="rtmw";this.lastWhole=t;}
    else if(available.includes("hand")&&t-this.lastHand>=4000){kind="hand";this.lastHand=t;}
    else if(available.includes("rtmpose")&&t-this.lastRTM>=8000){kind="rtmpose";this.lastRTM=t;}
    else if(available.includes("lightning")&&this.last!=="lightning")kind="lightning";
    else if(available.includes("lite"))kind="lite";
    else if(available.includes("lightning"))kind="lightning";
    else if(available.includes("thunder"))kind="thunder";
    else if(available.includes("rtmw")&&t-this.lastWhole>=30000){kind="rtmw";this.lastWhole=t;}
    this.last=kind;return kind;
  }
  observe(kind:SecondaryKind,compared:number,disagreed:number){
    if(kind==="rtmpose"&&compared>=4)this.wholeDue=true;
    if(compared<4||disagreed/compared<.25)return;
    if(kind==="lightning")this.thunderDue=true;
    if(kind==="thunder")this.heavyDue=true;
  }
  clearEvidence(){this.thunderDue=false;this.heavyDue=false;this.wholeDue=false;}
  reset(){this.last=null;this.thunderDue=false;this.lastThunder=-Infinity;this.heavyDue=false;this.lastHeavy=-Infinity;this.lastRTM=-Infinity;this.lastWhole=-Infinity;this.wholeDue=false;this.lastHand=-Infinity;}
}
