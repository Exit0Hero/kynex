/** Day 9C: explainable research evidence grades, not statistical confidence or clinical accuracy. */
import {measureFrame,type BioFrame,type BioPose} from './biomechanics.ts';
import {exerciseMeasurementProfile,PROFILE_RESEARCH_POLICY} from './exercise-profiles.ts';
import {summariseAdaptiveAnatomy} from './adaptive-anatomy.ts';
type Side='left'|'right';
type Grade='supported'|'limited'|'withheld';
type Blocker='invalid-primary'|'out-of-order'|'missing-landmark'|'duplicate-landmark'|'uncertain-landmark'|'nonfinite-landmark'|'off-frame-landmark'|'short-projected-segment'|'invalid-angle'|'observed';
const BLOCKERS=['invalid-primary','out-of-order','missing-landmark','duplicate-landmark','uncertain-landmark','nonfinite-landmark','off-frame-landmark','short-projected-segment','invalid-angle','observed'] as const;
const TRIPLETS={
 'knee flexion':['hip','knee','ankle'],
 'elbow flexion':['shoulder','elbow','wrist'],
 'hip flexion proxy':['shoulder','hip','knee'],
 'shoulder abduction proxy':['hip','shoulder','elbow'],
} as const;
type Channel=keyof typeof TRIPLETS;
export const MEASUREMENT_EVIDENCE_POLICY=Object.freeze({minimumCoverage:PROFILE_RESEARCH_POLICY.minAcceptedFraction,minimumConsecutive:PROFILE_RESEARCH_POLICY.minConsecutiveSamples});
const counts=()=>Object.fromEntries(BLOCKERS.map(k=>[k,0])) as Record<Blocker,number>;
function primary(f:BioFrame):BioPose|undefined {
 const ids=f.observations.flatMap((o,i)=>o.role==='primary'?[i]:[]);
 const p=ids.length===1?f.anatomy[ids[0]!]:undefined;
 return p&&p.modelId==='mp-pose-full'&&p.frameId===f.frameId&&p.t===f.t&&Number.isSafeInteger(f.frameId)&&f.frameId>=0&&Number.isFinite(f.t)&&Number.isSafeInteger(f.generation)&&f.generation>=0&&!!f.exerciseId&&Number.isSafeInteger(p.imageWidth)&&p.imageWidth>0&&Number.isSafeInteger(p.imageHeight)&&p.imageHeight>0?p:undefined;
}
function diagnose(f:BioFrame,p:BioPose,view:string,channel:Channel,side:Side):Blocker {
 const points=TRIPLETS[channel].map(n=>p.points.filter(q=>q.id==='body.'+side+'_'+n&&q.modelId===p.modelId&&q.space==='image-normalized'));
 // Mutually exclusive, deterministic priority; do not count a frame twice.
 if(points.some(q=>q.length>1))return 'duplicate-landmark';
 if(points.some(q=>q.length===0))return 'missing-landmark';
 const [a,b,c]=points.map(q=>q[0]!);
 if([a,b,c].some(q=>q!.status!=='observed'))return 'uncertain-landmark';
 if([a,b,c].some(q=>!Number.isFinite(q!.x)||!Number.isFinite(q!.y)))return 'nonfinite-landmark';
 if([a,b,c].some(q=>q!.x<0||q!.x>1||q!.y<0||q!.y>1))return 'off-frame-landmark';
 const distance=(x:typeof a,y:typeof a)=>Math.hypot((x!.x-y!.x)*p.imageWidth,(x!.y-y!.y)*p.imageHeight);
 if(distance(a,b)<15||distance(b,c)<15)return 'short-projected-segment';
 const m=measureFrame(f,view).find(q=>q.id===side+' '+channel);
 return m?.value!==null&&Number.isFinite(m?.value)&&m!.value!>=0&&m!.value!<=180?'observed':'invalid-angle';
}
function jointAvailability(frames:readonly BioFrame[],view:string,channel:Channel){
 const left=counts(),right=counts();
 let previous:BioFrame|undefined,previousWidth=0,previousHeight=0;
 for(const f of frames){
   const p=primary(f);
   if(!p){left['invalid-primary']++;right['invalid-primary']++;continue;}
   const same=previous&&previous.generation===f.generation&&previous.exerciseId===f.exerciseId&&previousWidth===p.imageWidth&&previousHeight===p.imageHeight;
   if(same&&(f.frameId<=previous!.frameId||f.t<=previous!.t)){left['out-of-order']++;right['out-of-order']++;continue;}
   left[diagnose(f,p,view,channel,'left')]++;right[diagnose(f,p,view,channel,'right')]++;
   previous=f;previousWidth=p.imageWidth;previousHeight=p.imageHeight;
 }
 return {left,right};
}
type Epoch=ReturnType<typeof summariseAdaptiveAnatomy>['rows'][number]['epochs'][number];
export function gradeMeasurementEpoch(e:Epoch){
 const coverage=e.offered>0?e.accepted/e.offered:0;
 const reasons:string[]=[];
 if(coverage<MEASUREMENT_EVIDENCE_POLICY.minimumCoverage)reasons.push('low-accepted-coverage');
 if(e.longestSegment<MEASUREMENT_EVIDENCE_POLICY.minimumConsecutive)reasons.push('insufficient-consecutive-evidence');
 const withheld=reasons.length>0;
 if(e.orientationUnknown>0)reasons.push('orientation-not-confirmed');
 if(e.selected<e.offered)reasons.push('incomplete-selected-coverage');
 if(e.longestSegment<e.accepted)reasons.push('discontinuous-evidence');
 if(e.jumpWithheld>0)reasons.push('jump-withheld');
 if(e.identityWithheld>0||e.invalidWithheld>0)reasons.push('invalid-or-identity-withheld');
 if(e.endReason==='occlusion-release')reasons.push('occlusion-ended-epoch');
 const grade:Grade=withheld||e.identityWithheld>0||e.invalidWithheld>0?'withheld':reasons.length?'limited':'supported';
 return {side:e.side,context:e.context,startFrame:e.startFrame,endFrame:e.endFrame,endReason:e.endReason,offered:e.offered,selected:e.selected,accepted:e.accepted,coverage,longestSegment:e.longestSegment,intervals:e.intervals,orientationCompatible:e.orientationCompatible,orientationUnknown:e.orientationUnknown,jumpWithheld:e.jumpWithheld,grade,reasons};
}
/** Grades are per epoch. No pooling across sides or context, no new rep or angle output. */
export function summariseMeasurementConfidence(frames:readonly BioFrame[],view:string){
 const adaptive=summariseAdaptiveAnatomy(frames,view);
 const profile=adaptive.exerciseId?exerciseMeasurementProfile(adaptive.exerciseId):undefined;
 return {exerciseId:adaptive.exerciseId,view,delivered:frames.length,status:adaptive.status,policy:MEASUREMENT_EVIDENCE_POLICY,
   rows:adaptive.rows.map(row=>{
     const epochs=row.epochs.map(gradeMeasurementEpoch);
     const grade:Grade=epochs.some(e=>e.grade==='supported')?'supported':epochs.some(e=>e.grade==='limited')?'limited':'withheld';
     const reason=epochs.length===0?'no-qualified-limb-epoch':null;
     return {channel:row.channel,purpose:profile?.targets.find(t=>t.channel===row.channel)?.purpose??null,
       delivered:row.delivered,availability:jointAvailability(frames,view,row.channel),selected:row.selected,accepted:row.accepted,
       unassigned:row.unassigned,missing:row.missing,invalid:row.invalid,conflict:row.conflict,grade,reason,epochs};
   })};
}
