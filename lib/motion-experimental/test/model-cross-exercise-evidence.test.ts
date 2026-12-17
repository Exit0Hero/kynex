import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EXERCISES} from '../src/exercises/index.ts';
import {summariseExerciseIntelligence as exercise} from '../src/models/exercise-profiles.ts';
import {summariseViewpointEvidence as viewpoint,TURN_BANDS} from '../src/models/viewpoint-evidence.ts';
import type {BioFrame,BioPoint} from '../src/models/biomechanics.ts';
type Point=BioPoint & {z?:number};
function frame(i:number,exerciseId:string,side='left',hip=45,shoulder=hip,generation=1):BioFrame {
 const points:Point[]=[];
 for(const [name,angle,y] of [['hip',hip,.6],['shoulder',shoulder,.2]] as const){
   for(const [s,sign] of [['left',-1],['right',1]] as const){
     const a=angle*Math.PI/180,id='body.'+s+'_'+name;
     points.push({id,x:.5+sign*.1*Math.cos(a),y,status:'observed',space:'image-normalized',modelId:'mp-pose-full'});
     points.push({id,x:sign*.15*Math.cos(a),y:y-.6,z:sign*.15*Math.sin(a),status:'observed',space:'world-metric-hip-centred',modelId:'mp-pose-full'});
   }
 }
 const x=.5+(side==='left'?-1:1)*.1*Math.cos(hip*Math.PI/180);
 for(const [name,px,py] of [['knee',x,.76],['ankle',x,.94],['elbow',x+.15,.25],['wrist',x+.27,.25]] as const)
   points.push({id:'body.'+side+'_'+name,x:px,y:py,status:'observed',space:'image-normalized',modelId:'mp-pose-full'});
 return {frameId:i,t:i*100,generation,exerciseId,observations:[{role:'primary'}],anatomy:[{frameId:i,t:i*100,imageWidth:1000,imageHeight:500,modelId:'mp-pose-full',points}]};
}
const run=(id:string,side='left',hip=45,shoulder=hip)=>Array.from({length:8},(_,i)=>frame(i+1,id,side,hip,shoulder));
const expected:Record<string,{view:'front'|'side';primary:boolean;channels:string[]}>={
 'shoulder-abduction':{view:'front',primary:true,channels:['shoulder abduction proxy']},
 'elbow-flexion':{view:'side',primary:true,channels:['elbow flexion']},
 'forward-bend':{view:'side',primary:false,channels:['hip flexion proxy']},
 'back-extension':{view:'side',primary:false,channels:['hip flexion proxy']},
 'glute-bridge':{view:'side',primary:false,channels:['hip flexion proxy','knee flexion']},
 'straight-leg-raise':{view:'side',primary:false,channels:['hip flexion proxy','knee flexion']},
 'sit-to-stand':{view:'side',primary:true,channels:['knee flexion','hip flexion proxy']},
 'squat':{view:'side',primary:true,channels:['knee flexion','hip flexion proxy']},
 'hip-extension':{view:'side',primary:false,channels:['hip flexion proxy']},
 'forward-lunge':{view:'side',primary:true,channels:['knee flexion','hip flexion proxy']},
 'seated-knee-extension':{view:'side',primary:true,channels:['knee flexion']},
 'hamstring-curl':{view:'side',primary:true,channels:['knee flexion']},
};
for(const {id} of EXERCISES){
 test(id+': profile, view and bilateral synthetic coverage',()=>{
   const p=expected[id];
   for(const view of ['front','side','unknown','diagonal'])for(const side of ['left','right']){
     const fs=run(id,side,view==='front'?0:45);
     const r=exercise(fs,view);
     assert.deepEqual(r.targets.map(t=>t.channel),p?.channels??[]);
     if(!p)assert.equal(r.status,'unsupported');
     else if(view!==p.view){assert.equal(r.status,'view-withheld');assert.ok(r.targets.every(t=>t.runs.length===0));}
     else {
       assert.equal(r.status,p.primary?'observed-primary-proxy':'observed-supporting-only');
       for(const t of r.targets){assert.equal(t.status,'observed');assert.equal(t.runs.length,1);assert.equal(t.runs[0]!.side,side);assert.equal(t.runs[0]!.accepted,6);assert.equal(t.runs[0]!.offered,8);}
     }
     // Estimated orientation is independent of the operator's selected research view.
     const s=viewpoint(fs,view);assert.equal(s.geometry.paired,8);assert.equal(s.geometry.stablePending,2);
     assert.equal(s.stable[view==='front'?'front-or-back':'diagonal'],6);
   }
 });
 test(id+': selected limb occlusion and context boundaries',()=>{
   const p=expected[id];if(!p){assert.equal(exercise(run(id),'side').status,'unsupported');return;}
   const fs=[...run(id).slice(0,5),frame(6,id,'right'),frame(7,id),frame(8,id)];
   const r=exercise(fs,p.view);
   for(const t of r.targets){assert.equal(t.runs[0]!.side,'left');assert.equal(t.runs[0]!.accepted,5);}
   const restart=[...run(id).slice(0,4),...Array.from({length:4},(_,i)=>frame(i+1,id,'right',45,45,2))];
   for(const t of exercise(restart,p.view).targets){assert.deepEqual(t.runs.map(q=>q.side),['left','right']);assert.equal(t.status,'insufficient');}
 });
}
const sum=(matrix:Record<string,Record<string,number>>)=>Object.values(matrix).flatMap(Object.values).reduce((n,v)=>n+v,0);
test('boundary gaps split by pair, disagreeing geometry cannot be promoted',()=>{
 const fs=[frame(1,'squat','left',30,30),frame(2,'squat','left',30,45),frame(3,'squat','left',60,60),frame(4,'squat','left',0,90)];
 const s=viewpoint(fs,'side'),g=s.geometry;
 assert.equal(g.paired,4);assert.equal(g.boundaryOne,1);assert.equal(g.boundaryBoth,2);assert.equal(sum(g.boundaryPairs),3);
 assert.equal(g.pairBands['front-diagonal-gap'].diagonal,1);
 assert.equal(g.pairBands['front-or-back'].side,1);
 assert.equal(g.boundaryPairs['front-or-back'].side,0);
 assert.equal(s.stable.unknown,4);
 assert.equal(g.maxPairDifference,90);
});
test('invalid, missing, degenerate, duplicate and backward observations excluded',()=>{
 const a=frame(1,'squat'),b=frame(2,'squat');
 const invalid={...b,observations:[]};
 const missing={...frame(3,'squat'),anatomy:[{...frame(3,'squat').anatomy[0]!,points:[]}]};
 const degenerate=frame(4,'squat');degenerate.anatomy[0]!.points.forEach(q=>{if(q.space==='image-normalized')q.y=.5;});
 const s=viewpoint([a,b,b,a,invalid,missing,degenerate],'unknown');
 assert.equal(s.geometry.paired,2);assert.equal(s.geometry.unavailable,5);assert.equal(sum(s.geometry.pairBands),2);
 assert.equal(s.geometry.stablePending,2);
});
test('empty geometry explicit null, all band cells present and no mutation',()=>{
 const g=viewpoint([],'side').geometry;assert.equal(g.meanPairDifference,null);assert.equal(g.maxPairDifference,null);
 assert.deepEqual(Object.keys(g.pairBands),[...TURN_BANDS]);
 const fs=run('squat');const before=JSON.stringify(fs);assert.deepEqual(viewpoint(fs,'side'),viewpoint(fs,'side'));assert.equal(JSON.stringify(fs),before);
});
