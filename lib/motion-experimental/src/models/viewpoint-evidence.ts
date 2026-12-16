/** Day 8D: estimated torso orientation relative to the camera, not calibrated camera pose.
 * Independent research diagnostics only; never changes the operator view or enables an angle. */
import type { BioFrame, BioPoint } from './biomechanics.ts';
export type ViewClass='front-or-back'|'diagonal'|'side'|'unknown';
type Known=Exclude<ViewClass,'unknown'>;
type Reason='observed'|'invalid-primary'|'missing-landmarks'|'degenerate-geometry'|'disagreement'|'boundary';
type VPoint=BioPoint & {z?:number};
type XYZ={x:number;y:number;z:number};
export const VIEW_RESEARCH_POLICY=Object.freeze({frontMax:25,diagonalMin:35,diagonalMax:55,sideMin:65,
  maxPairDifference:20,minHorizontalFraction:.65,minModelSpan:.05,minTorsoPx:15,consecutive:3,minDtMs:10,maxDtMs:250});
export function classifyTorsoTurn(angle:number):ViewClass {
  if(!Number.isFinite(angle)||angle<0||angle>90)return 'unknown';
  if(angle<=VIEW_RESEARCH_POLICY.frontMax)return 'front-or-back';
  if(angle>=VIEW_RESEARCH_POLICY.sideMin)return 'side';
  if(angle>=VIEW_RESEARCH_POLICY.diagonalMin&&angle<=VIEW_RESEARCH_POLICY.diagonalMax)return 'diagonal';
  return 'unknown';
}
const ids=['body.left_hip','body.right_hip','body.left_shoulder','body.right_shoulder'];
type FrameEvidence={view:ViewClass;reason:Reason;hipTurn:number|null;shoulderTurn:number|null;width:number;height:number};
export function estimateViewpoint(f:BioFrame):FrameEvidence {
  const fail=(reason:Reason,width=0,height=0,hipTurn:number|null=null,shoulderTurn:number|null=null):FrameEvidence=>({view:'unknown',reason,hipTurn,shoulderTurn,width,height});
  const primaries=f.observations.flatMap((o,i)=>o.role==='primary'?[i]:[]);
  const p=primaries.length===1?f.anatomy[primaries[0]!]:undefined;
  if(!p||p.modelId!=='mp-pose-full'||p.frameId!==f.frameId||p.t!==f.t||
    !Number.isSafeInteger(f.frameId)||f.frameId<0||!Number.isFinite(f.t)||
    !Number.isSafeInteger(f.generation)||f.generation<0||!f.exerciseId||
    !Number.isSafeInteger(p.imageWidth)||p.imageWidth<=0||
    !Number.isSafeInteger(p.imageHeight)||p.imageHeight<=0)return fail('invalid-primary');
  const {imageWidth:w,imageHeight:h}=p;
  const find=(id:string,space:string):VPoint|undefined=>{
    const matches=p.points.filter(q=>q.id===id&&q.space===space&&q.modelId===p.modelId);
    const q=matches.length===1?matches[0]:undefined;
    return q?.status==='observed'&&Number.isFinite(q.x)&&Number.isFinite(q.y)?q:undefined;
  };
  const image=ids.map(id=>find(id,'image-normalized'));
  const world=ids.map(id=>find(id,'world-metric-hip-centred'));
  if(image.some(q=>!q||q.x<0||q.x>1||q.y<0||q.y>1)||world.some(q=>!q||!Number.isFinite(q.z)))return fail('missing-landmarks',w,h);
  const [lh,rh,ls,rs]=image as VPoint[];
  const torso=Math.hypot(((lh!.x+rh!.x)-(ls!.x+rs!.x))*w/2,((lh!.y+rh!.y)-(ls!.y+rs!.y))*h/2);
  const angle=(a:XYZ,b:XYZ)=>{
    const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z,horizontal=Math.hypot(dx,dz),length=Math.hypot(dx,dy,dz);
    if(!Number.isFinite(length)||horizontal<VIEW_RESEARCH_POLICY.minModelSpan||horizontal/length<VIEW_RESEARCH_POLICY.minHorizontalFraction)return null;
    return Math.atan2(Math.abs(dz),Math.abs(dx))*180/Math.PI;
  };
  const [a,b,c,d]=world as XYZ[];
  const hip=angle(a!,b!),shoulder=angle(c!,d!);
  if(!Number.isFinite(torso)||torso<VIEW_RESEARCH_POLICY.minTorsoPx||hip===null||shoulder===null)return fail('degenerate-geometry',w,h,hip,shoulder);
  const hv=classifyTorsoTurn(hip),sv=classifyTorsoTurn(shoulder);
  if(Math.abs(hip-shoulder)>VIEW_RESEARCH_POLICY.maxPairDifference||hv!=='unknown'&&sv!=='unknown'&&hv!==sv)return fail('disagreement',w,h,hip,shoulder);
  if(hv==='unknown'||sv==='unknown')return fail('boundary',w,h,hip,shoulder);
  return {view:hv,reason:'observed',hipTurn:hip,shoulderTurn:shoulder,width:w,height:h};
}
const counts=():Record<ViewClass,number>=>({'front-or-back':0,diagonal:0,side:0,unknown:0});
/** Strict forward-only stability: gaps, invalid frames, disagreement or a new class
 * immediately withhold the old class. No persistence through invalid evidence. */
export function summariseViewpointEvidence(frames:readonly BioFrame[],operatorView:string) {
  const raw=counts(),stable=counts(),reasons:Partial<Record<Reason|'out-of-order',number>>={};
  let prev:BioFrame|undefined,prevWidth=0,prevHeight=0,lastAccepted:BioFrame|undefined,lastWidth=0,lastHeight=0;
  let pending:Known|undefined,streak=0,acquisitions=0,stableIntervals=0,previousStable:Known|undefined;
  let matchedOperator=0,conflictedOperator=0,uncompared=0;
  for(const f of frames){
    const e=estimateViewpoint(f);
    const same=(a:BioFrame|undefined,w:number,h:number)=>!!a&&a.generation===f.generation&&a.exerciseId===f.exerciseId&&w===e.width&&h===e.height;
    const badOrder=e.reason!=='invalid-primary'&&same(lastAccepted,lastWidth,lastHeight)&&!!lastAccepted&&
      (f.frameId<=lastAccepted.frameId||f.t<=lastAccepted.t);
    const v:ViewClass=badOrder?'unknown':e.view;
    const reason=badOrder?'out-of-order':e.reason;
    raw[v]++;reasons[reason]=(reasons[reason]??0)+1;
    const dt=prev?f.t-prev.t:0;
    const adjacent=!!prev&&same(prev,prevWidth,prevHeight)&&f.frameId===prev.frameId+1&&dt>=VIEW_RESEARCH_POLICY.minDtMs&&dt<=VIEW_RESEARCH_POLICY.maxDtMs;
    if(v==='unknown'||!adjacent||pending!==v){streak=0;pending=undefined;}
    if(v!=='unknown'){pending=v;streak++;}
    const selected:ViewClass=pending&&streak>=VIEW_RESEARCH_POLICY.consecutive?pending:'unknown';
    stable[selected]++;
    if(selected!=='unknown'){
      if(adjacent&&previousStable===selected)stableIntervals++;else acquisitions++;
      if(operatorView==='front'||operatorView==='side'){
        if(selected===(operatorView==='front'?'front-or-back':'side'))matchedOperator++;else conflictedOperator++;
      }else uncompared++;
    }else uncompared++;
    previousStable=selected==='unknown'?undefined:selected;
    if(e.reason==='invalid-primary'||badOrder){prev=undefined;prevWidth=0;prevHeight=0;}
    else {prev=f;prevWidth=e.width;prevHeight=e.height;lastAccepted=f;lastWidth=e.width;lastHeight=e.height;}
  }
  return {delivered:frames.length,operatorView,policy:VIEW_RESEARCH_POLICY,raw,stable,reasons,acquisitions,stableIntervals,matchedOperator,conflictedOperator,uncompared};
}
