/** Day 8C: exercise-specific research measurement profiles; not patient exercise prescriptions. */
import type { BioFrame } from './biomechanics.ts';
import { summariseAnatomicalContinuity } from './anatomical-continuity.ts';

type Channel='knee flexion'|'elbow flexion'|'hip flexion proxy'|'shoulder abduction proxy';
type View='front'|'side';
type Target={readonly channel:Channel;readonly purpose:'primary-proxy'|'supporting-proxy';readonly view:View;readonly excursions:boolean};
type Profile={readonly id:string;readonly targets:readonly Target[];readonly limitation:string};
const target=(channel:Channel,view:View,purpose:Target['purpose']='primary-proxy',excursions=false):Target=>Object.freeze({channel,view,purpose,excursions});
const knee=(excursions=false)=>target('knee flexion','side','primary-proxy',excursions);
const hip=()=>target('hip flexion proxy','side','supporting-proxy');
const kneeSupport=()=>target('knee flexion','side','supporting-proxy');
const profile=(id:string,targets:Target[],limitation:string):Profile=>Object.freeze({id,targets:Object.freeze(targets),limitation});
export const EXERCISE_MEASUREMENT_PROFILES:readonly Profile[]=Object.freeze([
  profile('neck-rotation',[],'Head yaw requires a separately validated orientation measurement.'),
  profile('neck-side-bend',[],'Head-to-shoulder inclination is not a validated neck ROM measurement.'),
  profile('chin-tuck',[],'Head translation relative to the torso needs a dedicated measurement.'),
  profile('shoulder-shrug',[],'Shoulder elevation is not an arm joint-angle proxy.'),
  profile('shoulder-flexion',[],'Sagittal shoulder flexion is not the frontal abduction proxy.'),
  profile('shoulder-abduction',[target('shoulder abduction proxy','front','primary-proxy',true)],'Projected arm-to-trunk angle only; not absolute ROM or bilateral symmetry.'),
  profile('elbow-flexion',[target('elbow flexion','side','primary-proxy',true)],'Research side view differs from the patient exercise front-view instruction.'),
  profile('forward-bend',[hip()],'Hip projection is supporting evidence only; not spinal flexion or reach distance.'),
  profile('side-bend',[],'Lateral trunk flexion requires a dedicated trunk measurement.'),
  profile('trunk-rotation',[],'Axial trunk rotation cannot be inferred from the available plane angles.'),
  profile('back-extension',[hip()],'Unsigned hip projection cannot distinguish spinal extension.'),
  profile('bird-dog',[],'Contralateral arm/leg reach and trunk stability require dedicated channels.'),
  profile('glute-bridge',[hip(),kneeSupport()],'Supporting joint projections only; not pelvis lift, extension direction or floor clearance.'),
  profile('straight-leg-raise',[hip(),kneeSupport()],'Supporting joint projections only; not leg elevation relative to the floor.'),
  profile('sit-to-stand',[knee(),hip()],'Knee motion proxy only; seat contact and standing completion are unmeasured.'),
  profile('squat',[knee(true),hip()],'Research side view only; no front depth, bilateral symmetry, form or actual repetition claim.'),
  profile('hip-abduction',[],'A dedicated frontal-plane hip abduction angle is needed.'),
  profile('marching',[],'Alternating leg lifts require side-specific phase logic and a dedicated view profile.'),
  profile('hip-extension',[hip()],'Unsigned hip projection cannot establish extension direction.'),
  profile('forward-lunge',[knee(),hip()],'Selected knee projection only; not proof of the stepping/lead leg, balance or foot placement.'),
  profile('calf-raise',[],'Heel elevation needs a dedicated validated foot/scale measurement.'),
  profile('seated-knee-extension',[knee()],'Projected knee flexion describes extension geometry, not clinical ROM or completion.'),
  profile('hamstring-curl',[knee()],'Projected knee flexion only; thigh stability is not assessed.'),
  profile('single-leg-stance',[],'Balance duration, support foot and sway need dedicated validation.'),
  profile('plank',[],'Hold duration and whole-body alignment need dedicated validation.'),
  // 18 Dec 2026: the eleven exercises moved from tap counting to the camera. No research measurement yet for any of them
  // (they are counted by the camera's rep rule only), so none claims a channel.
  profile('squats-foam-pad',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('ball-squats',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('wall-push-ups',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('glutes-all-fours-foam-pads',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('lower-traps-wall-band',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('lower-traps-ball',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('lats-light-band',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('rows-medium-band',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('side-walking',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('corner-stretch',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
  profile('hamstring-stretch-belt',[],'No dedicated research measurement yet; counted by the camera\'s rep rule only.'),
]);
const byId=new Map(EXERCISE_MEASUREMENT_PROFILES.map(p=>[p.id,p]));
export function exerciseMeasurementProfile(id:string):Profile|undefined {return byId.get(id);}
const POINTS:Readonly<Record<Channel,readonly string[]>>=Object.freeze({
 'knee flexion':Object.freeze(['hip','knee','ankle']),
 'elbow flexion':Object.freeze(['shoulder','elbow','wrist']),
 'hip flexion proxy':Object.freeze(['shoulder','hip','knee']),
 'shoulder abduction proxy':Object.freeze(['hip','shoulder','elbow']),
});
export const PROFILE_RESEARCH_POLICY=Object.freeze({minAcceptedFraction:.5,minConsecutiveSamples:3});
/** Coverage is evaluated per independent locked-side context, never pooled across sides or runs.
 *  Existing Day 8B excursion gates remain unchanged; unsupported or insufficient
 *  observations do not produce a profile-level excursion result. */
export function summariseExerciseIntelligence(frames:readonly BioFrame[],view:string) {
  const exerciseId=frames[0]?.exerciseId??null;
  const mixed=!!exerciseId&&frames.some(f=>f.exerciseId!==exerciseId);
  const p=exerciseId&&!mixed?exerciseMeasurementProfile(exerciseId):undefined;
  const base={exerciseId:mixed?null:exerciseId,view,delivered:frames.length,policy:PROFILE_RESEARCH_POLICY};
  if(!p)return {...base,status: mixed?'mixed-exercise' as const:exerciseId?'unknown-exercise' as const:'no-frames' as const,limitation:'No single supported exercise context.',targets:[]};
  const suitable=p.targets.filter(t=>t.view===view);
  const continuity=suitable.length?summariseAnatomicalContinuity(frames,view):null;
  const targets=p.targets.map(t=>{
    const requiredLandmarks={left:POINTS[t.channel].map(n=>'body.left_'+n),right:POINTS[t.channel].map(n=>'body.right_'+n)};
    const row=continuity?.rows.find(r=>r.id===t.channel);
    const runs=t.view===view?(row?.runs??[]).map(r=>{
      const coverage=r.offered>0?r.accepted/r.offered:0;
      const adequate=r.side!==null&&coverage>=PROFILE_RESEARCH_POLICY.minAcceptedFraction&&r.longestSegment>=PROFILE_RESEARCH_POLICY.minConsecutiveSamples;
      return {side:r.side,context:r.context,offered:r.offered,selected:r.selectedObserved,accepted:r.accepted,coverage,
        longestSegment:r.longestSegment,intervals:r.intervals,jumpWithheld:r.jumpWithheld,status:adequate?'observed' as const:'insufficient' as const,
        excursionCandidates:adequate&&t.excursions&&r.cycleEnabled?r.cycles.length:null,
        interrupted:adequate&&t.excursions&&r.cycleEnabled?r.interrupted:null};
    }):[];
    return {...t,requiredLandmarks,runs,unassignedFrames:frames.length-runs.reduce((n,r)=>n+r.offered,0),status:t.view!==view?'view-withheld' as const:runs.some(r=>r.status==='observed')?'observed' as const:'insufficient' as const};
  });
  const status=p.targets.length===0?'unsupported' as const:suitable.length===0?'view-withheld' as const:
    targets.some(t=>t.purpose==='primary-proxy'&&t.status==='observed')?'observed-primary-proxy' as const:
    targets.some(t=>t.purpose==='primary-proxy')?'insufficient-primary-proxy' as const:
    targets.some(t=>t.status==='observed')?'observed-supporting-only' as const:'insufficient-supporting-only' as const;
  return {...base,status,limitation:p.limitation,targets};
}
