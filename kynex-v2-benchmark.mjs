// Kynex Day 10C: inherited 36-video readiness benchmark; verify exact candidate first. No commit or push.
import { existsSync, mkdirSync, readdirSync, realpathSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
const HEAD='891b9579ca9ac51c1606b76fff3dde93595e6a5e';
const PRIOR_PARENT='e6e4641da7fd41f989efc41dd845797ec6a00b4f';
const VIDEO_BASE_PARENT='6905a68ee5b4fea67f7106c514ac1e67a2716a35';
const BRANCH='feat/movement-intelligence-v1';

const norm=s=>s.replace(/\r\n/g,'\n').trimEnd();
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
function checkpoint(root) {
  assert.equal(git(root,'rev-parse','HEAD'),HEAD,'Wrong checkpoint; no files changed');
  assert.equal(git(root,'branch','--show-current'),BRANCH,'Wrong branch; no files changed');
  assert.equal(git(root,'rev-parse','origin/'+BRANCH),HEAD,'Remote tracking ref changed; stop for review');
}
function verifyCandidate(root) {
  execFileSync(process.execPath,[join(dirname(fileURLToPath(import.meta.url)),'kynex-v2-unified.mjs'),'--verify',root],{stdio:'inherit'});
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
  check(c.checkpoint===HEAD&&c.candidate==='v2-unified-uncommitted'&&c.framesRequested===60&&c.secondsRequested===8&&c.budgetMs===150,'Wrong candidate configuration');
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
function adaptiveValid(a,def,delivered){
 if(!def.profileAllowed)return a===null;
 const channels=def.category==='squat'&&def.view==='side'?['knee flexion','hip flexion proxy']:
   def.category==='bicep_curl'&&def.view==='side'?['elbow flexion']:
   def.category==='shoulder'&&def.exerciseId==='shoulder-abduction'&&def.view==='front'?['shoulder abduction proxy']:[];
 const status=channels.length?'research-only':def.exerciseId==='shoulder-flexion'?'unsupported':'view-withheld';
 if(!a||a.exerciseId!==def.exerciseId||a.view!==def.view||a.delivered!==delivered||a.status!==status||JSON.stringify(a.rows.map(r=>r.channel))!==JSON.stringify(channels))return false;
 const integer=n=>Number.isInteger(n)&&n>=0;
 for(const r of a.rows){
  if(r.delivered!==delivered||![r.selected,r.unassigned,r.missing,r.invalid,r.conflict,r.unknownOrientation,r.alternateOnly,r.releases,r.handoffs,r.accepted,r.intervals].every(integer)||
    r.selected+r.unassigned+r.missing+r.invalid+r.conflict!==delivered||r.unknownOrientation>delivered-r.invalid-r.conflict||r.alternateOnly>r.missing||r.handoffs>r.releases||
    r.releases!==r.epochs.filter(e=>e.endReason==='occlusion-release').length)return false;
  const same=(a,b)=>a.generation===b.generation&&a.exerciseId===b.exerciseId&&a.width===b.width&&a.height===b.height;
  let prev,expectedHandoffs=0;
  for(const e of r.epochs){
   if(!['left','right'].includes(e.side)||!['occlusion-release','context-change','end-of-input'].includes(e.endReason)||!e.context||e.context.exerciseId!==def.exerciseId||
     ![e.startFrame,e.endFrame,e.offered,e.selected,e.accepted,e.intervals,e.segments,e.longestSegment,e.jumpWithheld,e.identityWithheld,e.invalidWithheld].every(integer)||
     e.startFrame>e.endFrame||e.selected===0||e.selected>e.offered||e.accepted+e.jumpWithheld+e.identityWithheld+e.invalidWithheld!==e.selected||
     e.identityWithheld!==0||e.invalidWithheld!==0||e.intervals+e.segments!==e.accepted||e.longestSegment>e.accepted)return false;
   if(prev&&same(prev.context,e.context)){
     if(prev.endReason!=='occlusion-release'||e.startFrame<=prev.endFrame+2)return false;
     if(prev.side!==e.side)expectedHandoffs++;
   }
   prev=e;
  }
  if(expectedHandoffs!==r.handoffs||r.epochs.reduce((n,e)=>n+e.selected,0)!==r.selected||r.epochs.reduce((n,e)=>n+e.accepted,0)!==r.accepted||r.epochs.reduce((n,e)=>n+e.intervals,0)!==r.intervals||r.epochs.reduce((n,e)=>n+e.offered,0)>delivered)return false;
 }
 return true;
}
const confidenceBlockers=['invalid-primary','out-of-order','missing-landmark','duplicate-landmark','uncertain-landmark','nonfinite-landmark','off-frame-landmark','short-projected-segment','invalid-angle','observed'];
function confidenceValid(q,a,def,delivered){
 if(!def.profileAllowed)return q===null;
 if(!q||!a||q.exerciseId!==a.exerciseId||q.view!==a.view||q.delivered!==a.delivered||q.status!==a.status||q.policy?.minimumCoverage!==.5||q.policy?.minimumConsecutive!==3||JSON.stringify(q.rows.map(r=>r.channel))!==JSON.stringify(a.rows.map(r=>r.channel)))return false;
 for(let i=0;i<q.rows.length;i++){
  const r=q.rows[i],z=a.rows[i];
  if(['delivered','selected','accepted','unassigned','missing','invalid','conflict'].some(k=>r[k]!==z[k]))return false;
  if(r.purpose!==(r.channel==='hip flexion proxy'?'supporting-proxy':'primary-proxy')||r.epochs.length!==z.epochs.length)return false;
  for(const side of ['left','right']){
   const o=r.availability?.[side];if(!o||Object.keys(o).length!==confidenceBlockers.length||!confidenceBlockers.every(k=>Number.isInteger(o[k])&&o[k]>=0)||confidenceBlockers.reduce((n,k)=>n+o[k],0)!==delivered)return false;
   if(o['invalid-primary']+o['out-of-order']!==z.invalid)return false;
   if(z.epochs.filter(e=>e.side===side).reduce((n,e)=>n+e.selected,0)>o.observed)return false;
  }
  for(let j=0;j<r.epochs.length;j++){
   const e=r.epochs[j],p=z.epochs[j],coverage=p.offered?p.accepted/p.offered:0;
   if(['side','startFrame','endFrame','endReason','offered','selected','accepted','longestSegment','intervals','orientationCompatible','orientationUnknown','jumpWithheld'].some(k=>e[k]!==p[k])||JSON.stringify(e.context)!==JSON.stringify(p.context)||e.coverage!==coverage||
   ![e.orientationCompatible,e.orientationUnknown].every(n=>Number.isInteger(n)&&n>=0)||e.orientationCompatible+e.orientationUnknown!==e.selected)return false;
   const reasons=[];
   if(coverage<.5)reasons.push('low-accepted-coverage');
   if(p.longestSegment<3)reasons.push('insufficient-consecutive-evidence');
   const withheld=reasons.length>0;
   if(p.orientationUnknown>0)reasons.push('orientation-not-confirmed');
   if(p.selected<p.offered)reasons.push('incomplete-selected-coverage');
   if(p.longestSegment<p.accepted)reasons.push('discontinuous-evidence');
   if(p.jumpWithheld>0)reasons.push('jump-withheld');
   if(p.identityWithheld>0||p.invalidWithheld>0)reasons.push('invalid-or-identity-withheld');
   if(p.endReason==='occlusion-release')reasons.push('occlusion-ended-epoch');
   const grade=withheld||p.identityWithheld>0||p.invalidWithheld>0?'withheld':reasons.length?'limited':'supported';
   if(e.grade!==grade||JSON.stringify(e.reasons)!==JSON.stringify(reasons))return false;
  }
  if(r.grade!==(r.epochs.some(e=>e.grade==='supported')?'supported':r.epochs.some(e=>e.grade==='limited')?'limited':'withheld'))return false;
  if(r.reason!==(r.epochs.length?null:'no-qualified-limb-epoch'))return false;
 }
 return true;
}
function expandedGate(b,c,requireAdaptive=true,requireConfidence=true){
 const defs=manifest(c.shoulderMode),failures=[],check=(ok,msg)=>{if(!ok)failures.push(msg);};
 check(c.checkpoint===HEAD&&c.candidate==='v2-unified-uncommitted'&&c.framesRequested===60&&c.secondsRequested===8&&c.budgetMs===150,'Unexpected run configuration');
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
   if(requireAdaptive)check(adaptiveValid(x.adaptive,def,delivered),def.id+': invalid adaptive epochs');
   if(requireConfidence)check(confidenceValid(x.confidence,x.adaptive,def,delivered),def.id+': invalid measurement evidence grades');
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
   perClip.push({id:def.id,exerciseContext:def.exerciseId,profileAllowed:def.profileAllowed,delivered,expected,stable:v.stable,raw:v.raw,reasons:v.reasons,geometry:v.geometry,visibility:x.visibility,adaptive:x.adaptive??null,confidence:x.confidence??null,profileStatus:status,
     targets:p?.targets?.map(q=>({channel:q.channel,status:q.status,runs:q.runs.map(r=>({side:r.side,accepted:r.accepted,offered:r.offered,intervals:r.intervals,longestSegment:r.longestSegment,excursionCandidates:r.excursionCandidates}))}))??[],
     latencyP50:x.latencyP50?.['mp-pose-full']??null,wallMs:x.wallMs??null});
 }
 return {pass:failures.length===0,completed:perClip.length,required:36,shoulderMode:c.shoulderMode,failures,squatRegression:{pass:squat.pass,baselineDelivered:squat.baselineDelivered,candidateDelivered:squat.candidateDelivered,deliveryRatio:squat.deliveryRatio,failures:squat.failures},groups,perClip,
   note:'Research smoke / descriptive first baseline. Good/bad and view labels are filename metadata, not independently verified per-frame ground truth. No clinical accuracy, form or rep claims. Upper body coverage deficits are reported, not hidden or considered clinical pass.'};
}
function compare36(oldSquat,prior,candidate,requireConfidence=true){
 assert.equal(prior.checkpoint,PRIOR_PARENT,'Day 9A baseline checkpoint mismatch');
 assert.equal(prior.candidate,'day9a-benchmark','Require original Day 9A benchmark');
 assert.equal(prior.shoulderMode,'unconfirmed','Require identical shoulder diagnostics mode');
 assert.equal(candidate.shoulderMode,prior.shoulderMode,'Shoulder mode changed');
 const priorGate=expandedGate(oldSquat,{...prior,checkpoint:HEAD,candidate:'v2-unified-uncommitted'},false,false);
 assert.ok(priorGate.pass,'Day 9A baseline invalid: '+JSON.stringify(priorGate.failures));
 const gate=expandedGate(oldSquat,candidate,true,requireConfidence), failures=gate.failures;
 const comparison={};
 for(const category of ['squat','bicep_curl','shoulder']){
  const b=prior.cases.filter(x=>x.category===category),c=candidate.cases.filter(x=>x.category===category&&x.status==='observed');
  const base=b.reduce((n,x)=>n+x.stats.delivered,0),delivered=c.reduce((n,x)=>n+x.stats.delivered,0);
  if(delivered<.9*base)failures.push(category+': delivery below 90% of Day 9A');
  const priorFixed=b.filter(x=>x.exerciseEvidence?.status==='observed-primary-proxy');
  for(const x of priorFixed)if(c.find(y=>y.id===x.id)?.exerciseEvidence?.status!=='observed-primary-proxy')failures.push(x.id+': prior fixed-side primary proxy evidence lost');
  const orientation=(xs)=>xs.reduce((r,x)=>{const expected=x.angle==='front'?'front-or-back':x.angle;r.matched+=x.viewpoint.stable[expected];r.abstained+=x.viewpoint.stable.unknown;return r;},{matched:0,abstained:0});
  const channels={};
  for(const x of c)for(const r of x.adaptive?.rows??[]){
    const q=channels[r.channel]??={frames:0,fixedSelected:0,adaptiveSelected:0,adaptiveAccepted:0,intervals:0,conflicts:0,missing:0,unassigned:0,unknownOrientation:0,releases:0,handoffs:0,clipsWithIntervals:0,clips:0};
    const f=x.limbs?.rows.find(z=>z.id===r.channel);
    q.frames+=r.delivered;q.fixedSelected+=(f?.runs??[]).reduce((n,z)=>n+z.selectedObserved,0);
    q.adaptiveSelected+=r.selected;q.adaptiveAccepted+=r.accepted;q.intervals+=r.intervals;q.conflicts+=r.conflict;q.missing+=r.missing;q.unassigned+=r.unassigned;q.unknownOrientation+=r.unknownOrientation;q.releases+=r.releases;q.handoffs+=r.handoffs;q.clips++;if(r.intervals>0)q.clipsWithIntervals++;
  }
  comparison[category]={baselineDelivered:base,candidateDelivered:delivered,deliveryRatio:delivered/base,baselineOrientation:orientation(b),candidateOrientation:orientation(c),channels};
 }
 return {...gate,pass:failures.length===0,failures,day9aComparison:comparison,note:'Research smoke, descriptive coverage only. New adaptive evidence may be withheld; no clinical accuracy, joint ROM, performance superiority, form or rep claims. Shoulder remains orientation/visibility only.'};
}
function compare9b(oldSquat,day9a,prior,candidate){
 assert.equal(prior.checkpoint,PRIOR_PARENT,'Day 9B accepted baseline parent mismatch');
 assert.equal(prior.candidate,'day9b-uncommitted','Require Day 9B accepted retest summary');
 assert.equal(prior.shoulderMode,'unconfirmed');
 const baselineGate=compare36(oldSquat,day9a,{...prior,checkpoint:HEAD,candidate:'v2-unified-uncommitted'},false);
 assert.ok(baselineGate.pass,'Day 9B baseline invalid: '+JSON.stringify(baselineGate.failures));
 const gate=compare36(oldSquat,day9a,candidate),failures=gate.failures,comparison={};
 for(const category of ['squat','bicep_curl','shoulder']){
  const b=prior.cases.filter(x=>x.category===category),c=candidate.cases.filter(x=>x.category===category&&x.status==='observed');
  const base=b.reduce((n,x)=>n+x.stats.delivered,0),delivered=c.reduce((n,x)=>n+x.stats.delivered,0);
  if(delivered<.9*base)failures.push(category+': delivery below 90% of accepted Day 9B retest');
  const channels={};
  for(const x of b)for(const r of x.adaptive?.rows??[]){
    const actual=c.find(y=>y.id===x.id)?.adaptive?.rows.find(z=>z.channel===r.channel);
    if(r.intervals>0&&!(actual?.intervals>0))failures.push(x.id+' '+r.channel+': prior adaptive intervals lost');
  }
  for(const x of c)for(const r of x.confidence?.rows??[]){
   const q=channels[r.channel]??={frames:0,accepted:0,clips:0,clipGrades:{supported:0,limited:0,withheld:0},epochGrades:{supported:0,limited:0,withheld:0},reasons:{},leftGeometry:{},rightGeometry:{}};
   q.frames+=r.delivered;q.accepted+=r.accepted;q.clips++;q.clipGrades[r.grade]++;
   for(const side of ['left','right'])for(const [k,n] of Object.entries(r.availability[side])){const target=q[side+'Geometry'];target[k]=(target[k]??0)+n;}
   for(const e of r.epochs){q.epochGrades[e.grade]++;for(const reason of e.reasons)q.reasons[reason]=(q.reasons[reason]??0)+1;}
   if(r.reason)q.reasons[r.reason]=(q.reasons[r.reason]??0)+1;
  }
  comparison[category]={baselineDelivered:base,candidateDelivered:delivered,deliveryRatio:delivered/base,channels};
 }
 return {...gate,pass:failures.length===0,failures,day9bComparison:comparison,note:'Research evidence grades only, not clinical accuracy or probability. No pooling across epochs or sides; shoulder unconfirmed, orientation/visibility only.'};
}
function selfTest(){
  assert.equal(new Set(caseDefs.map(c=>c.id)).size,12);
  const base={checkpoint:VIDEO_BASE_PARENT,candidate:'day8e-uncommitted',framesRequested:60,secondsRequested:8,budgetMs:150,cases:caseDefs.map(c=>({...c,status:'observed',stats:{submitted:60,delivered:60}}))};
  const candidate=structuredClone(base);candidate.checkpoint=HEAD;candidate.candidate='v2-unified-uncommitted';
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
    for(const x of expanded.cases){
      if(!x.profileAllowed){x.adaptive=null;continue;}
      const channels=x.category==='squat'&&x.view==='side'?['knee flexion','hip flexion proxy']:x.category==='bicep_curl'&&x.view==='side'?['elbow flexion']:x.category==='shoulder'&&mode==='abduction'&&x.view==='front'?['shoulder abduction proxy']:[];
      x.adaptive={exerciseId:x.exerciseId,view:x.view,delivered:60,status:channels.length?'research-only':x.exerciseId==='shoulder-flexion'?'unsupported':'view-withheld',rows:channels.map(channel=>({channel,delivered:60,selected:58,unassigned:2,missing:0,invalid:0,conflict:0,unknownOrientation:0,alternateOnly:0,releases:0,handoffs:0,accepted:58,intervals:57,epochs:[{side:'left',context:{generation:1,exerciseId:x.exerciseId,width:1000,height:500},startFrame:3,endFrame:60,endReason:'end-of-input',orientationCompatible:58,orientationUnknown:0,offered:58,selected:58,accepted:58,intervals:57,segments:1,longestSegment:58,jumpWithheld:0,identityWithheld:0,invalidWithheld:0}]}))};
    }
    for(const x of expanded.cases){
      if(!x.profileAllowed){x.confidence=null;continue;}
      const a=x.adaptive;
      x.confidence={exerciseId:a.exerciseId,view:a.view,delivered:a.delivered,status:a.status,policy:{minimumCoverage:.5,minimumConsecutive:3},rows:a.rows.map(r=>({...r,purpose:r.channel==='hip flexion proxy'?'supporting-proxy':'primary-proxy',grade:'supported',reason:null,availability:Object.fromEntries(['left','right'].map(side=>[side,Object.fromEntries(confidenceBlockers.map(k=>[k,k==='observed'?60:0]))])),epochs:r.epochs.map(e=>({...e,coverage:1,grade:'supported',reasons:[]}))}))};
    }
    assert.ok(expandedGate(base,expanded).pass,JSON.stringify(expandedGate(base,expanded).failures));
    const badGrade=structuredClone(expanded);badGrade.cases.find(x=>x.category==='squat'&&x.view==='side').confidence.rows[0].epochs[0].grade='limited';assert.ok(!expandedGate(base,badGrade).pass);
    const badEpoch=structuredClone(expanded);badEpoch.cases.find(x=>x.category==='squat'&&x.view==='side').adaptive.rows[0].epochs[0].intervals=59;assert.ok(!expandedGate(base,badEpoch).pass);
    if(mode==='unconfirmed'){
      const prior={...structuredClone(expanded),checkpoint:PRIOR_PARENT,candidate:'day9a-benchmark'};for(const x of prior.cases){delete x.adaptive;delete x.confidence;}
      assert.ok(compare36(base,prior,expanded).pass);
      const prior9b={...structuredClone(expanded),checkpoint:PRIOR_PARENT,candidate:'day9b-uncommitted'};for(const x of prior9b.cases)delete x.confidence;
      assert.ok(compare9b(base,prior,prior9b,expanded).pass);
      const bad=structuredClone(expanded);bad.cases[24].adaptive={};assert.ok(!compare36(base,prior,bad).pass);
    }
    const bad=structuredClone(expanded);bad.cases.pop();assert.ok(!expandedGate(base,bad).pass);
    const mismatch=structuredClone(expanded);mismatch.cases[12].exerciseId='squat';assert.ok(!expandedGate(base,mismatch).pass);
    const invalidVisibility=structuredClone(expanded);invalidVisibility.cases[12].visibility.points['body.nose'].observed=61;assert.ok(!expandedGate(base,invalidVisibility).pass);
    const dup=structuredClone(expanded);dup.cases[35]=dup.cases[34];assert.ok(!expandedGate(base,dup).pass);
    const changed=structuredClone(expanded);changed.cases[12].viewpoint.geometry.paired=0;assert.ok(!expandedGate(base,changed).pass);
    if(mode==='press'||mode==='unconfirmed'){const leak=structuredClone(expanded);leak.cases[24].exerciseEvidence={};assert.ok(!expandedGate(base,leak).pass);}
  }
  const f={frameId:1,t:10,observations:[{role:'primary'}],anatomy:[{frameId:1,t:10,modelId:'mp-pose-full',points:[{id:'body.nose',modelId:'mp-pose-full',space:'image-normalized',status:'observed',x:.5,y:.5}]}]};
  const visibility=visibilitySummary([f,{...f,t:11}]);assert.equal(visibility.validPrimary,1);assert.deepEqual(visibility.points['body.nose'],{observed:1,uncertain:0,missing:1});assert.ok(visibilityValid(visibility,2));
  console.log('Day 9C 36-clip manifest, confidence accounting and comparison gate self-tests passed (synthetic only).');
}
async function benchmark(args) {
const shoulderMode='unconfirmed';
const cases=manifest(shoulderMode);
function compact(r, summaries, wallMs){
 const counts={}; for(const f of r.frames)for(const e of f.executions){const k=e.modelId+'/'+e.role;counts[k]??={};counts[k][e.outcome]=(counts[k][e.outcome]??0)+1;}
 const gaps=r.frames.slice(1).map((f,i)=>f.t-r.frames[i].t);return {stats:r.stats,setupMs:r.setupMs,readinessMs:r.readinessMs,preflightModels:r.preflightModels,warmupMs:r.warmupMs,latencyP50:r.latencyP50,wallMs,delivered:r.frames.length,spanMs:r.frames.length>1?r.frames.at(-1).t-r.frames[0].t:0,gapsOver250:gaps.filter(x=>x>250).length,calls:counts,...summaries};
}
const root=resolve(args[0]??'D:/dev/kynex-wt/reacq');const data=resolve(args[1]??'D:/dev/kynex-datasets/multiview/videos');const out=resolve(args[2]??'D:/dev/day9c-results');const baseline=JSON.parse(readFileSync(resolve(args[3]??'D:/dev/day8e-results-20261216-183832/summary.json'),'utf8'));validateBaseline(baseline);
const day9a=JSON.parse(readFileSync(resolve(args[4]??'D:/dev/day9a-results-20261216-185225/summary.json'),'utf8'));
assert.equal(day9a.checkpoint,PRIOR_PARENT);assert.equal(day9a.candidate,'day9a-benchmark');assert.equal(day9a.shoulderMode,'unconfirmed');assert.ok(expandedGate(baseline,{...day9a,checkpoint:HEAD,candidate:'v2-unified-uncommitted'},false,false).pass,'Day 9A baseline failed prior gates');
const day9b=JSON.parse(readFileSync(resolve(args[5]??'D:/dev/day9b-retest-20261216-193412/summary.json'),'utf8'));
assert.equal(day9b.checkpoint,PRIOR_PARENT);assert.equal(day9b.candidate,'day9b-uncommitted');assert.ok(compare36(baseline,day9a,{...day9b,checkpoint:HEAD,candidate:'v2-unified-uncommitted'},false).pass,'Day 9B accepted baseline invalid');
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
const name='day9c-local-'+process.pid;const html=join(web,'dev',name+'.html');const ts=join(web,'dev',name+'.ts');const port=4177;const base=`http://127.0.0.1:${port}`;let server,browser;const results=[];
const save=()=>writeFileSync(report,JSON.stringify({checkpoint:HEAD,candidate:'v2-unified-uncommitted',shoulderMode,mode:'development-only, readiness-enabled capture, descriptive, no ground truth',framesRequested:60,secondsRequested:8,budgetMs:150,cases:results},null,2));
try{
 writeFileSync(html,`<!doctype html><input id="video" type="file" accept="video/*"><script type="module" src="./${name}.ts"></script>` ,{flag:'wx'});
 writeFileSync(ts,`import { orchestration } from '@kynex/motion-experimental'; import { runOrchestration } from '../src/lib/models/orchestration-run.ts'; const visibilityIds=${JSON.stringify(visibilityIds)}; const visibilitySummary=${visibilitySummary.toString()}; (window as any).day9c=async({view,exerciseId,profileAllowed}:{view:'front'|'side'|'unknown';exerciseId:string;profileAllowed:boolean})=>{const f=(document.querySelector('#video') as HTMLInputElement).files![0]!;const url=URL.createObjectURL(f);try{const r=await runOrchestration(exerciseId,url,{frames:60,seconds:8,budgetMs:150,view});return {r:{stats:r.stats,setupMs:r.setupMs,readinessMs:r.readinessMs,preflightModels:r.preflightModels,warmupMs:r.warmupMs,latencyP50:r.latencyP50,frames:r.frames.map(f=>({t:f.t,executions:f.executions.map(e=>({modelId:e.modelId,role:e.role,outcome:e.outcome}))}))},summaries:{visibility:visibilitySummary(r.frames),viewpoint:orchestration.summariseViewpointEvidence(r.frames,view),exerciseEvidence:profileAllowed?orchestration.summariseExerciseIntelligence(r.frames,view):null,adaptive:profileAllowed?orchestration.summariseAdaptiveAnatomy(r.frames,view):null,confidence:profileAllowed?orchestration.summariseMeasurementConfidence(r.frames,view):null,...(profileAllowed?{biomechanics:orchestration.summariseBiomechanics(r.frames,view),temporal:orchestration.summariseTemporalMovement(r.frames,view),compensation:orchestration.summariseCompensation(r.frames,view),regional:orchestration.summariseRegionalEvidence(r.frames),limbs:orchestration.summariseLimbReliability(r.frames,view),continuity:orchestration.summariseAnatomicalContinuity(r.frames,view)}: {})}};}finally{URL.revokeObjectURL(url);}};`,{flag:'wx'});
 server=spawn(process.execPath,[vite,'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:web,stdio:'inherit'});let ready=false;for(let i=0;i<60;i++){if(server.exitCode!==null)throw Error('Vite exited');try{const r=await fetch(`${base}/dev/${name}.html`);if(r.ok&&(await r.text()).includes(name)){ready=true;break;}}catch{}await delay(500);}if(!ready)throw Error('Local Vite not ready');
 browser=await chromium.launch({executablePath:chrome,headless:true});
 for(const {file,...c} of files){const page=await browser.newPage();const start=Date.now();try{await page.goto(`${base}/dev/${name}.html`,{timeout:60000});await page.waitForFunction(()=>typeof window.day9c==='function',null,{timeout:60000});await page.locator('#video').setInputFiles(file);const x=await Promise.race([page.evaluate(config=>window.day9c(config),{view:c.view,exerciseId:c.exerciseId,profileAllowed:c.profileAllowed}),delay(180000,undefined,{ref:false}).then(()=>{throw Error('clip timeout')})]);const metrics=compact(x.r,c.profileAllowed?x.summaries:{viewpoint:x.summaries.viewpoint,visibility:x.summaries.visibility,exerciseEvidence:null,adaptive:null,confidence:null},Date.now()-start);results.push({...c,status:metrics.delivered>0?'observed':'no-delivered-frames',...metrics});console.log(c.id,JSON.stringify(metrics.stats),'delivered',metrics.delivered,'ms',metrics.wallMs);}catch(e){results.push({...c,status:'error',reason:String(e).split('\n')[0].slice(0,200)});console.error(c.id,'FAILED',results.at(-1).reason);}finally{await page.close();save();}}
 console.log('Completed',results.filter(x=>x.status==='observed').length,'/',cases.length,'Report:',report);const candidate=JSON.parse(readFileSync(report,'utf8'));
 const gate=compare9b(baseline,day9a,day9b,candidate);
 const day9c=JSON.parse(readFileSync(resolve(args[6]??'D:/dev/day9c-final-20261217-001044/summary.json'),'utf8'));
 assert.equal(day9c.checkpoint,'1da244e58e56abb4391733d9f09aaaa41798fcee');
 assert.equal(day9c.candidate,'day9c-uncommitted');
 assert.ok(compare9b(baseline,day9a,day9b,{...day9c,checkpoint:HEAD,candidate:'v2-unified-uncommitted'}).pass,'Day 9C acceptance receipt invalid');
 gate.day9cComparison={};
 for(const category of ['squat','bicep_curl','shoulder']){
   const a=day9c.cases.filter(x=>x.category===category),b=candidate.cases.filter(x=>x.category===category&&x.status==='observed');
   const baselineDelivered=a.reduce((n,x)=>n+x.stats.delivered,0),candidateDelivered=b.reduce((n,x)=>n+x.stats.delivered,0);
   gate.day9cComparison[category]={baselineDelivered,candidateDelivered,deliveryRatio:candidateDelivered/baselineDelivered};
   if(candidateDelivered<.9*baselineDelivered)gate.failures.push(category+': delivery below 90% of accepted Day 9C');
 }
 const day10a=JSON.parse(readFileSync(resolve(args[7]??'D:/dev/day10a-results-20261217-003823/summary.json'),'utf8'));
 assert.equal(day10a.checkpoint,'e94b83f0ed9938af1be63cde02d44eab10f453ba');
 assert.equal(day10a.candidate,'day10a-uncommitted');
 assert.ok(compare9b(baseline,day9a,day9b,{...day10a,checkpoint:HEAD,candidate:'v2-unified-uncommitted'}).pass,'Day 10A baseline invalid');
 gate.day10aComparison={};
 for(const category of ['squat','bicep_curl','shoulder']){
   const a=day10a.cases.filter(x=>x.category===category),b=candidate.cases.filter(x=>x.category===category&&x.status==='observed');
   const baselineDelivered=a.reduce((n,x)=>n+x.stats.delivered,0),candidateDelivered=b.reduce((n,x)=>n+x.stats.delivered,0);
   gate.day10aComparison[category]={baselineDelivered,candidateDelivered,deliveryRatio:candidateDelivered/baselineDelivered};
   if(candidateDelivered<.9*baselineDelivered)gate.failures.push(category+': delivery below 90% of accepted Day 10A');
 }
 const priorReport=args[8]??process.env.KYNEX_DAY10B_SUMMARY;
 if(!priorReport)throw Error('Specify accepted Day 10B summary via KYNEX_DAY10B_SUMMARY');
 const day10b=JSON.parse(readFileSync(resolve(priorReport),'utf8'));
 assert.equal(day10b.checkpoint,'85dce9df4e8ac50bd450638374eae3074c0d92be');
 assert.equal(day10b.candidate,'day10b-uncommitted');
 assert.ok(compare9b(baseline,day9a,day9b,{...day10b,checkpoint:HEAD,candidate:'v2-unified-uncommitted'}).pass,'Day 10B baseline invalid');
 gate.day10bComparison={};
 for(const category of ['squat','bicep_curl','shoulder']){
    const a=day10b.cases.filter(x=>x.category===category),b=candidate.cases.filter(x=>x.category===category&&x.status==='observed');
    const baselineDelivered=a.reduce((n,x)=>n+x.stats.delivered,0),candidateDelivered=b.reduce((n,x)=>n+x.stats.delivered,0);
    gate.day10bComparison[category]={baselineDelivered,candidateDelivered,deliveryRatio:candidateDelivered/baselineDelivered};
    if(candidateDelivered<.9*baselineDelivered)gate.failures.push(category+': delivery below 90% of accepted Day 10B');
 }
 const day10cPath=args[9]??process.env.KYNEX_DAY10C_SUMMARY;
 if(!day10cPath)throw Error('Specify accepted Day 10C summary via KYNEX_DAY10C_SUMMARY');
 const day10c=JSON.parse(readFileSync(resolve(day10cPath),'utf8'));
 assert.equal(day10c.checkpoint,'514f185cc75131637506a4f672ddab416d028b54');
 assert.equal(day10c.candidate,'day10c-uncommitted');
 assert.ok(compare9b(baseline,day9a,day9b,{...day10c,checkpoint:HEAD,candidate:'v2-unified-uncommitted'}).pass,'Day 10C baseline invalid');
 gate.day10cComparison={};
 for(const category of ['squat','bicep_curl','shoulder']){
    const a=day10c.cases.filter(x=>x.category===category),b=candidate.cases.filter(x=>x.category===category&&x.status==='observed');
    const baselineDelivered=a.reduce((n,x)=>n+x.stats.delivered,0),candidateDelivered=b.reduce((n,x)=>n+x.stats.delivered,0);
    gate.day10cComparison[category]={baselineDelivered,candidateDelivered,deliveryRatio:candidateDelivered/baselineDelivered};
    if(candidateDelivered<.9*baselineDelivered)gate.failures.push(category+': delivery below 90% of accepted Day 10C');
 }
 gate.pass=gate.failures.length===0;writeFileSync(join(out,'gate.json'),JSON.stringify(gate,null,2));const groupSummary=Object.fromEntries(Object.entries(gate.groups).map(([key,g])=>{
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
else if(mode==='--compare-benchmark'){const result=compare9b(...args.map(p=>JSON.parse(readFileSync(p,'utf8'))));console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;}
else if(mode==='--verify')verifyCandidate(resolve(args[0]??'.'));
else if(mode==='--manifest')console.log(JSON.stringify(manifest(args[0]??'unconfirmed'),null,2));
else throw Error('Specify --benchmark, --compare-replay or --self-test');

