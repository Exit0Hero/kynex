/** Day 7C: projected geometry research indicators, never patient corrections. */
import type { BioFrame, BioPose } from './biomechanics.ts';
type XY={x:number;y:number};
type View='front'|'side';
type Spec={id:string;view:View;threshold:number;ids:string[];calc:(p:XY[])=>number|null};
const len=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const mid=(a:XY,b:XY)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const deg=180/Math.PI;
const vertical=(a:XY,b:XY)=>len(a,b)<15?null:Math.atan2(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*deg;
const horizontal=(a:XY,b:XY)=>len(a,b)<15?null:Math.atan2(Math.abs(a.y-b.y),Math.abs(a.x-b.x))*deg;
const body=(s:string,n:string)=>`body.${s}_${n}`;
const shoulders=['body.left_shoulder','body.right_shoulder'];
const hips=['body.left_hip','body.right_hip'];
const trunk=(view:View):Spec=>({id:`${view} trunk inclination`,view,threshold:20,ids:[...shoulders,...hips],calc:p=>vertical(mid(p[0]!,p[1]!),mid(p[2]!,p[3]!))});
const line=(id:string,ids:string[]):Spec=>({id,view:'front',threshold:10,ids,calc:p=>horizontal(p[0]!,p[1]!)});
const knee=(s:string):Spec=>({id:`${s} projected knee deviation`,view:'front',threshold:15,ids:['hip','knee','ankle'].map(n=>body(s,n)),calc:([a,b,c])=>{if(!a||!b||!c||len(a,b)<15||len(b,c)<15)return null;const u=len(a,b),v=len(b,c);return 180-Math.acos(Math.max(-1,Math.min(1,((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/(u*v))))*deg;}});
const arm=(s:string):Spec=>({id:`${s} upper arm inclination`,view:'side',threshold:20,ids:['shoulder','elbow'].map(n=>body(s,n)),calc:p=>vertical(p[0]!,p[1]!)});
const policy:Readonly<Record<string,readonly Spec[]>>={squat:[trunk('side'),knee('left'),knee('right')],'forward-lunge':[trunk('side'),line('pelvic inclination',hips)],'elbow-flexion':[trunk('side'),arm('left'),arm('right')],'shoulder-flexion':[trunk('side')],'shoulder-abduction':[trunk('front'),line('shoulder line inclination',shoulders)],'neck-side-bend':[trunk('front'),line('shoulder line inclination',shoulders)],'calf-raise':[trunk('side')]};
function primary(f:BioFrame):BioPose|undefined {const ix=f.observations.map((o,i)=>o.role==='primary'?i:-1).filter(i=>i>=0);const p=ix.length===1?f.anatomy[ix[0]!]:undefined;return p&&p.modelId==='mp-pose-full'&&p.frameId===f.frameId&&p.t===f.t&&Number.isSafeInteger(f.frameId)&&f.frameId>=0&&Number.isSafeInteger(f.generation)&&[f.t,p.imageWidth,p.imageHeight].every(Number.isFinite)&&p.imageWidth>0&&p.imageHeight>0?p:undefined;}
function point(p:BioPose,id:string):XY|null {const q=p.points.filter(x=>x.id===id&&x.modelId===p.modelId&&x.space==='image-normalized');const x=q[0];return q.length===1&&x&&x.status==='observed'&&Number.isFinite(x.x)&&Number.isFinite(x.y)&&x.x>=0&&x.x<=1&&x.y>=0&&x.y<=1?{x:x.x*p.imageWidth,y:x.y*p.imageHeight}:null;}
export function measureIndicators(f:BioFrame,view:string){const p=primary(f);return (Object.hasOwn(policy,f.exerciseId)?policy[f.exerciseId]!:[]).map(s=>{const pts=p&&s.view===view?s.ids.map(id=>point(p,id)):[];const value=pts.length===s.ids.length&&pts.every(x=>x!==null)?s.calc(pts as XY[]):null;return {id:s.id,threshold:s.threshold,value:value!==null&&Number.isFinite(value)?value:null};});}
export function summariseCompensation(frames:readonly BioFrame[],view:string){
 const exercise=frames[0]?.exerciseId;const supported=!!exercise&&Object.hasOwn(policy,exercise)&&frames.every(f=>f.exerciseId===exercise);
 const rows=supported?policy[exercise!]!.map(s=>({id:s.id,threshold:s.threshold,observed:0,above:0,peak:null as number|null,events:0,longestMs:0,start:null as number|null,samples:0})):[];
 let prev:BioFrame|undefined,prevPose:BioPose|undefined;
 for(const f of frames){const p=primary(f);const dt=prev?f.t-prev.t:0;const adjacent=!!prev&&!!prevPose&&!!p&&dt>=10&&dt<=250&&f.frameId===prev.frameId+1&&f.generation===prev.generation&&f.exerciseId===prev.exerciseId&&p.imageWidth===prevPose.imageWidth&&p.imageHeight===prevPose.imageHeight;
 const m=measureIndicators(f,view);
 for(const r of rows){const v=m.find(x=>x.id===r.id)?.value??null;if(!adjacent||v===null||v<r.threshold){r.start=null;r.samples=0;}if(v===null)continue;r.observed++;r.peak=Math.max(r.peak??0,v);if(v>=r.threshold){r.above++;if(r.start===null)r.start=f.t;r.samples++;const duration=f.t-r.start;if(duration>=400&&r.samples>=3){if(r.samples===3||duration-dt<400)r.events++;r.longestMs=Math.max(r.longestMs,duration);}}}
 prev=f;prevPose=p;}
 return {delivered:frames.length,exercise:supported?exercise:undefined,view,rows:rows.map(({start,samples,...r})=>r)};
}
