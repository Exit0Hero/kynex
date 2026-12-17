// Kynex Day 9A benchmark. No source changes, no commit or push. Node 24+; existing dependencies only.
import { existsSync, mkdirSync, readdirSync, realpathSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
const HEAD='e6e4641da7fd41f989efc41dd845797ec6a00b4f';
const VIDEO_BASE_PARENT='6905a68ee5b4fea67f7106c514ac1e67a2716a35';
const BRANCH='feat/movement-intelligence-v1';
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
function verifyCandidate(root){
 assert.equal(git(root,'rev-parse','HEAD'),HEAD,'Wrong accepted Day 8E checkpoint');
 assert.equal(git(root,'branch','--show-current'),BRANCH,'Wrong branch');
 assert.equal(git(root,'rev-parse','origin/'+BRANCH),HEAD,'Remote checkpoint changed');
 assert.equal(git(root,'status','--porcelain','--untracked-files=all'),'','Require clean repository');
}
function compareReplay(a,b){
  assert.equal(Object.keys(a).length,288,'Baseline replay must contain 288 entries');
  assert.equal(Object.keys(b).length,288,'Candidate replay must contain 288 entries');
  const keys=new Set([...Object.keys(a),...Object.keys(b)]);
  const differences=[...keys].filter(k=>{try{assert.deepEqual(a[k],b[k]);return !Object.hasOwn(a,k)||!Object.hasOwn(b,k);}catch{return true;}});
  console.log('Baseline: 288 Candidate: 288 Differences:',differences.length,differences.slice(0,10));
  assert.equal(differences.length,0,'Replay differs');
}
const caseDefs=[1,2].flatMap(s=>['good','bad'].flatMap(label=>['front','side','diagonal'].map(angle=>({id:'subject_'+String(s).padStart(3,'0')+'_squat_'+label+'_'+angle,view:angle==='diagonal'?'unknown':angle}))));
const shoulderModes=['abduction','flexion','press','unconfirmed'];
function manifest(shoulderMode){
 assert.ok(shoulderModes.includes(shoulderMode),'Shoulder mode must be abduction, flexion, press or unconfirmed');
 return ['squat','bicep_curl','shoulder'].flatMap(category=>[1,2].flatMap(subject=>['good','bad'].flatMap(label=>['front','side','diagonal'].map(angle=>{
   const exerciseId=category==='squat'?'squat':category==='bicep_curl'?'elbow-flexion':shoulderMode==='flexion'?'shoulder-flexion':'shoulder-abduction';
   const profileAllowed=category!=='shoulder'||shoulderMode==='abduction'||shoulderMode==='flexion';
   return {id:`subject_${String(subject).padStart(3,'0')}_${category}_${label}_${angle}`,category,subject,label,angle,view:angle==='diagonal'?'unknown':angle,exerciseId,profileAllowed};
 }))));
}
function validateBaseline(b){
  assert.equal(b.checkpoint,VIDEO_BASE_PARENT,'Wrong Day 8E video parent');
  assert.equal(b.candidate,'day8e-uncommitted','Require Day 8E video baseline');
  assert.equal(b.framesRequested,60);assert.equal(b.secondsRequested,8);assert.equal(b.budgetMs,150);
  assert.equal(b.cases.length,12);
  for(const def of caseDefs){const matches=b.cases.filter(c=>c.id===def.id);assert.equal(matches.length,1);const c=matches[0];assert.equal(c.view,def.view);assert.equal(c.status,'observed');assert.equal(c.stats.submitted,60);assert.ok(Number.isInteger(c.stats.delivered)&&c.stats.delivered>0&&c.stats.delivered<=60);}
}
const bands=['front-or-back','front-diagonal-gap','diagonal','diagonal-side-gap','side'];
const matrix=()=>Object.fromEntries(bands.map(a=>[a,Object.fromEntries(bands.map(b=>[b,0]))]));
function geometryValid(vp,delivered) {
  const g=vp.geometry,integer=n=>Number.isInteger(n)&&n>=0;
  const validMatrix=m=>m&&Object.keys(m).length===5&&bands.every(a=>m[a]&&Object.keys(m[a]).length===5&&bands.every(b=>integer(m[a][b])));
  if(!g||!validMatrix(g.pairBands)||!validMatrix(g.boundaryPairs)||![g.paired,g.unavailable,g.boundaryOne,g.boundaryBoth,g.stablePending].every(integer))return false;
  const sum=m=>bands.reduce((n,a)=>n+bands.reduce((v,b)=>v+m[a][b],0),0);
  const gap=b=>b==='front-diagonal-gap'||b==='diagonal-side-gap';
  const both=bands.reduce((n,a)=>n+bands.reduce((v,b)=>v+(gap(a)&&gap(b)?g.boundaryPairs[a][b]:0),0),0);
  if(!bands.every(a=>bands.every(b=>g.boundaryPairs[a][b]<=g.pairBands[a][b]&&((gap(a)||gap(b))||g.boundaryPairs[a][b]===0))))return false;
  return g.paired+g.unavailable===delivered&&g.paired===sum(g.pairBands)&&
    g.paired===(vp.reasons.observed??0)+(vp.reasons.boundary??0)+(vp.reasons.disagreement??0)&&
    g.boundaryOne+g.boundaryBoth===sum(g.boundaryPairs)&&g.boundaryBoth===both&&
    sum(g.boundaryPairs)===(vp.reasons.boundary??0)&&g.stablePending===vp.stable.unknown-vp.raw.unknown&&
    (g.paired===0?g.meanPairDifference===null&&g.maxPairDifference===null:
      Number.isFinite(g.meanPairDifference)&&Number.isFinite(g.maxPairDifference)&&g.meanPairDifference>=0&&g.meanPairDifference<=g.maxPairDifference+1e-9&&g.maxPairDifference<=90);
}
function squatGate(b,c){
  validateBaseline(b);
  const failures=[], perClip=[];const check=(ok,message)=>{if(!ok)failures.push(message);};
  check(c.checkpoint===HEAD&&c.candidate==='day9a-benchmark'&&c.framesRequested===60&&c.secondsRequested===8&&c.budgetMs===150,'Wrong candidate configuration');
  check(c.cases.length===12,'Expected 12 clips');
  let total=0,baseTotal=0;
  const orientationGroups=Object.fromEntries(['front-or-back','diagonal','side'].map(v=>[v,{delivered:0,matched:0,otherStable:0,abstained:0}]));
  const viewClasses=['front-or-back','diagonal','side','unknown'];
  for(const def of caseDefs){
    const prior=b.cases.find(x=>x.id===def.id);baseTotal+=prior.stats.delivered;
    const matches=c.cases.filter(x=>x.id===def.id);
    check(matches.length===1,def.id+': missing or duplicate clip');if(matches.length!==1)continue;
    const x=matches[0],s=x.stats,l=x.limbs,continuity=x.continuity,profile=x.exerciseEvidence,vp=x.viewpoint;
    if(x.status!=='observed'||!s||!l||!continuity||!profile||!vp){failures.push(def.id+': no usable result');continue;}
    check(x.view===def.view&&l.view===def.view,def.id+': wrong view');
    const validDelivered=Number.isInteger(s.delivered)&&s.delivered>0&&s.delivered<=60;
    check(s.submitted===60&&validDelivered&&s.processed===s.delivered&&s.delivered===l.delivered&&s.delivered===x.delivered&&s.superseded+s.delivered===60&&s.errors===0&&s.stale===0&&s.maxConcurrent===1,def.id+': inference accounting or error');
    if(validDelivered)total+=s.delivered;
    check(l.invalidOrder===0,def.id+': invalid frame order');
    const expected=def.view==='side'?['knee flexion','elbow flexion','hip flexion proxy']:def.view==='front'?['shoulder abduction proxy']:[];
    check(JSON.stringify(l.rows.map(r=>r.id))===JSON.stringify(expected),def.id+': unsupported/unexpected channel');
    for(const row of l.rows){
      check(row.runs.reduce((n,r)=>n+r.frames,0)<=s.delivered,def.id+': excess run frames');
      for(const r of row.runs){
        check([r.frames,r.leftObserved,r.rightObserved,r.bothObserved,r.selectedObserved,r.selectedMissing,r.unlocked,r.alternateOnly,r.selectedIntervals,r.ambiguous].every(n=>Number.isInteger(n)&&n>=0),def.id+': invalid counts');
        check(r.frames===r.selectedObserved+r.selectedMissing+r.unlocked&&r.bothObserved<=Math.min(r.leftObserved,r.rightObserved)&&r.leftObserved<=r.frames&&r.rightObserved<=r.frames&&r.alternateOnly<=r.selectedMissing&&r.selectedIntervals<=Math.max(0,r.selectedObserved-1),def.id+': invalid limb accounting');
        check(r.side===null?r.selectedObserved===0&&r.selectedMissing===0&&r.lockFrame===null:(r.side==='left'||r.side==='right')&&r.selectedObserved<=(r.side==='left'?r.leftObserved:r.rightObserved)&&r.lockFrame!==null&&r.unlocked>=2,def.id+': invalid lock accounting');
        check(r.selectedObserved===0?r.selectedMin===null&&r.selectedMax===null:Number.isFinite(r.selectedMin)&&Number.isFinite(r.selectedMax)&&r.selectedMin>=0&&r.selectedMax<=180&&r.selectedMin<=r.selectedMax,def.id+': invalid range');
      }
    }
    check(continuity.view===def.view&&continuity.delivered===s.delivered,def.id+': continuity metadata mismatch');
    check(JSON.stringify(continuity.rows.map(r=>r.id))===JSON.stringify(expected),def.id+': continuity channel mismatch');
    for(const row of l.rows){
      const cr=continuity.rows.find(r=>r.id===row.id);
      check(cr?.runs.length===row.runs.length,def.id+': context count mismatch');
      for(let i=0;i<row.runs.length;i++){
        const r=row.runs[i],q=cr?.runs[i];if(!q){failures.push(def.id+': missing continuity run');continue;}
        check(q.side===r.side&&JSON.stringify(q.context)===JSON.stringify(r.context)&&q.offered===r.frames&&q.selectedObserved===r.selectedObserved,def.id+': continuity side/context mismatch');
        check([q.accepted,q.jumpWithheld,q.recoveryStarts,q.identityWithheld,q.invalidWithheld,q.segments,q.intervals,q.accelerationIntervals,q.longestSegment].every(n=>Number.isInteger(n)&&n>=0),def.id+': invalid continuity counts');
        check(q.accepted+q.jumpWithheld+q.identityWithheld+q.invalidWithheld===r.selectedObserved&&q.identityWithheld===0&&q.invalidWithheld===0&&q.intervals<=r.selectedIntervals&&q.accelerationIntervals<=q.intervals&&q.segments+q.intervals===q.accepted&&q.longestSegment<=q.accepted&&q.recoveryStarts<=q.jumpWithheld,def.id+': invalid continuity accounting');
      }
    }
    check(profile.exerciseId==='squat'&&profile.view===def.view&&profile.delivered===s.delivered,def.id+': profile metadata mismatch');
    check(JSON.stringify(profile.targets.map(t=>t.channel))===JSON.stringify(['knee flexion','hip flexion proxy']),def.id+': incorrect squat target profile');
    check(profile.status===(def.view==='side'?'observed-primary-proxy':'view-withheld'),def.id+': incorrect or insufficient profile evidence');
    for(const target of profile.targets){
      const isKnee=target.channel==='knee flexion';
      check(target.view==='side'&&target.purpose===(isKnee?'primary-proxy':'supporting-proxy')&&target.excursions===isKnee,def.id+': target policy mismatch');
      const row=continuity.rows.find(r=>r.id===target.channel);
      if(def.view!=='side'){check(target.status==='view-withheld'&&target.runs.length===0&&target.unassignedFrames===s.delivered,def.id+': unsupported target emitted evidence');continue;}
      check(target.runs.length===row?.runs.length,def.id+': target run mismatch');
      check(target.unassignedFrames===s.delivered-target.runs.reduce((n,r)=>n+r.offered,0)&&target.unassignedFrames>=0,def.id+': target frame accounting');
      for(let i=0;i<target.runs.length;i++){
        const r=target.runs[i],q=row?.runs[i];if(!q){failures.push(def.id+': missing continuity run for profile');continue;}
        const adequate=q.side!==null&&q.offered>0&&q.accepted/q.offered>=.5&&q.longestSegment>=3;
        check(r.side===q.side&&JSON.stringify(r.context)===JSON.stringify(q.context)&&r.offered===q.offered&&r.selected===q.selectedObserved&&r.accepted===q.accepted&&r.coverage===(q.offered?q.accepted/q.offered:0)&&r.longestSegment===q.longestSegment&&r.intervals===q.intervals&&r.jumpWithheld===q.jumpWithheld,def.id+': profile/continuity count mismatch');
        check(r.status===(adequate?'observed':'insufficient')&&r.excursionCandidates===(adequate&&isKnee?q.cycles.length:null)&&r.interrupted===(adequate&&isKnee?q.interrupted:null),def.id+': profile evidence gate mismatch');
      }
      check(target.status===(target.runs.some(r=>r.status==='observed')?'observed':'insufficient'),def.id+': target status mismatch');
      if(isKnee)check(target.status==='observed',def.id+': knee profile lacks adequate evidence');
    }
    const expectedOrientation=def.view==='front'?'front-or-back':def.view==='side'?'side':'diagonal';
    check(vp.delivered===s.delivered&&vp.operatorView===def.view,def.id+': viewpoint metadata mismatch');
    const validCounts=[vp.raw,vp.stable].every(o=>o&&Object.keys(o).length===4&&viewClasses.every(k=>Number.isInteger(o[k])&&o[k]>=0)&&viewClasses.reduce((n,k)=>n+o[k],0)===s.delivered);
    check(validCounts,def.id+': invalid viewpoint accounting');
    check(validCounts&&geometryValid(vp,s.delivered),def.id+': invalid paired geometry accounting');
    if(validCounts){
      const stableCount=s.delivered-vp.stable.unknown, knownRaw=s.delivered-vp.raw.unknown;
      check(viewClasses.filter(k=>k!=='unknown').every(k=>vp.stable[k]<=vp.raw[k])&&vp.stable.unknown>=vp.raw.unknown,def.id+': stability fabricated evidence');
      check([vp.acquisitions,vp.stableIntervals,vp.matchedOperator,vp.conflictedOperator,vp.uncompared].every(n=>Number.isInteger(n)&&n>=0)&&vp.acquisitions+vp.stableIntervals===stableCount&&vp.matchedOperator+vp.conflictedOperator+vp.uncompared===s.delivered,def.id+': invalid viewpoint intervals/comparison');
      check(vp.reasons&&Object.values(vp.reasons).every(n=>Number.isInteger(n)&&n>=0)&&Object.values(vp.reasons).reduce((n,v)=>n+v,0)===s.delivered&&(vp.reasons.observed??0)===knownRaw&&(vp.reasons['out-of-order']??0)===0,def.id+': invalid viewpoint reasons');
      if(def.view==='unknown')check(vp.matchedOperator===0&&vp.conflictedOperator===0&&vp.uncompared===s.delivered,def.id+': auto operator substitution');
      else check(vp.matchedOperator===vp.stable[expectedOrientation]&&vp.conflictedOperator===stableCount-vp.matchedOperator&&vp.uncompared===vp.stable.unknown,def.id+': operator comparison mismatch');
      const g=orientationGroups[expectedOrientation];g.delivered+=s.delivered;g.matched+=vp.stable[expectedOrientation];g.otherStable+=stableCount-vp.stable[expectedOrientation];g.abstained+=vp.stable.unknown;
    }
    const stableKnee=continuity.rows.find(r=>r.id==='knee flexion');
    if(def.view==='side')check(stableKnee?.runs.some(r=>r.side!==null&&r.intervals>0),def.id+': no accepted stable knee interval');
    const knee=l.rows.find(r=>r.id==='knee flexion');const selected=knee?.runs.reduce((n,r)=>n+r.selectedObserved,0)??0;
    if(def.view==='side')check(knee?.runs.some(r=>r.side!==null&&r.selectedIntervals>0),def.id+': no stable observed knee interval');
    perClip.push({id:def.id,baselineDelivered:prior.stats.delivered,delivered:s.delivered,estimatedOrientation:{expected:expectedOrientation,raw:vp.raw,stable:vp.stable,reasons:vp.reasons,acquisitions:vp.acquisitions,stableIntervals:vp.stableIntervals,geometry:vp.geometry},profileStatus:profile.status,profileTargets:profile.targets.map(t=>({channel:t.channel,status:t.status,purpose:t.purpose,runs:t.runs.map(r=>({side:r.side,status:r.status,accepted:r.accepted,offered:r.offered,coverage:r.coverage,longestSegment:r.longestSegment,excursionCandidates:r.excursionCandidates}))})),kneeSelected:selected,kneeContinuity:stableKnee?.runs.map(r=>({side:r.side,selected:r.selectedObserved,accepted:r.accepted,jumpWithheld:r.jumpWithheld,recoveryStarts:r.recoveryStarts,intervals:r.intervals,segments:r.segments,longestSegment:r.longestSegment,cycles:r.cycles?.length,interrupted:r.interrupted}))??[],kneeLocks:knee?.runs.map(r=>({side:r.side,frame:r.lockFrame,selected:r.selectedObserved,alternateOnly:r.alternateOnly,intervals:r.selectedIntervals}))??[],baselineP50:prior.latencyP50?.['mp-pose-full'],candidateP50:x.latencyP50?.['mp-pose-full']});
  }
  for(const [label,g] of Object.entries(orientationGroups))check(g.matched>0,label+': no stable clip-label-matching orientation evidence');
  check(total>=.90*baseTotal,'Aggregate delivered below 90% of baseline');
  return {pass:failures.length===0,baselineDelivered:baseTotal,candidateDelivered:total,deliveryRatio:total/baseTotal,failures,orientationGroups,perClip,note:'Smoke gate only. No ground-truth accuracy or clinical claims. Review per-clip coverage and latency manually.'};
}
const visibilityIds=['nose',...['left','right'].flatMap(side=>['shoulder','elbow','wrist','hip','knee','ankle'].map(j=>side+'_'+j))].map(x=>'body.'+x);
function visibilitySummary(frames){
 const points=Object.fromEntries(visibilityIds.map(id=>[id,{observed:0,uncertain:0,missing:0}]));
 let validPrimary=0;
 for(const f of frames){
   const ix=f.observations.flatMap((o,i)=>o.role==='primary'?[i]:[]);
   const p=ix.length===1?f.anatomy[ix[0]]:null;
   const valid=p&&p.modelId==='mp-pose-full'&&p.frameId===f.frameId&&p.t===f.t;
   if(valid)validPrimary++;
   for(const id of visibilityIds){
     const matches=valid?p.points.filter(q=>q.id===id&&q.modelId===p.modelId&&q.space==='image-normalized'):[];
     const q=matches.length===1?matches[0]:null;
     const inFrame=q&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1;
     points[id][inFrame&&q.status==='observed'?'observed':inFrame&&q.status==='uncertain'?'uncertain':'missing']++;
   }
 }
 return {delivered:frames.length,validPrimary,points};
}
function visibilityValid(v,delivered){
 return v&&v.delivered===delivered&&Number.isInteger(v.validPrimary)&&v.validPrimary>=0&&v.validPrimary<=delivered&&Object.keys(v.points??{}).length===visibilityIds.length&&visibilityIds.every(id=>{
 const r=v.points[id];return r&&[r.observed,r.uncertain,r.missing].every(n=>Number.isInteger(n)&&n>=0)&&r.observed+r.uncertain+r.missing===delivered&&r.observed+r.uncertain<=v.validPrimary;
 });
}
function expandedGate(b,c){
 const defs=manifest(c.shoulderMode),failures=[],check=(ok,msg)=>{if(!ok)failures.push(msg);};
 check(c.checkpoint===HEAD&&c.candidate==='day9a-benchmark'&&c.framesRequested===60&&c.secondsRequested===8&&c.budgetMs===150,'Unexpected run configuration');
 check(c.cases.length===36,'Require exactly 36 unique allowlisted clips');
 const squat=squatGate(b,{...c,cases:c.cases.filter(x=>x.category==='squat')});
 failures.push(...squat.failures.map(x=>'squat regression: '+x));
 const groups={},perClip=[],views=['front-or-back','diagonal','side','unknown'];
 for(const def of defs){
   const matches=c.cases.filter(x=>x.id===def.id);
   check(matches.length===1,def.id+': missing or duplicate');if(matches.length!==1)continue;
   const x=matches[0],p=x.exerciseEvidence,v=x.viewpoint,t=x.stats;
   check(Object.keys(def).every(k=>x[k]===def[k]),def.id+': manifest mismatch');
   if(x.status!=='observed'||!t||!v){failures.push(def.id+': no result');continue;}
   const delivered=t.delivered;
   check(visibilityValid(x.visibility,delivered),def.id+': invalid landmark visibility accounting');
   check(Number.isInteger(delivered)&&delivered>0&&delivered<=60&&t.submitted===60&&t.processed===delivered&&t.superseded+delivered===60&&t.errors===0&&t.stale===0&&t.maxConcurrent===1&&x.delivered===delivered,def.id+': invalid processing accounting');
   const validCounts=[v.raw,v.stable].every(o=>o&&Object.keys(o).length===4&&views.every(k=>Number.isInteger(o[k])&&o[k]>=0)&&views.reduce((n,k)=>n+o[k],0)===delivered);
   check(validCounts&&v.delivered===delivered&&v.operatorView===def.view,def.id+': invalid orientation accounting');
   if(!validCounts||!v.reasons)continue;
   check(geometryValid(v,delivered),def.id+': invalid geometry accounting');
   const expected=def.angle==='front'?'front-or-back':def.angle;
   const stable=delivered-v.stable.unknown;
   check(views.filter(k=>k!=='unknown').every(k=>v.stable[k]<=v.raw[k])&&v.stable.unknown>=v.raw.unknown&&
     [v.acquisitions,v.stableIntervals,v.matchedOperator,v.conflictedOperator,v.uncompared].every(n=>Number.isInteger(n)&&n>=0)&&v.acquisitions+v.stableIntervals===stable&&
     v.matchedOperator+v.conflictedOperator+v.uncompared===delivered&&Object.values(v.reasons).every(n=>Number.isInteger(n)&&n>=0)&&
     Object.values(v.reasons).reduce((n,k)=>n+k,0)===delivered&&(v.reasons.observed??0)===delivered-v.raw.unknown&&(v.reasons['out-of-order']??0)===0,def.id+': invalid stable evidence');
   check(def.view==='unknown'?v.matchedOperator===0&&v.conflictedOperator===0&&v.uncompared===delivered:v.matchedOperator===v.stable[expected]&&v.conflictedOperator===stable-v.matchedOperator&&v.uncompared===v.stable.unknown,def.id+': incorrect operator comparison');
   const targetSpec=def.category==='squat'?[['knee flexion','side','primary-proxy',true],['hip flexion proxy','side','supporting-proxy',false]]:
     def.category==='bicep_curl'?[['elbow flexion','side','primary-proxy',true]]:
     c.shoulderMode==='abduction'?[['shoulder abduction proxy','front','primary-proxy',true]]:[];
   // For unconfirmed/press recordings the orchestrator requires a registered context;
   // no exercise-specific analytics are emitted or counted.
   if(!def.profileAllowed){check(p===null,def.id+': unconfirmed profile must be withheld');}
   else if(!p){failures.push(def.id+': missing profile');}
   else {
     check(p.exerciseId===def.exerciseId&&p.view===def.view&&p.delivered===delivered&&JSON.stringify(p.targets.map(q=>[q.channel,q.view,q.purpose,q.excursions]))===JSON.stringify(targetSpec),def.id+': profile mapping mismatch');
     const expectedStatus=targetSpec.length===0?'unsupported':targetSpec.every(q=>q[1]!==def.view)?'view-withheld':p.targets.some(q=>q.purpose==='primary-proxy'&&q.status==='observed')?'observed-primary-proxy':'insufficient-primary-proxy';
     check(p.status===expectedStatus,def.id+': profile status mismatch');
     for(const q of p.targets){
       const row=x.continuity?.rows.find(r=>r.id===q.channel),limbRow=x.limbs?.rows.find(r=>r.id===q.channel);
       if(q.view!==def.view){check(q.status==='view-withheld'&&q.runs.length===0&&q.unassignedFrames===delivered,def.id+': wrong-view evidence');continue;}
       check(row&&limbRow&&row.runs.length===q.runs.length&&limbRow.runs.length===q.runs.length,def.id+': run mismatch');
       check(q.unassignedFrames===delivered-q.runs.reduce((n,r)=>n+r.offered,0)&&q.unassignedFrames>=0,def.id+': frame accounting');
       for(let i=0;i<q.runs.length;i++){
         const r=q.runs[i],z=row?.runs[i],l=limbRow?.runs[i];if(!z||!l){failures.push(def.id+': missing linked run');continue;}
         const adequate=z.side!==null&&z.offered>0&&z.accepted/z.offered>=.5&&z.longestSegment>=3;
         check(r.side===z.side&&r.side===l.side&&JSON.stringify(r.context)===JSON.stringify(z.context)&&JSON.stringify(r.context)===JSON.stringify(l.context)&&r.offered===z.offered&&r.offered===l.frames&&r.selected===z.selectedObserved&&r.selected===l.selectedObserved&&r.accepted===z.accepted&&r.coverage===(r.offered?r.accepted/r.offered:0)&&r.longestSegment===z.longestSegment&&r.intervals===z.intervals&&r.jumpWithheld===z.jumpWithheld,def.id+': inconsistent locked-side counts');
         check([r.offered,r.selected,r.accepted,r.longestSegment,r.intervals,r.jumpWithheld,z.segments,z.identityWithheld,z.invalidWithheld,l.selectedMissing,l.unlocked,l.selectedIntervals].every(n=>Number.isInteger(n)&&n>=0)&&r.selected<=r.offered&&r.accepted<=r.selected&&l.selectedObserved+l.selectedMissing+l.unlocked===r.offered&&z.accepted+z.jumpWithheld+z.identityWithheld+z.invalidWithheld===r.selected&&z.identityWithheld===0&&z.invalidWithheld===0&&r.intervals<=l.selectedIntervals&&z.segments+z.intervals===r.accepted&&r.longestSegment<=r.accepted,def.id+': invalid continuity');
         check(r.side===null?r.selected===0:(r.side==='left'||r.side==='right')&&l.lockFrame!==null&&l.unlocked>=2&&r.selected<=(r.side==='left'?l.leftObserved:l.rightObserved),def.id+': invalid side lock');
         check(r.status===(adequate?'observed':'insufficient')&&r.excursionCandidates===(adequate&&q.excursions&&z.cycleEnabled?z.cycles.length:null)&&r.interrupted===(adequate&&q.excursions&&z.cycleEnabled?z.interrupted:null),def.id+': invalid profile evidence');
       }
       check(q.status===(q.runs.some(r=>r.status==='observed')?'observed':'insufficient'),def.id+': invalid target status');
     }
   }
   const key=def.category+' / '+def.angle, g=groups[key]??={clips:0,delivered:0,matched:0,otherStable:0,abstained:0,geometryPaired:0,primaryEligibleClips:0,primaryObservedClips:0,primaryWithheldClips:0,profileStatuses:{},visibility:Object.fromEntries(visibilityIds.map(id=>[id,{observed:0,uncertain:0,missing:0}]))};
   g.clips++;g.delivered+=delivered;g.matched+=v.stable[expected];g.otherStable+=stable-v.stable[expected];g.abstained+=v.stable.unknown;g.geometryPaired+=v.geometry?.paired??0;
   if(visibilityValid(x.visibility,delivered))for(const id of visibilityIds)for(const k of ['observed','uncertain','missing'])g.visibility[id][k]+=x.visibility.points[id][k];
   const eligible=def.profileAllowed&&targetSpec.some(q=>q[1]===def.view&&q[2]==='primary-proxy');
   if(eligible){g.primaryEligibleClips++;if(p?.status==='observed-primary-proxy')g.primaryObservedClips++;else g.primaryWithheldClips++;}
   const status=p?.status??'profile-not-confirmed';g.profileStatuses[status]=(g.profileStatuses[status]??0)+1;
   perClip.push({id:def.id,exerciseContext:def.exerciseId,profileAllowed:def.profileAllowed,delivered,expected,stable:v.stable,raw:v.raw,reasons:v.reasons,geometry:v.geometry,visibility:x.visibility,profileStatus:status,
     targets:p?.targets?.map(q=>({channel:q.channel,status:q.status,runs:q.runs.map(r=>({side:r.side,accepted:r.accepted,offered:r.offered,intervals:r.intervals,longestSegment:r.longestSegment,excursionCandidates:r.excursionCandidates}))}))??[],
     latencyP50:x.latencyP50?.['mp-pose-full']??null,wallMs:x.wallMs??null});
 }
 return {pass:failures.length===0,completed:perClip.length,required:36,shoulderMode:c.shoulderMode,failures,squatRegression:{pass:squat.pass,baselineDelivered:squat.baselineDelivered,candidateDelivered:squat.candidateDelivered,deliveryRatio:squat.deliveryRatio,failures:squat.failures},groups,perClip,
   note:'Research smoke / descriptive first baseline. Good/bad and view labels are filename metadata, not independently verified per-frame ground truth. No clinical accuracy, form or rep claims. Upper body coverage deficits are reported, not hidden or considered clinical pass.'};
}
function selfTest(){
  assert.equal(new Set(caseDefs.map(c=>c.id)).size,12);
  const base={checkpoint:VIDEO_BASE_PARENT,candidate:'day8e-uncommitted',framesRequested:60,secondsRequested:8,budgetMs:150,cases:caseDefs.map(c=>({...c,status:'observed',stats:{submitted:60,delivered:60}}))};
  const candidate=structuredClone(base);candidate.checkpoint=HEAD;candidate.candidate='day9a-benchmark';
  for(const c of candidate.cases){Object.assign(c.stats,{processed:60,superseded:0,errors:0,stale:0,maxConcurrent:1});c.delivered=60;c.limbs={view:c.view,delivered:60,invalidOrder:0,rows:(c.view==='side'?['knee flexion','elbow flexion','hip flexion proxy']:c.view==='front'?['shoulder abduction proxy']:[]).map(id=>({id,runs:[{frames:60,leftObserved:60,rightObserved:0,bothObserved:0,side:'left',lockFrame:3,selectedObserved:58,selectedMissing:0,unlocked:2,alternateOnly:0,selectedIntervals:57,ambiguous:0,selectedMin:20,selectedMax:60}]}))};}
  for(const c of candidate.cases)c.continuity={view:c.view,delivered:60,rows:c.limbs.rows.map(row=>({id:row.id,runs:row.runs.map(r=>({side:r.side,context:r.context,offered:r.frames,selectedObserved:r.selectedObserved,accepted:58,jumpWithheld:0,recoveryStarts:0,identityWithheld:0,invalidWithheld:0,segments:1,intervals:57,accelerationIntervals:56,longestSegment:58,cycleEnabled:row.id==="knee flexion",cycles:[],interrupted:0}))}))};
  for(const c of candidate.cases)c.exerciseEvidence={exerciseId:'squat',view:c.view,delivered:60,status:c.view==='side'?'observed-primary-proxy':'view-withheld',targets:['knee flexion','hip flexion proxy'].map(channel=>{const isKnee=channel==='knee flexion',row=c.continuity.rows.find(r=>r.id===channel);return {channel,view:'side',purpose:isKnee?'primary-proxy':'supporting-proxy',excursions:isKnee,status:c.view==='side'?'observed':'view-withheld',unassignedFrames:c.view==='side'?0:60,runs:(row?.runs??[]).map(r=>({side:r.side,context:r.context,offered:r.offered,selected:r.selectedObserved,accepted:r.accepted,coverage:r.accepted/r.offered,longestSegment:r.longestSegment,intervals:r.intervals,jumpWithheld:r.jumpWithheld,status:'observed',excursionCandidates:isKnee?r.cycles.length:null,interrupted:isKnee?r.interrupted:null}))};})};
  for(const c of candidate.cases){const expected=c.view==='front'?'front-or-back':c.view==='side'?'side':'diagonal',counts=()=>({'front-or-back':0,diagonal:0,side:0,unknown:0});const raw=counts(),stable=counts();raw[expected]=60;stable[expected]=58;stable.unknown=2;c.viewpoint={delivered:60,operatorView:c.view,raw,stable,reasons:{observed:60},acquisitions:1,stableIntervals:57,matchedOperator:c.view==='unknown'?0:58,conflictedOperator:0,uncompared:c.view==='unknown'?60:2};}
  for(const c of candidate.cases){const expected=c.view==='front'?'front-or-back':c.view==='side'?'side':'diagonal',pairBands=matrix();pairBands[expected][expected]=60;c.viewpoint.geometry={paired:60,unavailable:0,pairBands,boundaryPairs:matrix(),boundaryOne:0,boundaryBoth:0,stablePending:2,meanPairDifference:0,maxPairDifference:0};}
  assert.ok(squatGate(base,candidate).pass);
  const badGeometry=structuredClone(candidate);badGeometry.cases[0].viewpoint.geometry.paired=59;assert.ok(!squatGate(base,badGeometry).pass);

  const badView=structuredClone(candidate);badView.cases[1].viewpoint.stable.side=59;assert.ok(!squatGate(base,badView).pass);
  const badProfile=structuredClone(candidate);badProfile.cases[1].exerciseEvidence.targets[0].runs[0].accepted=60;assert.ok(!squatGate(base,badProfile).pass);
  const badContinuity=structuredClone(candidate);badContinuity.cases[1].continuity.rows[0].runs[0].accepted=59;assert.ok(!squatGate(base,badContinuity).pass);
  const bad=structuredClone(candidate);bad.cases[1].limbs.rows[0].runs[0].selectedIntervals=0;assert.ok(!squatGate(base,bad).pass);
  const bad2=structuredClone(candidate);bad2.cases[0].stats.errors=1;assert.ok(!squatGate(base,bad2).pass);
  const bad3=structuredClone(candidate);bad3.cases[2].limbs.rows=bad3.cases[1].limbs.rows;assert.ok(!squatGate(base,bad3).pass);
  const replay=Object.fromEntries(Array.from({length:288},(_,i)=>['case'+i,{reps:0}]));
  compareReplay(replay,structuredClone(replay));
  assert.throws(()=>compareReplay(replay,{...replay,case0:{reps:1}}));
  for(const mode of shoulderModes){
    const defs=manifest(mode);assert.equal(defs.length,36);assert.equal(new Set(defs.map(d=>d.id)).size,36);
    const expanded={...candidate,shoulderMode:mode,cases:defs.map(d=>{
      const src=candidate.cases.find(q=>q.view===d.view);
      const x={...structuredClone(src),...d};
      if(d.category==='squat'){const original=candidate.cases.find(q=>q.id===d.id);return {...structuredClone(original),...d};}
      if(!d.profileAllowed){x.exerciseEvidence=null;return x;}
      const spec=d.category==='bicep_curl'?['elbow flexion','side']:mode==='abduction'?['shoulder abduction proxy','front']:null;
      if(!spec){x.exerciseEvidence={exerciseId:d.exerciseId,view:d.view,delivered:60,status:'unsupported',targets:[]};return x;}
      const [channel,view]=spec;
      // For new exercise baselines insufficient evidence is allowed but disclosed.
      const row=x.continuity.rows.find(r=>r.id===channel);
      const lr=x.limbs.rows.find(r=>r.id===channel);
      if(row&&lr&&d.label==='good'){
        const z=row.runs[0],l=lr.runs[0];z.cycleEnabled=true;
        const r={side:z.side,context:z.context,offered:z.offered,selected:l.selectedObserved,accepted:z.accepted,coverage:z.accepted/z.offered,longestSegment:z.longestSegment,intervals:z.intervals,jumpWithheld:z.jumpWithheld,status:'observed',excursionCandidates:0,interrupted:0};
        x.exerciseEvidence={exerciseId:d.exerciseId,view:d.view,delivered:60,status:'observed-primary-proxy',targets:[{channel,view,purpose:'primary-proxy',excursions:true,status:'observed',runs:[r],unassignedFrames:0}]};
      }else{
        if(row&&lr){row.runs=[];lr.runs=[];}
        x.exerciseEvidence={exerciseId:d.exerciseId,view:d.view,delivered:60,status:d.view===view?'insufficient-primary-proxy':'view-withheld',targets:[{channel,view,purpose:'primary-proxy',excursions:true,status:d.view===view?'insufficient':'view-withheld',runs:[],unassignedFrames:60}]};
      }
      return x;
    })};
    for(const x of expanded.cases)x.visibility={delivered:60,validPrimary:60,points:Object.fromEntries(visibilityIds.map(id=>[id,{observed:60,uncertain:0,missing:0}]))};
    assert.ok(expandedGate(base,expanded).pass,JSON.stringify(expandedGate(base,expanded).failures));
    const bad=structuredClone(expanded);bad.cases.pop();assert.ok(!expandedGate(base,bad).pass);
    const mismatch=structuredClone(expanded);mismatch.cases[12].exerciseId='squat';assert.ok(!expandedGate(base,mismatch).pass);
    const invalidVisibility=structuredClone(expanded);invalidVisibility.cases[12].visibility.points['body.nose'].observed=61;assert.ok(!expandedGate(base,invalidVisibility).pass);
    const dup=structuredClone(expanded);dup.cases[35]=dup.cases[34];assert.ok(!expandedGate(base,dup).pass);
    const changed=structuredClone(expanded);changed.cases[12].viewpoint.geometry.paired=0;assert.ok(!expandedGate(base,changed).pass);
    if(mode==='press'||mode==='unconfirmed'){const leak=structuredClone(expanded);leak.cases[24].exerciseEvidence={};assert.ok(!expandedGate(base,leak).pass);}
  }
  const f={frameId:1,t:10,observations:[{role:'primary'}],anatomy:[{frameId:1,t:10,modelId:'mp-pose-full',points:[{id:'body.nose',modelId:'mp-pose-full',space:'image-normalized',status:'observed',x:.5,y:.5}]}]};
  const visibility=visibilitySummary([f,{...f,t:11}]);assert.equal(visibility.validPrimary,1);assert.deepEqual(visibility.points['body.nose'],{observed:1,uncertain:0,missing:1});assert.ok(visibilityValid(visibility,2));
  console.log('Day 9A 36-clip manifest and report gate self-tests passed (synthetic only).');
}
async function benchmark(args) {
const shoulderMode=args[4]??'unconfirmed';
const cases=manifest(shoulderMode);
function compact(r, summaries, wallMs){
 const counts={}; for(const f of r.frames)for(const e of f.executions){const k=e.modelId+'/'+e.role;counts[k]??={};counts[k][e.outcome]=(counts[k][e.outcome]??0)+1;}
 const gaps=r.frames.slice(1).map((f,i)=>f.t-r.frames[i].t);return {stats:r.stats,setupMs:r.setupMs,warmupMs:r.warmupMs,latencyP50:r.latencyP50,wallMs,delivered:r.frames.length,spanMs:r.frames.length>1?r.frames.at(-1).t-r.frames[0].t:0,gapsOver250:gaps.filter(x=>x>250).length,calls:counts,...summaries};
}
const root=resolve(args[0]??'D:/dev/kynex-wt/reacq');const data=resolve(args[1]??'D:/dev/kynex-datasets/multiview/videos');const out=resolve(args[2]??'D:/dev/day9a-results');const baseline=JSON.parse(readFileSync(resolve(args[3]??'D:/dev/day8e-results-20261216-183832/summary.json'),'utf8'));validateBaseline(baseline);
verifyCandidate(root);
if(!existsSync(data))throw Error('Dataset directory missing: '+data);
if(process.env.KYNEX_RESEARCH_OK!=='YES')throw Error('Confirm existing development data and model terms permit isolated research by setting KYNEX_RESEARCH_OK=YES.');
const files=cases.map(c=>({...c,file:join(data,c.id+'.mp4')}));
for(const c of files){if(!existsSync(c.file))throw Error('Missing allowlisted clip: '+c.file);if(dirname(realpathSync(c.file))!==realpathSync(data))throw Error('Clip escapes allowed dataset directory');}
const web=join(root,'artifacts/web');const vite=join(web,'node_modules/vite/bin/vite.js');if(!existsSync(vite))throw Error('Existing Vite dependency missing');
function findPlaywright(){const dirs=[process.env.PLAYWRIGHT_DIR,root,web,'D:/dev/kynex-datasets/tools','D:/dev'];for(const d of dirs.filter(Boolean)){try{return createRequire(join(d,'x.js'))('playwright-core')}catch{}}
 for(const d of [join(root,'node_modules/.pnpm'),join(web,'node_modules/.pnpm')]){if(existsSync(d))for(const p of readdirSync(d).filter(x=>x.startsWith('playwright-core@'))){try{return createRequire(join(d,p,'x.js'))('playwright-core')}catch{}}}throw Error('Existing playwright-core not found. Set PLAYWRIGHT_DIR to its previously used project folder. No downloads performed.');}
const {chromium}=findPlaywright();const chrome=[process.env.CHROME,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p=>p&&existsSync(p));if(!chrome)throw Error('Set CHROME to the existing Chrome or Edge executable.');
mkdirSync(out,{recursive:true});const report=join(out,'summary.json');if(existsSync(report))throw Error('Output summary already exists; specify a new output directory.');
const name='day9a-local-'+process.pid;const html=join(web,'dev',name+'.html');const ts=join(web,'dev',name+'.ts');const port=4177;const base=`http://127.0.0.1:${port}`;let server,browser;const results=[];
const save=()=>writeFileSync(report,JSON.stringify({checkpoint:HEAD,candidate:'day9a-benchmark',shoulderMode,mode:'development-only, descriptive, no ground truth',framesRequested:60,secondsRequested:8,budgetMs:150,cases:results},null,2));
try{
 writeFileSync(html,`<!doctype html><input id="video" type="file" accept="video/*"><script type="module" src="./${name}.ts"></script>` ,{flag:'wx'});
 writeFileSync(ts,`import { orchestration } from '@kynex/motion-experimental'; import { runOrchestration } from '../src/lib/models/orchestration-run.ts'; const visibilityIds=${JSON.stringify(visibilityIds)}; const visibilitySummary=${visibilitySummary.toString()}; (window as any).day9a=async({view,exerciseId,profileAllowed}:{view:'front'|'side'|'unknown';exerciseId:string;profileAllowed:boolean})=>{const f=(document.querySelector('#video') as HTMLInputElement).files![0]!;const url=URL.createObjectURL(f);try{const r=await runOrchestration(exerciseId,url,{frames:60,seconds:8,budgetMs:150,view});return {r:{stats:r.stats,setupMs:r.setupMs,warmupMs:r.warmupMs,latencyP50:r.latencyP50,frames:r.frames.map(f=>({t:f.t,executions:f.executions.map(e=>({modelId:e.modelId,role:e.role,outcome:e.outcome}))}))},summaries:{visibility:visibilitySummary(r.frames),viewpoint:orchestration.summariseViewpointEvidence(r.frames,view),exerciseEvidence:profileAllowed?orchestration.summariseExerciseIntelligence(r.frames,view):null,...(profileAllowed?{biomechanics:orchestration.summariseBiomechanics(r.frames,view),temporal:orchestration.summariseTemporalMovement(r.frames,view),compensation:orchestration.summariseCompensation(r.frames,view),regional:orchestration.summariseRegionalEvidence(r.frames),limbs:orchestration.summariseLimbReliability(r.frames,view),continuity:orchestration.summariseAnatomicalContinuity(r.frames,view)}: {})}};}finally{URL.revokeObjectURL(url);}};`,{flag:'wx'});
 server=spawn(process.execPath,[vite,'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:web,stdio:'inherit'});let ready=false;for(let i=0;i<60;i++){if(server.exitCode!==null)throw Error('Vite exited');try{const r=await fetch(`${base}/dev/${name}.html`);if(r.ok&&(await r.text()).includes(name)){ready=true;break;}}catch{}await delay(500);}if(!ready)throw Error('Local Vite not ready');
 browser=await chromium.launch({executablePath:chrome,headless:true});
 for(const {file,...c} of files){const page=await browser.newPage();const start=Date.now();try{await page.goto(`${base}/dev/${name}.html`,{timeout:60000});await page.waitForFunction(()=>typeof window.day9a==='function',null,{timeout:60000});await page.locator('#video').setInputFiles(file);const x=await Promise.race([page.evaluate(config=>window.day9a(config),{view:c.view,exerciseId:c.exerciseId,profileAllowed:c.profileAllowed}),delay(180000,undefined,{ref:false}).then(()=>{throw Error('clip timeout')})]);const metrics=compact(x.r,c.profileAllowed?x.summaries:{viewpoint:x.summaries.viewpoint,visibility:x.summaries.visibility,exerciseEvidence:null},Date.now()-start);results.push({...c,status:metrics.delivered>0?'observed':'no-delivered-frames',...metrics});console.log(c.id,JSON.stringify(metrics.stats),'delivered',metrics.delivered,'ms',metrics.wallMs);}catch(e){results.push({...c,status:'error',reason:String(e).split('\n')[0].slice(0,200)});console.error(c.id,'FAILED',results.at(-1).reason);}finally{await page.close();save();}}
 console.log('Completed',results.filter(x=>x.status==='observed').length,'/',cases.length,'Report:',report);const gate=expandedGate(baseline,JSON.parse(readFileSync(report,'utf8')));writeFileSync(join(out,'gate.json'),JSON.stringify(gate,null,2));const groupSummary=Object.fromEntries(Object.entries(gate.groups).map(([key,g])=>{
 const {visibility,...rest}=g;
 const upper=['body.left_shoulder','body.right_shoulder','body.left_elbow','body.right_elbow','body.left_wrist','body.right_wrist'];
 const lower=['body.left_hip','body.right_hip','body.left_knee','body.right_knee','body.left_ankle','body.right_ankle'];
 const fraction=ids=>g.delivered?ids.reduce((n,id)=>n+visibility[id].observed,0)/(ids.length*g.delivered):null;
 return [key,{...rest,upperLandmarkObservedFraction:fraction(upper),lowerLandmarkObservedFraction:fraction(lower)}];
}));console.log(JSON.stringify({...gate,groups:groupSummary,perClip:undefined,fullGate:join(out,'gate.json')},null,2));if(!gate.pass)process.exitCode=1;
}finally{if(browser)await browser.close();if(server)server.kill();for(const p of [html,ts])if(existsSync(p))unlinkSync(p);}
}
const [mode,...args]=process.argv.slice(2);
if(mode==='--self-test')selfTest();
else if(mode==='--compare-replay')compareReplay(...args.map(p=>JSON.parse(readFileSync(p,'utf8'))));
else if(mode==='--benchmark')await benchmark(args);
else if(mode==='--compare-benchmark'){const result=expandedGate(...args.map(p=>JSON.parse(readFileSync(p,'utf8'))));console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;}
else if(mode==='--verify')verifyCandidate(resolve(args[0]??'.'));
else if(mode==='--manifest')console.log(JSON.stringify(manifest(args[0]??'unconfirmed'),null,2));
else throw Error('Use --self-test, --verify, --manifest, --compare-replay, --benchmark or --compare-benchmark');

