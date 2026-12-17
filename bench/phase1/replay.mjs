import {FloorPattern} from '../../artifacts/web/src/lib/floor-pattern.ts';
import {HeadPattern} from '../../artifacts/web/src/lib/head-pattern.ts';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';
import {anatomy} from '../phase2/anatomy.mjs';
import {PoseSmoother} from '../../lib/motion-experimental/src/filters.ts';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {framesFromReplayLog} from '../../lib/motion-experimental/src/replay.ts';
import {runPipeline} from '../src/pipeline.ts';
import {scoreSequence} from '../src/score.ts';
const read = p => JSON.parse(readFileSync(p,'utf8'));
function requireThat(ok, message) { if (!ok) throw Error(message); }
export function validate(rows) {
  const hashes = new Set(), groups = new Map();
  for (const r of rows) {
    requireThat(/^[a-f0-9]{64}$/.test(r.sha256) && !hashes.has(r.sha256),'Duplicate or invalid digest');
    hashes.add(r.sha256);
    if (r.split === 'quarantine') continue;
    requireThat(['dev','test'].includes(r.split) && r.permission === 'approved' &&
      r.permissionRef?.trim() && r.reviewedLiveAction === true,'Unapproved source');
    for(const key of ['subject','sourceGroup']) {
      const id = r[key]?.trim();
      requireThat(id && !/^(unknown|pending|unassigned)$/i.test(id),'Unknown group');
      const group = key+'-'+id;
      requireThat(!groups.has(group) || groups.get(group)===r.split,'Split leakage');
      groups.set(group,r.split);
    }
  }
}
export function replay(row,log) {
  validate([row]);
  requireThat(row.split !== 'quarantine' && log.sha256===row.sha256 && log.frames.length &&
    Number.isFinite(log.aspect) && log.aspect>0,'Unmatched or empty replay');
  const duration = log.frames.at(-1).t;
  for (const [i,f] of log.frames.entries()) {
    requireThat(Number.isFinite(f.t) && (i ? f.t>log.frames[i-1].t : f.t===0) && f.poses.length<=1,'Bad timestamp or ambiguous pose');
    for(const p of f.poses) for(const points of [p.i,p.w])
      requireThat(points.length===33 && points.every(pt=>pt.length>=3 && pt.every(Number.isFinite)),'Invalid pose');
  }
  const frames=framesFromReplayLog(log);
  const pattern=new MovementPattern();
  const head=new HeadPattern();
  const floor=new FloorPattern();
  const labels=row.labels;
  const verified=labels?.source==='human-annotator' && row.verified===true && !!row.reviewer?.trim();
  if(verified) {
    requireThat(labels.exercise===row.exercise && !labels.truth && Array.isArray(labels.reps) &&
      Array.isArray(labels.stationary),'Mismatched annotations');
    const valid=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&a<b&&b<=duration;
    for(const [i,r] of labels.reps.entries()) {
      requireThat(valid(r.startMs,r.peakMs)&&valid(r.peakMs,r.endMs)&&['full','partial','none'].includes(r.kind)
        &&[null,'left','right'].includes(r.side)&&(!i||r.peakMs>labels.reps[i-1].peakMs),'Invalid repetition');
      if(r.peakValue!=null) requireThat(Number.isFinite(r.peakValue)&&row.angleReference?.trim(),'Missing angle reference');
    }
    for(const s of labels.stationary) requireThat(valid(s.startMs,s.endMs),'Bad still interval');
  }
  const infer=log.inferenceMs?.slice().sort((a,b)=>a-b);
  const results={};
  const modes=['original','experimental'];
  if(['squat','shoulder-abduction'].includes(row.exercise)) modes.push('phase2');
  for(const engine of modes) {
    const out=runPipeline(row.exercise,frames,engine==='phase2'?
      {engine:'experimental',placement:true,filter:new PoseSmoother({adaptiveMeasurement:true}),
        trackerOptions:{squatOnset:row.exercise==='squat'}}:{engine,placement:true});
    const score=verified?scoreSequence(out,labels):null;
    results[engine]={predictions:out.reps,hostMsPerPose:out.hostMsPerFrame,score,
      peakMAE:score?.peakErr.length?score.peakErr.reduce((s,x)=>s+Math.abs(x),0)/score.peakErr.length:null};
  }
  return {sha256:row.sha256,split:row.split,backend:log.backend,verified,
    floorPatterns:frames.map(f=>floor.update(f)).filter(Boolean),
    headPatterns:frames.map(f=>head.update(f)).filter(Boolean),
    movementPatterns:frames.map(f=>pattern.update(f)).filter(Boolean),
    rawWorldAngles:anatomy(frames,row.exercise),
    poseFraction:frames.filter(Boolean).length/frames.length,
    inferenceP95Ms:infer?.[Math.ceil(.95*infer.length)-1]??null,results};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const rows=read(process.argv[2]), split=process.argv[3];
  validate(rows);
  requireThat(['dev','test'].includes(split),'Choose dev or test');
  const chosen=rows.filter(r=>r.split===split);
  requireThat(chosen.length,'No eligible rows');
  for(const r of chosen) console.log(JSON.stringify(replay(r,read(r.log))));
}
