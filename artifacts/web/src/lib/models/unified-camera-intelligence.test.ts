import {test} from "node:test";
import assert from "node:assert/strict";
import {unifiedCameraIntelligence,AnalysisBudget} from "./unified-camera-intelligence.ts";
import {sessionEvidence} from "./session-intelligence.ts";
type Suite=Parameters<typeof unifiedCameraIntelligence>[2];
const pose=(t:number)=>({t,aspect:2,image:Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:1})),world:[]});
const frames=Array.from({length:5},(_,i)=>sessionEvidence(i,0,"squat",100+i*50,640,320,pose(100+i*50),pose(100+i*50)));
function fixture(confirmed:boolean){
 const calls:{name:string;valid:number;view:string}[]=[];
 const suite={} as Record<string,unknown>;
 suite.summariseViewpointEvidence=()=>({stable:{side:confirmed?1:0,"front-or-back":0}});
 suite.estimateViewpoint=(f:typeof frames[number])=>({view:f.frameId===0?"unknown":"side"});
 for(const n of ["summariseBiomechanics","summariseTemporalMovement","summariseCompensation","summariseLimbReliability","summariseAnatomicalContinuity","summariseExerciseIntelligence","summariseAdaptiveAnatomy","summariseMeasurementConfidence","summarisePrimaryRegional"])
   suite[n]=(f:typeof frames,view:string)=>{calls.push({name:n,valid:f.filter(x=>x.anatomy.length).length,view});return {};};
 return {suite:suite as unknown as Suite,calls};
}
test("all nine layers share the same qualified camera snapshot",()=>{
 const {suite,calls}=fixture(true);const result=unifiedCameraIntelligence(frames,"side",suite);
 assert.equal(result.observed,33);assert.equal(result.view,"side");
 assert.equal(calls.length,9);assert.ok(calls.every(c=>c.view==="side"&&c.valid===4));
 assert.equal(result.specialistModels,"not-in-session-stream");
});
test("unknown view withholds all unsupported geometry",()=>{
 const {suite,calls}=fixture(false);assert.equal(unifiedCameraIntelligence(frames,"side",suite).view,"unknown");
 assert.ok(calls.every(c=>c.valid===0&&c.view==="unknown"));
});
test("no queued bursts; expensive work increases cooldown, exceptions disable",()=>{
 const b=new AnalysisBudget();assert.equal(b.allowed(0),true);b.complete(0,100);
 assert.equal(b.allowed(9999),false);assert.equal(b.allowed(10000),true);
 b.disable();assert.equal(b.allowed(20000),false);
});
