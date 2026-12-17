/** Day 8B: forward-only research trajectories of the Day 8A selected side.
 * No interpolation, smoothing, clinical ROM or patient repetition changes. */
import type { BioFrame } from './biomechanics.ts';
import { summariseLimbReliability, type SelectedLimbSample, LIMB_RESEARCH_POLICY } from './limb-reliability.ts';
import { analyseTrajectory, RESEARCH_GATE, type TemporalSample } from './temporal-movement.ts';

export const CONTINUITY_RESEARCH_POLICY = Object.freeze({ jumpDeg: 35, jumpSpeedDegPerSec: 600 });
type Observed = SelectedLimbSample & { value: number; side: 'left' | 'right' };
function observed(s: SelectedLimbSample): s is Observed {
  return s.value !== null && Number.isFinite(s.value) && s.value >= 0 && s.value <= 180 &&
    (s.side === 'left' || s.side === 'right') && Number.isSafeInteger(s.frameId) && s.frameId >= 0 &&
    Number.isFinite(s.t) && Number.isSafeInteger(s.generation) && s.generation >= 0 &&
    Number.isSafeInteger(s.imageWidth) && s.imageWidth > 0 && Number.isSafeInteger(s.imageHeight) && s.imageHeight > 0;
}
function adjacent(a: Observed,b: Observed) {
  const dt=b.t-a.t;
  return a.side===b.side && a.channel===b.channel && a.runIndex===b.runIndex &&
    a.generation===b.generation && a.exerciseId===b.exerciseId && a.imageWidth===b.imageWidth &&
    a.imageHeight===b.imageHeight && b.frameId===a.frameId+1 &&
    dt>=LIMB_RESEARCH_POLICY.minDtMs && dt<=LIMB_RESEARCH_POLICY.maxDtMs;
}
function jump(a: Observed,b: Observed) {
  const delta=Math.abs(b.value-a.value);
  return delta>=CONTINUITY_RESEARCH_POLICY.jumpDeg && delta*1000/(b.t-a.t)>CONTINUITY_RESEARCH_POLICY.jumpSpeedDegPerSec;
}
const CYCLE_CHANNELS: Readonly<Record<string,string>> = Object.freeze({
  squat:'knee flexion','elbow-flexion':'elbow flexion','shoulder-abduction':'shoulder abduction proxy',
});
/** One independent locked channel/context only. Discontinuities are explicit, never bridged.
 * A suspicious jump is withheld. Its next adjacent plausible observation can start a fresh
 * segment; the withheld observation is never backfilled or used for velocity or excursions. */
export function analyseSelectedContinuity(samples: readonly SelectedLimbSample[], cycleEnabled=false) {
  let prior: Observed | undefined, quarantined: Observed | undefined, lastSeen: Observed | undefined;
  let lockedSide: Observed['side'] | undefined;
  let offeredObserved=0, jumpWithheld=0, recoveryStarts=0, identityWithheld=0, invalidWithheld=0;
  let runLength=0,longestSegment=0;
  const output: TemporalSample[]=[];
  const first=samples[0];
  for (const s of samples) {
    const append=(value:number|null)=>output.push({frameId:s.frameId,t:s.t,generation:s.generation,
      exerciseId:s.exerciseId,imageWidth:s.imageWidth,imageHeight:s.imageHeight,value});
    const reset=()=>{prior=undefined;quarantined=undefined;runLength=0;};
    if (s.value!==null) offeredObserved++;
    if (!observed(s)) { if(s.value!==null)invalidWithheld++;append(null);reset();continue; }
    // Defensive guard even when called outside the trusted Day 8A selector.
    if (!first || s.channel!==first.channel || s.runIndex!==first.runIndex ||
        s.generation!==first.generation || s.exerciseId!==first.exerciseId ||
        s.imageWidth!==first.imageWidth || s.imageHeight!==first.imageHeight ||
        (lockedSide!==undefined && s.side!==lockedSide)) {
      identityWithheld++;append(null);reset();continue;
    }
    if (lastSeen && (s.frameId<=lastSeen.frameId || s.t<=lastSeen.t)) {
      invalidWithheld++;append(null);reset();continue;
    }
    lastSeen=s;
    lockedSide=s.side;
    const reference=quarantined??prior;
    const near=!!reference && adjacent(reference,s);
    if (near && reference && jump(reference,s)) {
      jumpWithheld++;append(null);prior=undefined;quarantined=s;runLength=0;continue;
    }
    if (quarantined && near) recoveryStarts++;
    if (!prior || !adjacent(prior,s))runLength=0;
    quarantined=undefined;
    append(s.value);prior=s;runLength++;longestSegment=Math.max(longestSegment,runLength);
  }
  const dynamics=analyseTrajectory(output,cycleEnabled ? RESEARCH_GATE : undefined);
  return { selectedObserved:offeredObserved, accepted:dynamics.observed,
    jumpWithheld,recoveryStarts,identityWithheld,invalidWithheld,longestSegment,cycleEnabled,...dynamics };
}
export function summariseAnatomicalContinuity(frames:readonly BioFrame[],view:string) {
  const samples=new Map<string,SelectedLimbSample[]>();
  const limbs=summariseLimbReliability(frames,view,s=>{
    const key=s.channel+'|'+s.runIndex;
    const row=samples.get(key)??[];row.push(s);samples.set(key,row);
  });
  const exercise=frames[0]?.exerciseId;
  const singleExercise=!!exercise&&frames.every(f=>f.exerciseId===exercise);
  return {delivered:frames.length,view,policy:CONTINUITY_RESEARCH_POLICY,
    rows:limbs.rows.map(row=>({id:row.id,runs:row.runs.map((r,i)=>({
      side:r.side,context:r.context,
      ...analyseSelectedContinuity(samples.get(row.id+'|'+i)??[],singleExercise&&CYCLE_CHANNELS[exercise!]===row.id),
    }))}))};
}
