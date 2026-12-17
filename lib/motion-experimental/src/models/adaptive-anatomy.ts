/** Day 9B: independent experimental visibility-aware measurement epochs.
 * Never substitutes a different limb into an existing trajectory or changes the engine. */
import {measureFrame,type BioFrame,type BioPose} from './biomechanics.ts';
import {exerciseMeasurementProfile} from './exercise-profiles.ts';
import {estimateViewpoint} from './viewpoint-evidence.ts';
import {analyseSelectedContinuity} from './anatomical-continuity.ts';
import {LIMB_RESEARCH_POLICY,type SelectedLimbSample} from './limb-reliability.ts';

type Side='left'|'right';
type Context={generation:number;exerciseId:string;width:number;height:number};
type Channel=SelectedLimbSample['channel'];
type Sample=ReturnType<typeof measureFrame>[number];
type End='occlusion-release'|'context-change'|'end-of-input';
type Epoch={side:Side;context:Context;startFrame:number;endFrame:number;endReason:End;samples:SelectedLimbSample[];orientationCompatible:number;orientationUnknown:number};
export const ADAPTIVE_RESEARCH_POLICY=Object.freeze({acquireFrames:3,releaseAlternateOnlyFrames:3,projectedRatio:1.25,minDtMs:10,maxDtMs:250});
function primary(f:BioFrame):BioPose|undefined {
 const ix=f.observations.flatMap((o,i)=>o.role==='primary'?[i]:[]);
 const p=ix.length===1?f.anatomy[ix[0]!]:undefined;
 return p&&p.modelId==='mp-pose-full'&&p.frameId===f.frameId&&p.t===f.t&&Number.isSafeInteger(f.frameId)&&f.frameId>=0&&Number.isFinite(f.t)&&Number.isSafeInteger(f.generation)&&f.generation>=0&&!!f.exerciseId&&Number.isSafeInteger(p.imageWidth)&&p.imageWidth>0&&Number.isSafeInteger(p.imageHeight)&&p.imageHeight>0?p:undefined;
}
function usable(s:Sample|undefined):s is Sample&{value:number;segments:number[]}{
 return !!s&&s.value!==null&&Number.isFinite(s.value)&&s.value>=0&&s.value<=180&&!!s.segments&&s.segments.length===2&&s.segments.every(x=>Number.isFinite(x)&&x>=15);
}
function prefer(l:Sample|undefined,r:Sample|undefined):Side|null{
 if(usable(l)&&!usable(r))return 'left';
 if(usable(r)&&!usable(l))return 'right';
 if(!usable(l)||!usable(r))return null;
 const a=Math.min(...l.segments),b=Math.min(...r.segments),ratio=ADAPTIVE_RESEARCH_POLICY.projectedRatio;
 return a>=b*ratio?'left':b>=a*ratio?'right':null;
}
const same=(a:Context,b:Context)=>a.generation===b.generation&&a.exerciseId===b.exerciseId&&a.width===b.width&&a.height===b.height;
function row(frames:readonly BioFrame[],view:string,channel:Channel){
 const epochs:Epoch[]=[];
 let active:Epoch|undefined,context:Context|undefined,last:BioFrame|undefined,prev:BioFrame|undefined;
 let pending:Side|null=null,streak=0,alternateStreak=0,releaseSide:Side|undefined;
 let selected=0,unassigned=0,missing=0,invalid=0,conflict=0,unknownOrientation=0,alternateOnly=0,releases=0,handoffs=0;
 const close=(reason:End)=>{if(active){active.endReason=reason;active=undefined;}};
 const reset=()=>{pending=null;streak=0;alternateStreak=0;};
 const append=(f:BioFrame,value:number|null)=>{
   if(!active)return;
   const c=active.context;
   active.samples.push({channel,runIndex:epochs.length-1,side:active.side,frameId:f.frameId,t:f.t,generation:c.generation,exerciseId:c.exerciseId,imageWidth:c.width,imageHeight:c.height,value});
   // Invalid/out-of-order samples break the series but must not rewind the displayed epoch boundary.
   if(Number.isSafeInteger(f.frameId)&&f.frameId>active.endFrame)active.endFrame=f.frameId;
 };
 for(const f of frames){
   const p=primary(f);
   if(!p){invalid++;append(f,null);reset();prev=undefined;continue;}
   const next={generation:f.generation,exerciseId:f.exerciseId,width:p.imageWidth,height:p.imageHeight};
   if(!context||!same(context,next)){close('context-change');context=next;last=undefined;prev=undefined;releaseSide=undefined;reset();}
   if(last&&(f.frameId<=last.frameId||f.t<=last.t)){invalid++;append(f,null);reset();prev=undefined;continue;}
   const dt=prev?f.t-prev.t:0;
   const adjacent=!!prev&&f.frameId===prev.frameId+1&&dt>=LIMB_RESEARCH_POLICY.minDtMs&&dt<=LIMB_RESEARCH_POLICY.maxDtMs;
   if(!adjacent)reset();
   prev=f;last=f;
   const v=estimateViewpoint(f).view;
   const expected=view==='front'?'front-or-back':'side';
   // Operator-supplied view remains mandatory. Unknown automatic evidence
   // is not corroboration; an explicitly incompatible estimate withholds this sample.
   if(v==='unknown')unknownOrientation++;
   else if(v!==expected){conflict++;append(f,null);reset();continue;}
   const m=measureFrame(f,view),l=m.find(x=>x.id==='left '+channel),r=m.find(x=>x.id==='right '+channel);
   if(!active){
     const candidate=prefer(l,r);
     if(candidate!==pending)streak=0;
     pending=candidate;streak=candidate?streak+1:0;
     if(!candidate||streak<ADAPTIVE_RESEARCH_POLICY.acquireFrames){unassigned++;continue;}
     active={side:candidate,context:next,startFrame:f.frameId,endFrame:f.frameId,endReason:'end-of-input',samples:[],orientationCompatible:0,orientationUnknown:0};
     epochs.push(active);
     if(releaseSide&&candidate!==releaseSide)handoffs++;
     releaseSide=undefined;reset();
   }
   const chosen=active.side==='left'?l:r,other=active.side==='left'?r:l;
   if(usable(chosen)){selected++;if(v==='unknown')active.orientationUnknown++;else active.orientationCompatible++;alternateStreak=0;append(f,chosen.value);continue;}
   missing++;append(f,null);
   if(usable(other)){alternateOnly++;alternateStreak++;}else alternateStreak=0;
   if(alternateStreak>=ADAPTIVE_RESEARCH_POLICY.releaseAlternateOnlyFrames){
     releaseSide=active.side;releases++;close('occlusion-release');reset();
   }
 }
 close('end-of-input');
 const summaries=epochs.map(e=>{
   const q=analyseSelectedContinuity(e.samples,false);
   return {side:e.side,context:e.context,startFrame:e.startFrame,endFrame:e.endFrame,endReason:e.endReason,
     orientationCompatible:e.orientationCompatible,orientationUnknown:e.orientationUnknown,offered:q.offered,selected:q.selectedObserved,accepted:q.accepted,intervals:q.intervals,segments:q.segments,longestSegment:q.longestSegment,
     jumpWithheld:q.jumpWithheld,identityWithheld:q.identityWithheld,invalidWithheld:q.invalidWithheld};
 });
 return {channel,delivered:frames.length,selected,unassigned,missing,invalid,conflict,unknownOrientation,alternateOnly,releases,handoffs,epochs:summaries,
   accepted:summaries.reduce((n,e)=>n+e.accepted,0),intervals:summaries.reduce((n,e)=>n+e.intervals,0)};
}
export function summariseAdaptiveAnatomy(frames:readonly BioFrame[],view:string){
 const id=frames[0]?.exerciseId??null;
 const mixed=!!id&&frames.some(f=>f.exerciseId!==id);
 const profile=id&&!mixed?exerciseMeasurementProfile(id):undefined;
 const targets=profile?.targets.filter(t=>t.view===view)??[];
 return {exerciseId:mixed?null:id,view,delivered:frames.length,policy:ADAPTIVE_RESEARCH_POLICY,
   status:mixed?'mixed-exercise':!id?'no-frames':!profile?'unknown-exercise':!profile.targets.length?'unsupported':!targets.length?'view-withheld':'research-only',
   rows:targets.map(t=>row(frames,view,t.channel))};
}
