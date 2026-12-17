/** One bounded snapshot of the patient camera, no new inference and no feedback/counting mutations. */
import type { orchestration } from "@kynex/motion-experimental";
import type { ResearchView, SessionEvidenceWindow } from "./session-intelligence.ts";
type Frames=NonNullable<ReturnType<SessionEvidenceWindow["add"]>>;
type Suite=Pick<typeof orchestration,"summariseViewpointEvidence"|"estimateViewpoint"|"summariseBiomechanics"|"summariseTemporalMovement"|"summariseCompensation"|"summariseLimbReliability"|"summariseAnatomicalContinuity"|"summariseExerciseIntelligence"|"summariseAdaptiveAnatomy"|"summariseMeasurementConfidence"|"summarisePrimaryRegional">;
export function unifiedCameraIntelligence(frames:Frames,requested:ResearchView,suite:Suite) {
 const viewpoint=suite.summariseViewpointEvidence(frames,requested);
 // Use the prescribed view as a requested view, never as a measured orientation.
 // Three consecutive current observations must support it; front-or-back cannot distinguish the two.
 const tail=suite.summariseViewpointEvidence(frames.slice(-3),requested);
 const compatible=requested==="side"?tail.stable.side>0:requested==="front"?tail.stable["front-or-back"]>0:false;
 const view:ResearchView=compatible?requested:"unknown";
 const allowedView=view==="side"?"side":view==="front"?"front-or-back":null;
 // Each analysed frame must independently support the requested plane; invalid frames break epochs.
 const qualified=frames.map(f=>allowedView&&suite.estimateViewpoint(f).view===allowedView?f:{...f,anatomy:[],observations:[]});
 const latest=frames.at(-1)?.anatomy[0];
 const observed=latest?.points.filter(p=>p.space==="image-normalized"&&p.status==="observed").length??0;
 return {delivered:frames.length,view,requested,observed,viewpoint,
   biomechanics:suite.summariseBiomechanics(qualified,view),
   temporal:suite.summariseTemporalMovement(qualified,view),
   compensation:suite.summariseCompensation(qualified,view),
   limbs:suite.summariseLimbReliability(qualified,view),
   continuity:suite.summariseAnatomicalContinuity(qualified,view),
   exercise:suite.summariseExerciseIntelligence(qualified,view),
   adaptive:suite.summariseAdaptiveAnatomy(qualified,view),
   confidence:suite.summariseMeasurementConfidence(qualified,view),
   regional:suite.summarisePrimaryRegional(qualified,view),
   specialistModels:"not-in-session-stream" as const};
}
/** Backpressure: one snapshot per period, and expensive analysis increases the cooldown.
 * No timer or queue of captured images; an exception disables analysis until the exercise restarts. */
export class AnalysisBudget {
 private next=0; private failed=false;
 allowed(now:number){return !this.failed&&Number.isFinite(now)&&now>=this.next;}
 complete(now:number,cost:number){this.next=now+Math.max(2000,Number.isFinite(cost)?cost*100:10000);}
 disable(){this.failed=true;}
}
