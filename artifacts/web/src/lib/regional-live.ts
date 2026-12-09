import {anchors,cropFor,remap,metrics,matchedFace,TemporalGate,diagnosticCue,groups,type Frame,type FaceSample,type Region,type XY} from './regional-core.ts';
import type {Request,Reply} from './regional-face.worker.ts';
import { RegionalBody } from './regional-body-live.ts';
import { MultiModelLive } from './multi-model-live.ts';
import { anatomicalSnapshot, type AnatomicalSnapshot } from './anatomical-state.ts';
import { MotionCycle, SQUAT_CYCLE, ANGLE_CYCLE, type CycleSnapshot, type Verification } from './motion-cycle.ts';
import { FUSION_LINKS } from './regional-fusion.ts';
import { SpecialistScheduler, type Specialist } from './specialist-scheduler.ts';
import { MovementEvidenceSession, type MovementEvidence } from './movement-evidence.ts';
import { regionOf } from './regional-refinement.ts';
import { MovementSession, supportsMovement, type MotionSnapshot } from './regional-movement.ts';
const snapshots=new WeakMap<HTMLVideoElement,{frame:Frame;face:XY[]|null;status:string;cue:string;body:RegionalBody|null;movement:MotionSnapshot|null;multi:MultiModelLive;evidence:MovementEvidence;anatomy:AnatomicalSnapshot;cycle:CycleSnapshot|null}>();
/** One session, one frame in flight. The global pose and face crop share a frozen source image.
 * Does not publish to the patient tracker, save images or send network requests other than model assets. */
export class RegionalLive {
  private worker:Worker|null=null; private ready=false;private dead=false;private timer:number|null=null;
  private seq=0;private next=0;private pending:(Omit<FaceSample,'points'>&{id:number;invalid?:boolean})|null=null;
  private face:FaceSample|null=null;private gate=new TemporalGate();private canvas=document.createElement('canvas');
  private status='Face specialist standby';
  private faceEnabled=false;private faceStarted=false;private faceLoading=false;
  private body:RegionalBody|null=null;
  private movement:MovementSession;
  private multi:MultiModelLive;
  private evidence:MovementEvidenceSession;
  private cycle:MotionCycle|null;
  constructor(enableFace:boolean,exercise=''){this.multi=new MultiModelLive(exercise);this.movement=new MovementSession(exercise);this.evidence=new MovementEvidenceSession(exercise);this.cycle=exercise==='squat'?new MotionCycle(SQUAT_CYCLE):supportsMovement(exercise)?new MotionCycle(ANGLE_CYCLE):null;this.faceEnabled=enableFace;if(!enableFace){const region=regionOf(exercise);if(region)this.body=new RegionalBody(region);this.status='Global pose diagnostics';}}
  private startFace(){if(!this.faceEnabled||this.faceStarted)return;this.faceStarted=true;this.faceLoading=true;this.status='Face specialist loading';try{this.worker=new Worker(new URL('./regional-face.worker.ts',import.meta.url));
    this.worker.onmessage=({data:m}:MessageEvent<Reply>)=>this.receive(m);
    this.worker.onerror=()=>this.fail('Face specialist unavailable');
    this.worker.postMessage({type:'init',base:location.origin} satisfies Request);this.arm(20000);
  }catch{this.fail('Face specialist unavailable');}}
  private arm(ms:number){this.disarm();this.timer=window.setTimeout(()=>this.fail('Face specialist timed out'),ms);}
  private disarm(){if(this.timer!==null)clearTimeout(this.timer);this.timer=null;}
  private fail(status:string){this.faceStarted=true;this.faceLoading=false;this.disarm();this.worker?.terminate();this.worker=null;this.ready=false;this.dead=true;this.face=null;this.pending=null;this.status=status;}
  private receive(m:Reply){if(this.dead)return;if(m.type==='error'){this.fail('Face specialist unavailable');return;}
    if(m.type==='ready'){this.faceLoading=false;this.disarm();this.ready=true;this.status='Face specialist ready';return;}
    const p=this.pending;if(!p||m.id!==p.id)return;this.disarm();this.pending=null;
    const points=m.points?.map(q=>remap(p.crop,q));
    const nose=points?.[0], anchor=p.anchors[0];
    const associated=!!nose&&!!anchor&&Math.hypot((nose.x-anchor.x)*p.aspect,nose.y-anchor.y)<=Math.min(p.crop.width*p.aspect,p.crop.height)*.20;
    this.face=!p.invalid&&associated&&points&&points.length===12&&points.every((q):q is XY=>q!==null)?{...p,points}:null;
    this.status=this.face?`Face specialist ${Math.round(m.inferMs)} ms`:'Face not located';
  }
  private scheduler=new SpecialistScheduler();
  private selected:Specialist|null=null;
  observePrimary(t:number,elapsed:number){this.scheduler.observePrimary(t,elapsed);}
  capture(video:HTMLVideoElement,t:number):HTMLCanvasElement|null {
    this.selected=null;
    if(typeof OffscreenCanvas==='undefined')return null;
    const selected=this.scheduler.admit(t,[
      {kind:'multi',ready:this.multi.canStart()||this.multi.due(t),busy:this.multi.busy(),cold:this.multi.canStart()},
      {kind:'body',ready:!!this.body&&(this.body.canStart()||this.body.due(t)),busy:!!this.body?.busy(),cold:this.body?.canStart()??false},
      {kind:'face',ready:this.faceEnabled&&(!this.faceStarted||(this.ready&&t>=this.next)),busy:this.faceLoading||!!this.pending,cold:!this.faceStarted},
    ]);
    if(!selected)return null;
    // Initialization consumes the same exclusive slot as inference. It never
    // takes a camera capture, and waits until primary cadence has stabilized.
    if(selected==='multi'&&this.multi.canStart()){this.multi.start();return null;}
    if(selected==='body'&&this.body?.canStart()){this.body.start();return null;}
    if(selected==='face'&&!this.faceStarted){this.startFace();return null;}
    try{if(!video.videoWidth||!video.videoHeight)return null;
      if(this.canvas.width!==video.videoWidth)this.canvas.width=video.videoWidth;
      if(this.canvas.height!==video.videoHeight)this.canvas.height=video.videoHeight;
      const ctx=this.canvas.getContext('2d');if(!ctx)return null;ctx.drawImage(video,0,0);
      this.selected=selected;return this.canvas;
    }catch{return null;}
  }
  publish(video:HTMLVideoElement,f:Frame|null,exercise:string,source:HTMLCanvasElement|null){
    const selected=this.selected;this.selected=null;
    this.multi.publish(f,selected==='multi'?source:null);
    this.body?.publish(f,selected==='body'?source:null);
    source=selected==='face'?source:null;
    const movement=supportsMovement(exercise)?this.movement.update(f):null;
    const evidence=this.evidence.update(f,f?this.multi.consensus(f.t):null);
    if(!f){this.cycle?.update(null);this.gate.reset();this.face=null;if(this.pending)this.pending.invalid=true;snapshots.delete(video);return;}
    const a=anchors(f),crop=cropFor(f,'head');
    if(source&&a&&crop&&this.worker&&this.ready&&!this.pending){let bitmap:ImageBitmap|null=null;try{
      const c=new OffscreenCanvas(256,256),ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
      ctx.drawImage(source,crop.x*source.width,crop.y*source.height,crop.width*source.width,crop.height*source.height,0,0,256,256);
      bitmap=c.transferToImageBitmap();const id=++this.seq;
      this.pending={id,t:f.t,aspect:f.aspect,crop,anchors:a};this.next=f.t+400;
      this.worker.postMessage({type:'frame',id,image:bitmap,ts:f.t} satisfies Request,[bitmap]);bitmap=null;this.arm(2000);
    }catch{bitmap?.close();this.fail('Face capture unavailable');}}
    const m=metrics(f),stable=this.gate.update(f.t,exercise.startsWith('neck-')||exercise==='chin-tuck'?m.relativeNeckYawProxy!==null:cropFor(f,'trunk')!==null);
    const face=matchedFace(this.face,f);
    const anatomy=anatomicalSnapshot(f,this.multi.consensus(f.t),this.body?.snapshot(f.t)??null,face,this.multi.distalSamples());
    const ids=exercise.startsWith('neck-')?[7,8,11,12]:[11,12,23,24];
    const c=this.multi.consensus(f.t);
    const verification:Verification=exercise==='squat'?evidence.verification:c?.status==='compared'&&c.points.some(p=>ids.includes(p.id)&&p.state==='disagreed')?'disputed':c?.status==='compared'&&ids.every(id=>c.points.some(p=>p.id===id&&p.independent===true&&p.state==='agreed'))?'corroborated':'primary';
    const cycle=this.cycle?.update({t:f.t,aspect:f.aspect,value:exercise==='squat'?evidence.depth:movement?.change??null,verification,compensation:movement?movement.change===null?null:movement.cue.startsWith('Check '):null})??null;
    snapshots.set(video,{frame:f,face,status:this.status,cue:diagnosticCue(exercise,stable,m),body:this.body,movement,multi:this.multi,evidence,anatomy,cycle});
  }
  stop(video:HTMLVideoElement|null){this.evidence.reset();this.cycle?.reset();this.multi.stop();this.movement.reset();this.body?.stop();this.body=null;this.fail('Stopped');this.gate.reset();if(video)snapshots.delete(video);this.canvas.width=0;this.canvas.height=0;}
}
export function regionalCycle(video:HTMLVideoElement,t:number){const s=snapshots.get(video);return s?.frame.t===t?s.cycle:null;}
export function regionalAnatomy(video:HTMLVideoElement,t:number){const s=snapshots.get(video);return s?.frame.t===t?s.anatomy:null;}
export function regionalMovementEvidence(video:HTMLVideoElement,t:number){const s=snapshots.get(video);return s?.frame.t===t?s.evidence:null;}
export function regionalConsensus(video:HTMLVideoElement,t:number){return snapshots.get(video)?.multi.consensus(t)??null;}
export function drawRegional(ctx:CanvasRenderingContext2D,video:HTMLVideoElement,w:number,h:number,vw:number,vh:number,mirror:boolean){
  const s=snapshots.get(video);if(!s)return false;
  const scale=Math.min(w/vw,h/vh),dw=vw*scale,dh=vh*scale,ox=(w-dw)/2,oy=(h-dh)/2;
  const at=(p:XY)=>({x:ox+(mirror?1-p.x:p.x)*dw,y:oy+p.y*dh});
  const colors:Record<Region,string>={head:'#f9b848',arms:'#65c8ff',trunk:'#81e6ae',legs:'#cda8ff'};
  ctx.save();try{ctx.lineWidth=Math.max(1,w/320);ctx.setLineDash([5,5]);
    for(const k of Object.keys(groups) as Region[]){const r=cropFor(s.frame,k);if(!r)continue;ctx.strokeStyle=colors[k];const p=at({x:mirror?r.x+r.width:r.x,y:r.y});ctx.strokeRect(p.x,p.y,r.width*dw,r.height*dh);}
    ctx.setLineDash([]);ctx.fillStyle='#f9b848';for(const p of s.face??[]){const q=at(p);ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2,w/260),0,2*Math.PI);ctx.fill();}
    // Render exactly one anatomical graph, not a second body skeleton or consensus dots.
    const points=new Map(s.anatomy.points.map(p=>[p.id,p]));
    ctx.lineWidth=Math.max(1,w/320);ctx.strokeStyle='rgba(220,245,255,.8)';
    for(const [a,b] of FUSION_LINKS){const p=points.get(a),q=points.get(b);if(!p||!q)continue;const u=at(p.point),v=at(q.point);ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.stroke();}
    for(const p of points.values()){const q=at(p.point);ctx.fillStyle=p.disputed?'#ffb65c':p.source==='independent-pose'?'#76f5bd':p.source==='regional-crop'?'#ff81da':'#dcf5ff';ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2,w/260),0,2*Math.PI);ctx.fill();}
    const bodyStatus=s.body?.status;
    const multiStatus=s.multi.status;
    const m=metrics(s.frame),fmt=(n:number|null)=>n===null?'--':`${Math.round(n)} deg`;
    const font=Math.max(11,Math.min(20,w/35));ctx.font=`${font}px sans-serif`;const lines=['Research only | '+s.status,s.cue,`Neck yaw proxy: ${fmt(m.relativeNeckYawProxy)} | Trunk: ${fmt(m.trunkYawProxy)}`,`Face roll proxy: ${fmt(s.anatomy.faceRoll)} | Knee L/R: ${fmt(m.leftKneeProjected)} / ${fmt(m.rightKneeProjected)}`];
    if(s.movement){
      const m=s.movement;
      lines.splice(1,lines.length-1,m.cue);
      if(m.change!==null){
        lines.push(m.label+' '+fmt(m.change)+' | peak '+fmt(m.excursion));
        lines.push('Phase '+m.phase+' | excursion rate '+(m.speed===null?'--':Math.round(m.speed)+' deg/s'));
        lines.push(m.compensationLabel+': '+fmt(m.compensation));
      }
    }
    if(bodyStatus)lines.push(bodyStatus);
    lines.push(multiStatus);
    lines.push('Unified graph '+s.anatomy.points.length+' landmarks | refined '+s.anatomy.points.filter(p=>p.source!=='primary').length);
    for(const e of s.anatomy.distal)lines.push(e.side+' '+e.source+' source '+Math.round(s.frame.t-e.t)+' ms | wrist '+fmt(e.wristAngle)+' | ankle '+fmt(e.ankleAngle));
    if(s.evidence.phase!=='unsupported'){
      const e=s.evidence, pct=(n:number|null)=>n===null?'--':Math.round(n*100)+'%';
      lines.push('Projected evidence | '+e.verification);
      lines.push('Hip drop '+pct(e.depth)+' | foot drift '+pct(e.footDrift));
      lines.push('Knee width ratio '+(e.kneeWidthRatio?.toFixed(2)??'--')+' | lean '+fmt(e.trunkLean));
    }
    if(s.cycle){const c=s.cycle;lines.push('Research cycles '+c.total+' | '+c.phase);}
    ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(0,h-font*(lines.length+1),w,font*(lines.length+1));ctx.fillStyle='white';for(let i=0;i<lines.length;i++)ctx.fillText(lines[i]!,5,h-font*(lines.length-i)+3,w-10);
  }finally{ctx.restore();}
  return true;
}
