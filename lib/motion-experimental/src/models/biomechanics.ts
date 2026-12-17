/** Day 7A: image-plane research measurements. No patient feedback, diagnosis or clinical ROM. */
export interface BioPoint { id:string; x:number; y:number; status:string; space:string; modelId:string }
export interface BioPose { frameId:number; t:number; imageWidth:number; imageHeight:number; modelId:string; points:readonly BioPoint[] }
export interface BioFrame { frameId:number; t:number; generation:number; exerciseId:string; anatomy:readonly BioPose[]; observations:readonly {role:string}[] }
type XY={x:number;y:number};
const sides=['left','right'] as const;
const specs=sides.flatMap(s=>[
 {id:`${s} knee flexion`,view:'side',ids:['hip','knee','ankle'].map(n=>`body.${s}_${n}`),flex:true},
 {id:`${s} elbow flexion`,view:'side',ids:['shoulder','elbow','wrist'].map(n=>`body.${s}_${n}`),flex:true},
 {id:`${s} hip flexion proxy`,view:'side',ids:['shoulder','hip','knee'].map(n=>`body.${s}_${n}`),flex:true},
 {id:`${s} shoulder abduction proxy`,view:'front',ids:['hip','shoulder','elbow'].map(n=>`body.${s}_${n}`),flex:false},
]);
const distance=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
function point(p:BioPose,id:string):XY|null {
 const a=p.points.filter(q=>q.id===id&&q.space==='image-normalized'&&q.modelId===p.modelId);
 if(a.length!==1)return null;const q=a[0]!;
 return q.status==='observed'&&[q.x,q.y].every(Number.isFinite)&&q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1?{x:q.x*p.imageWidth,y:q.y*p.imageHeight}:null;
}
export function measureFrame(f:BioFrame,view:string,minPx=15) {
 const primary=f.observations.map((o,i)=>o.role==='primary'?i:-1).filter(i=>i>=0);
 const p=primary.length===1?f.anatomy[primary[0]!]:undefined;
 const valid=p&&p.modelId==='mp-pose-full'&&p.frameId===f.frameId&&p.t===f.t&&[f.t,f.frameId,p.imageWidth,p.imageHeight,minPx].every(Number.isFinite)&&p.imageWidth>0&&p.imageHeight>0&&minPx>0;
 return specs.map(s=>{
 const skip=(reason:string)=>({id:s.id,value:null,reason,segments:null});
 if(!valid||!p)return skip('invalid or missing primary');
 if(view!==s.view)return skip('view not suitable');
 const [a,b,c]=s.ids.map(id=>point(p,id));if(!a||!b||!c)return skip('missing, duplicate or uncertain landmark');
 const u=distance(a,b),v=distance(b,c);if(u<minPx||v<minPx)return skip('projected segment below experimental pixel floor');
 const cos=((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/(u*v);
 const angle=Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI;
 return {id:s.id,value:s.flex?180-angle:angle,reason:'image-plane proxy; view supplied by operator',segments:[u,v]};
 });
}
export function summariseBiomechanics(frames:readonly BioFrame[],view:string,maxGapMs=250){
 const rows=specs.map(s=>({id:s.id,observed:0,min:null as number|null,max:null as number|null,peakSpeed:null as number|null,intervals:0,segmentRatioMin:null as number|null,segmentRatioMax:null as number|null}));
 let prev:BioFrame|undefined;let last=measureFrame({frameId:-1,t:-1,generation:-1,exerciseId:'',anatomy:[],observations:[]},view);
 for(const f of frames){const m=measureFrame(f,view);const dt=prev?f.t-prev.t:0;
 const continuous=!!prev&&Number.isFinite(dt)&&dt>0&&dt<=maxGapMs&&f.frameId===prev.frameId+1&&f.generation===prev.generation&&f.exerciseId===prev.exerciseId;
 for(let i=0;i<m.length;i++){const x=m[i]!,r=rows[i]!,old=last[i]!;if(x.value===null)continue;
 r.observed++;r.min=r.min===null?x.value:Math.min(r.min,x.value);r.max=r.max===null?x.value:Math.max(r.max,x.value);
 if(x.segments){const ratio=x.segments[0]!/x.segments[1]!;r.segmentRatioMin=r.segmentRatioMin===null?ratio:Math.min(r.segmentRatioMin,ratio);r.segmentRatioMax=r.segmentRatioMax===null?ratio:Math.max(r.segmentRatioMax,ratio);}
 if(continuous&&old.value!==null){const speed=Math.abs(x.value-old.value)*1000/dt;r.peakSpeed=r.peakSpeed===null?speed:Math.max(r.peakSpeed,speed);r.intervals++;}}
 prev=f;last=m;
 }
 // Front-view shoulder difference only. No side-view bilateral comparison: far limb may be occluded.
 let bilateralCount=0,bilateralMax:number|null=null;
 if(view==='front')for(const f of frames){const m=measureFrame(f,view);const a=m.find(x=>x.id==='left shoulder abduction proxy')?.value,b=m.find(x=>x.id==='right shoulder abduction proxy')?.value;if(a!=null&&b!=null){const d=Math.abs(a-b);bilateralCount++;bilateralMax=bilateralMax===null?d:Math.max(bilateralMax,d);}}
 return {delivered:frames.length,rows,bilateralCount,bilateralMax};
}
