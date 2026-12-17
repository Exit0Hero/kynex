// Run from repository root. Optional argument points to the baseline subject-continuity.ts.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {SubjectContinuity}=await import(pathToFileURL(resolve(process.argv[2]??'artifacts/web/src/lib/subject-continuity.ts')).href);
function frame(t,x=.5,scale=1) {
 const image=Array.from({length:33},()=>({x,y:.5,z:0,visibility:.9,presence:.9}));
 for(const [i,dx,dy] of [[11,-.05,-.15],[12,.05,-.15],[23,-.05,.15],[24,.05,.15]])
   image[i]={...image[i],x:x+dx*scale,y:.5+dy*scale};
 return {t,aspect:4/3,image,world:image.map(p=>({...p}))};
}
const stats={cases:0,earlyAfterRepeatedGaps:0,staleMultiResumes:0,acceptedMixedTimes:0,
 acceptedSizeMismatch:0,cleanDrops:0,validResumes:0,overlapAccepted:0};
for(const step of [17,33,50,67,100]) for(const scale of [.7,1,1.3]) for(const reverse of [true,false]){
 stats.cases++;
 const pair=(a,b)=>reverse?[b,a]:[a,b];
 const f=(t,x)=>frame(t,x,scale);
 const warm=()=>{
   const g=new SubjectContinuity({multiple:'continuity'});
   for(let i=-19;i<=0;i++)if(!g.select([f(2000+i*step)]))stats.cleanDrops++;
   return g;
 };
 let g=warm();
 for(const t of [3100,4200,5300])if(g.select([f(t)]))stats.earlyAfterRepeatedGaps++;
 g=warm();
 for(const t of [4001,4001+step,4001+2*step])if(g.select(pair(f(t),f(t,.91))))stats.staleMultiResumes++;
 g=warm();
 if(g.select(pair(f(2000+step),f(1999,.91))))stats.acceptedMixedTimes++;
 g=warm();g.select([]);
 for(let i=2;i<=4;i++){
   const body=f(2000+i*step);
   body.world=body.world.map(p=>({...p,x:p.x*1.8,y:p.y*1.8}));
   if(g.select([body]))stats.acceptedSizeMismatch++;
 }
 g=warm();g.select([]);g.select([]);
 for(let i=3;i<=5;i++)if(g.select([f(2000+i*step)]))stats.validResumes++;
 g=warm();if(g.select(pair(f(2000+step),f(2000+step,.51))))stats.overlapAccepted++;
}
console.log(JSON.stringify(stats));
